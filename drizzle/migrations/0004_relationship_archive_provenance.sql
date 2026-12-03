ALTER TABLE public.memory_sources ADD COLUMN context_role text NOT NULL DEFAULT 'personal' CHECK (context_role IN ('personal','relationship_working'));
ALTER TABLE public.memory_sources ADD COLUMN supplied_by uuid;
ALTER TABLE public.memory_sources ADD COLUMN previous_source_id uuid REFERENCES public.memory_sources(id) ON DELETE SET NULL;
ALTER TABLE public.memory_records ADD COLUMN evidence_kind text NOT NULL DEFAULT 'summary' CHECK (evidence_kind IN ('original_text','ocr','summary','interpretation'));
ALTER TABLE public.memory_records ADD COLUMN source_author text NOT NULL DEFAULT '' CHECK (length(source_author)<=100);
ALTER TABLE public.memory_records ADD COLUMN conflict_key text NOT NULL DEFAULT '' CHECK (length(conflict_key)<=100);
ALTER TABLE public.memory_corrections ADD COLUMN revision integer NOT NULL DEFAULT 1;
CREATE TABLE public.memory_artifacts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), source_id uuid NOT NULL REFERENCES public.memory_sources(id) ON DELETE CASCADE, owner_id uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('pdf','ocr','records')), object_path text NOT NULL UNIQUE, sha256 text NOT NULL CHECK(sha256 ~ '^[a-f0-9]{64}$'), page_count integer NOT NULL CHECK(page_count=51), created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(source_id,kind));
GRANT SELECT ON public.memory_artifacts TO authenticated;
GRANT ALL ON public.memory_artifacts TO service_role;
ALTER TABLE public.memory_artifacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memory_artifacts FORCE ROW LEVEL SECURITY;
CREATE POLICY memory_artifacts_read ON public.memory_artifacts FOR SELECT TO authenticated USING(owner_id=auth.uid());
CREATE POLICY genesis_archives_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='genesis-archives' AND (storage.foldername(name))[1]=auth.uid()::text);
CREATE POLICY genesis_archives_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='genesis-archives' AND (storage.foldername(name))[1]=auth.uid()::text AND public.genesis_consented(auth.uid()));
CREATE POLICY genesis_archives_delete ON storage.objects FOR DELETE TO authenticated USING(bucket_id='genesis-archives' AND (storage.foldername(name))[1]=auth.uid()::text);
CREATE FUNCTION public.genesis_memory_revision() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN PERFORM 1 FROM public.memory_records WHERE id=NEW.record_id FOR UPDATE; SELECT coalesce(max(revision),0)+1 INTO NEW.revision FROM public.memory_corrections WHERE record_id=NEW.record_id; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.genesis_memory_revision() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER memory_corrections_revision BEFORE INSERT ON public.memory_corrections FOR EACH ROW EXECUTE FUNCTION public.genesis_memory_revision();
CREATE FUNCTION public.genesis_memory_original_guard() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$ BEGIN
IF TG_TABLE_NAME='memory_records' AND EXISTS(SELECT 1 FROM public.memory_artifacts WHERE source_id=OLD.source_id) THEN RAISE EXCEPTION 'Originální záznam je neměnný; přidejte verzovanou opravu.'; END IF;
IF TG_TABLE_NAME='memory_sources' AND EXISTS(SELECT 1 FROM public.memory_artifacts WHERE source_id=OLD.id) AND (to_jsonb(NEW)-'context_role') IS DISTINCT FROM (to_jsonb(OLD)-'context_role') THEN RAISE EXCEPTION 'Originální zdroj je neměnný; nahrajte novou verzi.'; END IF; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.genesis_memory_original_guard() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER memory_records_original BEFORE UPDATE ON public.memory_records FOR EACH ROW EXECUTE FUNCTION public.genesis_memory_original_guard();
CREATE TRIGGER memory_sources_original BEFORE UPDATE ON public.memory_sources FOR EACH ROW EXECUTE FUNCTION public.genesis_memory_original_guard();
CREATE FUNCTION public.genesis_import_archive(source_uuid uuid, artifacts jsonb, records jsonb, working boolean, previous_uuid uuid DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE who uuid:=auth.uid(); a jsonb; r jsonb; BEGIN
IF who IS NULL OR NOT public.genesis_consented(who) THEN RAISE EXCEPTION 'Potvrďte vlastní souhlas.'; END IF;
IF previous_uuid IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.memory_sources WHERE id=previous_uuid AND owner_id=who) THEN RAISE EXCEPTION 'Cizí zdroj.'; END IF;
IF EXISTS(SELECT 1 FROM public.memory_sources WHERE id=source_uuid AND owner_id=who) THEN RETURN source_uuid; END IF;
IF jsonb_typeof(artifacts)<>'array' OR jsonb_array_length(artifacts) NOT BETWEEN 1 AND 3 OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(artifacts) x WHERE x->>'kind'='pdf') OR jsonb_typeof(records)<>'array' OR jsonb_array_length(records)>3000 THEN RAISE EXCEPTION 'Neplatný import.'; END IF;
INSERT INTO public.memory_sources(id,owner_id,title,source_kind,origin_note,period_start,period_end,page_count,artifact_status,perspective,context_role,supplied_by,previous_source_id) VALUES(source_uuid,who,'Poslední chat.pdf · archiv Bára × Lukáš','chat_pdf','Jednostranně dodaný archiv. OCR je pomocný přepis; citace ověřujte na stránce originálu. Pracovní kontext není potvrzením druhého partnera.','2026-08-19','2026-09-01',51,'attached','one_sided',CASE WHEN working THEN 'relationship_working' ELSE 'personal' END,who,previous_uuid);
FOR a IN SELECT value FROM jsonb_array_elements(artifacts) LOOP
IF a->>'path' NOT LIKE who::text||'/'||source_uuid::text||'/%' OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='genesis-archives' AND name=a->>'path') THEN RAISE EXCEPTION 'Chybí soukromý soubor.'; END IF;
INSERT INTO public.memory_artifacts(source_id,owner_id,kind,object_path,sha256,page_count) VALUES(source_uuid,who,a->>'kind',a->>'path',a->>'sha256',51);
END LOOP;
FOR r IN SELECT value FROM jsonb_array_elements(records) LOOP
IF (r->>'page_from')::int NOT BETWEEN 1 AND 51 OR (r->>'page_to')::int NOT BETWEEN (r->>'page_from')::int AND 51 THEN RAISE EXCEPTION 'Neplatná zdrojová strana.'; END IF;
INSERT INTO public.memory_records(source_id,owner_id,body,occurred_on,page_from,page_to,claim_type,certainty,sensitivity,people,topics,media_unavailable,evidence_kind,source_author,conflict_key) VALUES(source_uuid,who,r->>'body',nullif(r->>'occurred_on','')::date,(r->>'page_from')::int,(r->>'page_to')::int,r->>'claim_type',CASE WHEN r->>'evidence_kind'='ocr' THEN 'ocr_unverified' ELSE 'unverified' END,'sensitive',ARRAY(SELECT jsonb_array_elements_text(r->'people')),ARRAY(SELECT jsonb_array_elements_text(r->'topics')),coalesce((r->>'media_unavailable')::boolean,false),r->>'evidence_kind',coalesce(r->>'source_author',''),coalesce(r->>'conflict_key',''));
END LOOP; RETURN source_uuid; END $$;
REVOKE ALL ON FUNCTION public.genesis_import_archive(uuid,jsonb,jsonb,boolean,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.genesis_import_archive(uuid,jsonb,jsonb,boolean,uuid) TO authenticated,service_role;
CREATE TRIGGER memory_artifacts_audit AFTER INSERT OR DELETE ON public.memory_artifacts FOR EACH ROW EXECUTE FUNCTION public.genesis_audit();