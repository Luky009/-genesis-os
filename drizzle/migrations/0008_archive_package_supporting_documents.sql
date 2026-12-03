ALTER TABLE public.memory_artifacts DROP CONSTRAINT memory_artifacts_kind_check;
ALTER TABLE public.memory_artifacts ADD CONSTRAINT memory_artifacts_kind_check CHECK(kind IN ('pdf','ocr','records','history_markdown','readme'));
CREATE FUNCTION public.genesis_import_archive_package(source_uuid uuid, artifacts jsonb, records jsonb, working boolean, previous_uuid uuid DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE who uuid:=auth.uid(); a jsonb; core jsonb; result uuid;
BEGIN
IF who IS NULL OR NOT public.genesis_consented(who) THEN RAISE EXCEPTION 'Potvrďte vlastní souhlas.'; END IF;
IF jsonb_typeof(artifacts)<>'array' OR jsonb_array_length(artifacts) NOT BETWEEN 1 AND 5 THEN RAISE EXCEPTION 'Neplatné soubory balíčku.'; END IF;
IF EXISTS(SELECT 1 FROM jsonb_array_elements(artifacts) x WHERE x->>'kind' NOT IN ('pdf','ocr','records','history_markdown','readme') OR x->>'kind' IS NULL) THEN RAISE EXCEPTION 'Neplatný typ souboru.'; END IF;
SELECT jsonb_agg(x) INTO core FROM jsonb_array_elements(artifacts) x WHERE x->>'kind' IN ('pdf','ocr','records');
result:=public.genesis_import_archive(source_uuid,core,records,working,previous_uuid);
FOR a IN SELECT value FROM jsonb_array_elements(artifacts) WHERE value->>'kind' IN ('history_markdown','readme') LOOP
IF a->>'path' NOT LIKE who::text||'/'||source_uuid::text||'/%' OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='genesis-archives' AND name=a->>'path') THEN RAISE EXCEPTION 'Chybí soukromý dokument.'; END IF;
INSERT INTO public.memory_artifacts(source_id,owner_id,kind,object_path,sha256,page_count) VALUES(source_uuid,who,a->>'kind',a->>'path',a->>'sha256',51) ON CONFLICT(source_id,kind) DO NOTHING;
END LOOP; RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.genesis_import_archive_package(uuid,jsonb,jsonb,boolean,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.genesis_import_archive_package(uuid,jsonb,jsonb,boolean,uuid) TO authenticated,service_role;