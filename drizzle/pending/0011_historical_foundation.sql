-- Etapa 4D-H Historical Foundation. PENDING: apply only after separate approval, after 0010. Additive.
ALTER TABLE public.consents ADD COLUMN IF NOT EXISTS historical_archive text NOT NULL DEFAULT 'pending' CHECK (historical_archive IN ('pending','granted','declined','revoked'));
ALTER TABLE public.consents ADD COLUMN IF NOT EXISTS shared_analysis text NOT NULL DEFAULT 'pending' CHECK (shared_analysis IN ('pending','granted','declined','revoked'));
ALTER TABLE public.memory_records ADD COLUMN IF NOT EXISTS source_refs jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(source_refs)='array');
ALTER TABLE public.memory_sources ADD COLUMN IF NOT EXISTS basis text CHECK (basis IS NULL OR basis IN ('owner_supplied_historical_archive','shared_genesis_chat','mixed'));
ALTER TABLE public.memory_sources DROP CONSTRAINT IF EXISTS memory_sources_source_kind_check;
ALTER TABLE public.memory_sources ADD CONSTRAINT memory_sources_source_kind_check CHECK (source_kind IN ('chat_pdf','ocr_transcript','working_summary','manual','shared_chat_learning','historical_foundation'));

CREATE OR REPLACE FUNCTION public.genesis_consent_history() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE o jsonb; n jsonb; who uuid;
BEGIN
 IF TG_OP<>'INSERT' THEN o:=jsonb_build_object('accepted',OLD.accepted,'ai',OLD.ai,'spotify',OLD.spotify,'voice',OLD.voice,'clone_learning',OLD.clone_learning,'historical_archive',OLD.historical_archive,'shared_analysis',OLD.shared_analysis,'version',OLD.version); who:=OLD.user_id; END IF;
 IF TG_OP<>'DELETE' THEN n:=jsonb_build_object('accepted',NEW.accepted,'ai',NEW.ai,'spotify',NEW.spotify,'voice',NEW.voice,'clone_learning',NEW.clone_learning,'historical_archive',NEW.historical_archive,'shared_analysis',NEW.shared_analysis,'version',NEW.version); who:=NEW.user_id; END IF;
 IF TG_OP='UPDATE' AND o=n THEN RETURN NEW; END IF;
 INSERT INTO public.consent_history(user_id,operation,before,after) VALUES(who,TG_OP,o,n);
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $f$;

-- A member may only move their own gate; 'revoked' only from 'granted'; nobody sets another member's row (consents RLS is owner-only).
CREATE OR REPLACE FUNCTION public.genesis_gate_guard() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $f$
BEGIN
 IF TG_OP='INSERT' AND (NEW.historical_archive<>'pending' AND NEW.historical_archive<>'declined' AND NEW.historical_archive<>'granted' OR NEW.historical_archive='revoked' OR NEW.shared_analysis='revoked') THEN RAISE EXCEPTION 'Neplatný stav souhlasu.'; END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.historical_archive='revoked' AND OLD.historical_archive<>'granted' AND OLD.historical_archive<>'revoked' THEN RAISE EXCEPTION 'Odvolat lze jen udělený souhlas.'; END IF;
  IF NEW.shared_analysis='revoked' AND OLD.shared_analysis<>'granted' AND OLD.shared_analysis<>'revoked' THEN RAISE EXCEPTION 'Odvolat lze jen udělený souhlas.'; END IF;
 END IF;
 RETURN NEW;
END $f$;
DROP TRIGGER IF EXISTS consents_gate_guard ON public.consents;
CREATE TRIGGER consents_gate_guard BEFORE INSERT OR UPDATE ON public.consents FOR EACH ROW EXECUTE FUNCTION public.genesis_gate_guard();

-- Gate status of both members (states only, no content). Caller must be a member.
CREATE OR REPLACE FUNCTION public.genesis_foundation_gates() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $f$
 SELECT coalesce(jsonb_agg(jsonb_build_object('me',m.user_id=auth.uid(),'name',m.display_name,'ai',coalesce(c.accepted AND c.ai,false),'clone_learning',coalesce(c.clone_learning,false),'historical_archive',coalesce(c.historical_archive,'pending'),'shared_analysis',coalesce(c.shared_analysis,'pending')) ORDER BY m.user_id<>auth.uid()),'[]'::jsonb)
 FROM public.members m LEFT JOIN public.consents c ON c.user_id=m.user_id
 WHERE m.couple_id=(SELECT couple_id FROM public.members WHERE user_id=auth.uid())
$f$;

-- Private archive workspace: the supplier's own accepted+ai+clone_learning+historical_archive.
CREATE OR REPLACE FUNCTION public.genesis_archive_ready() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $f$
 SELECT EXISTS(SELECT 1 FROM public.consents WHERE user_id=auth.uid() AND accepted AND ai AND clone_learning AND historical_archive='granted')
$f$;
-- Joint output: two members, both with all five gates.
CREATE OR REPLACE FUNCTION public.genesis_joint_ready() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $f$
 SELECT public.genesis_learning_ready() AND (SELECT count(*) FROM public.members m JOIN public.consents c ON c.user_id=m.user_id AND c.historical_archive='granted' AND c.shared_analysis='granted' WHERE m.couple_id=(SELECT couple_id FROM public.members WHERE user_id=auth.uid()))=2
$f$;

-- Explicit save of confirmed insights. refs: [{kind:'ocr_page'|'summary_record'|'message', id}]. Provenance derived here.
CREATE OR REPLACE FUNCTION public.genesis_save_foundation_insights(source_uuid uuid, insights jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE who uuid:=auth.uid(); pair uuid; i jsonb; ref jsonb; t text; refs jsonb; built jsonb; rr public.memory_records; ee public.entries; has_archive boolean:=false; has_chat boolean:=false; author text; last_at timestamptz; ids uuid[]; ocr_unc boolean;
BEGIN
 IF who IS NULL THEN RAISE EXCEPTION 'Přihlaste se.'; END IF;
 IF EXISTS(SELECT 1 FROM public.memory_sources WHERE id=source_uuid) THEN
  IF EXISTS(SELECT 1 FROM public.memory_sources WHERE id=source_uuid AND owner_id=who) THEN RETURN source_uuid; END IF; RAISE EXCEPTION 'Neplatný zdroj.'; END IF;
 IF jsonb_typeof(insights)<>'array' OR jsonb_array_length(insights) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Neplatné poznatky.'; END IF;
 SELECT couple_id INTO pair FROM public.members WHERE user_id=who;
 SELECT bool_or(r->>'kind' IN ('ocr_page','summary_record')),bool_or(r->>'kind'='message') INTO has_archive,has_chat FROM jsonb_array_elements(insights) x, jsonb_array_elements(x->'refs') r;
 IF coalesce(has_archive,false) AND NOT public.genesis_archive_ready() THEN RAISE EXCEPTION 'Zpracování historického archivu vyžaduje váš souhlas s archivem, AI a učením klonu.'; END IF;
 IF coalesce(has_chat,false) AND NOT public.genesis_learning_ready() THEN RAISE EXCEPTION 'Společný chat vyžaduje souhlas s AI i učením klonu u obou členů.'; END IF;
 INSERT INTO public.memory_sources(id,owner_id,title,source_kind,origin_note,artifact_status,perspective,context_role,supplied_by,basis)
 VALUES(source_uuid,who,'Historical Foundation – soukromé poznatky','historical_foundation','AI návrhy z uživatelem spuštěné analýzy. Archiv je jednostranně dodaný vlastníkem (owner_supplied_historical_archive), není společně ověřený ani profilem druhého člena. Originální screenshoty nebyly vizuálně ověřeny; OCR je pomocný přepis.','not_applicable','one_sided','relationship_working',who,
  CASE WHEN coalesce(has_archive,false) AND coalesce(has_chat,false) THEN 'mixed' WHEN coalesce(has_chat,false) THEN 'shared_genesis_chat' ELSE 'owner_supplied_historical_archive' END);
 FOR i IN SELECT value FROM jsonb_array_elements(insights) LOOP
  t:=i->>'type';
  IF t NOT IN ('fact','preference','interpretation','emotion','contradiction','hypothesis') THEN RAISE EXCEPTION 'Neplatný typ poznatku.'; END IF;
  IF length(coalesce(i->>'statement','')) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Neplatný text poznatku.'; END IF;
  IF jsonb_typeof(i->'refs')<>'array' OR jsonb_array_length(i->'refs') NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'Poznatek musí mít zdroje.'; END IF;
  built:='[]'; ids:='{}'; author:=NULL; last_at:=NULL; ocr_unc:=false;
  FOR ref IN SELECT value FROM jsonb_array_elements(i->'refs') LOOP
   IF ref->>'kind' IN ('ocr_page','summary_record') THEN
    SELECT * INTO rr FROM public.memory_records WHERE id=(ref->>'id')::uuid AND owner_id=who AND evidence_kind=CASE WHEN ref->>'kind'='ocr_page' THEN 'ocr' ELSE 'summary' END;
    IF rr.id IS NULL THEN RAISE EXCEPTION 'Archivní zdroj nepatří vlastníkovi.'; END IF;
    IF rr.certainty<>'verified_original' THEN ocr_unc:=true; END IF;
    built:=built||jsonb_build_object('kind',ref->>'kind','record_id',rr.id,'source_id',rr.source_id,'artifact_id',(SELECT id FROM public.memory_artifacts WHERE source_id=rr.source_id AND kind='pdf' LIMIT 1),'page',rr.page_from,'certainty',rr.certainty,'visual_status','not_verified','supplied_by',who,'basis','owner_supplied_historical_archive','primary',ref->>'kind'='ocr_page');
   ELSIF ref->>'kind'='message' THEN
    SELECT * INTO ee FROM public.entries WHERE id=(ref->>'id')::uuid AND kind='message' AND shared AND couple_id=pair;
    IF ee.id IS NULL THEN RAISE EXCEPTION 'Zdrojová zpráva není sdílená zpráva vašeho prostoru.'; END IF;
    ids:=ids||ee.id; last_at:=greatest(last_at,ee.created_at);
    author:=concat_ws(', ',author,(SELECT nullif(display_name,'') FROM public.members WHERE user_id=ee.owner_id AND couple_id=pair));
    built:=built||jsonb_build_object('kind','message','entry_id',ee.id,'author_id',ee.owner_id,'at',ee.created_at,'basis','shared_genesis_chat','primary',true);
   ELSE RAISE EXCEPTION 'Neznámý typ zdroje.'; END IF;
  END LOOP;
  INSERT INTO public.memory_records(source_id,owner_id,body,occurred_on,page_from,page_to,claim_type,certainty,sensitivity,review_status,evidence_kind,source_author,conflict_key,source_entry_ids,source_refs,confidence)
  VALUES(source_uuid,who,left(i->>'statement',2000),last_at::date,
   (SELECT min((r->>'page')::int) FROM jsonb_array_elements(built) r WHERE r ? 'page'),(SELECT max((r->>'page')::int) FROM jsonb_array_elements(built) r WHERE r ? 'page'),
   t,CASE WHEN ocr_unc OR t IN ('interpretation','emotion','contradiction','hypothesis') THEN 'unverified' ELSE 'unverified' END,
   CASE WHEN coalesce((i->>'safety')::boolean,false) THEN 'safety' ELSE 'sensitive' END,'draft','interpretation',left(coalesce(author,''),100),left(coalesce(i->>'conflict_key',''),100),ids,built,
   CASE WHEN t IN ('interpretation','emotion','contradiction','hypothesis') OR ocr_unc THEN 'low' WHEN i->>'confidence' IN ('low','medium','high') THEN i->>'confidence' ELSE 'low' END);
 END LOOP;
 RETURN source_uuid;
END $f$;
ALTER TABLE public.memory_records DROP CONSTRAINT IF EXISTS memory_records_claim_type_check;
ALTER TABLE public.memory_records ADD CONSTRAINT memory_records_claim_type_check CHECK (claim_type IN ('direct_quote','paraphrase','interpretation','hypothesis','fact','preference','emotion','contradiction'));
REVOKE EXECUTE ON FUNCTION public.genesis_foundation_gates(), public.genesis_archive_ready(), public.genesis_joint_ready(), public.genesis_save_foundation_insights(uuid,jsonb), public.genesis_gate_guard() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.genesis_foundation_gates(), public.genesis_archive_ready(), public.genesis_joint_ready(), public.genesis_save_foundation_insights(uuid,jsonb) TO authenticated, service_role;