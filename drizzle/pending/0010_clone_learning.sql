-- Etapa 4D Clone Learning v1. PENDING: not applied to Cloud until separately approved. Additive only.
ALTER TABLE public.consents ADD COLUMN IF NOT EXISTS clone_learning boolean NOT NULL DEFAULT false;
ALTER TABLE public.memory_records ADD COLUMN IF NOT EXISTS source_entry_ids uuid[] NOT NULL DEFAULT '{}';
ALTER TABLE public.memory_records ADD COLUMN IF NOT EXISTS confidence text CHECK (confidence IS NULL OR confidence IN ('low','medium','high'));
-- Widen (never narrow) allowed values; existing rows stay valid.
ALTER TABLE public.memory_records DROP CONSTRAINT IF EXISTS memory_records_claim_type_check;
ALTER TABLE public.memory_records ADD CONSTRAINT memory_records_claim_type_check CHECK (claim_type IN ('direct_quote','paraphrase','interpretation','hypothesis','fact','preference','emotion','contradiction'));
ALTER TABLE public.memory_sources DROP CONSTRAINT IF EXISTS memory_sources_source_kind_check;
ALTER TABLE public.memory_sources ADD CONSTRAINT memory_sources_source_kind_check CHECK (source_kind IN ('chat_pdf','ocr_transcript','working_summary','manual','shared_chat_learning'));

-- Consent history/audit now include clone_learning (metadata only).
CREATE OR REPLACE FUNCTION public.genesis_consent_history() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE o jsonb; n jsonb; who uuid;
BEGIN
 IF TG_OP<>'INSERT' THEN o:=jsonb_build_object('accepted',OLD.accepted,'ai',OLD.ai,'spotify',OLD.spotify,'voice',OLD.voice,'clone_learning',OLD.clone_learning,'version',OLD.version); who:=OLD.user_id; END IF;
 IF TG_OP<>'DELETE' THEN n:=jsonb_build_object('accepted',NEW.accepted,'ai',NEW.ai,'spotify',NEW.spotify,'voice',NEW.voice,'clone_learning',NEW.clone_learning,'version',NEW.version); who:=NEW.user_id; END IF;
 IF TG_OP='UPDATE' AND o=n THEN RETURN NEW; END IF;
 INSERT INTO public.consent_history(user_id,operation,before,after) VALUES(who,TG_OP,o,n);
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $f$;

CREATE OR REPLACE FUNCTION public.genesis_audit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE entity uuid; actor uuid:=auth.uid(); ev jsonb;
BEGIN
 IF actor IS NOT NULL THEN
  ev:=jsonb_build_object('operation',TG_OP,'table',TG_TABLE_NAME);
  IF TG_TABLE_NAME='entries' THEN
   entity:=CASE WHEN TG_OP='DELETE' THEN OLD.id ELSE NEW.id END;
   ev:=ev||jsonb_build_object('kind',CASE WHEN TG_OP='DELETE' THEN OLD.kind ELSE NEW.kind END);
   IF TG_OP='UPDATE' THEN
    IF NEW.shared IS DISTINCT FROM OLD.shared THEN ev:=ev||jsonb_build_object('sharing',CASE WHEN NEW.shared THEN 'shared' ELSE 'unshared' END); END IF;
    IF NEW.kind='duel' AND (NEW.payload->>'state') IS DISTINCT FROM (OLD.payload->>'state') THEN ev:=ev||jsonb_build_object('duel_state',NEW.payload->>'state'); END IF;
    IF NEW.kind='duel' AND (NEW.payload->>'approved_by') IS DISTINCT FROM (OLD.payload->>'approved_by') AND NEW.payload ? 'approved_by' THEN ev:=ev||jsonb_build_object('human_approval',true); END IF;
   ELSIF TG_OP='INSERT' THEN ev:=ev||jsonb_build_object('shared',NEW.shared);
   END IF;
  ELSIF TG_TABLE_NAME='consents' THEN
   IF TG_OP='UPDATE' THEN
    ev:=ev||jsonb_build_object('changed',(SELECT coalesce(jsonb_agg(k),'[]'::jsonb) FROM unnest(ARRAY['accepted','ai','spotify','voice','clone_learning']) k WHERE to_jsonb(NEW)->k IS DISTINCT FROM to_jsonb(OLD)->k));
    IF OLD.accepted AND NOT NEW.accepted THEN ev:=ev||jsonb_build_object('revoked',true); END IF;
   ELSIF TG_OP='DELETE' THEN ev:=ev||jsonb_build_object('revoked',true);
   END IF;
  END IF;
  INSERT INTO public.audit_events(actor_id,action,entity_id,evidence) VALUES(actor,TG_TABLE_NAME||':'||TG_OP,entity,ev);
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $function$;

-- True only when caller is in a two-member pair and BOTH have accepted+ai+clone_learning.
CREATE OR REPLACE FUNCTION public.genesis_learning_ready() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $f$
 SELECT auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM public.members WHERE user_id=auth.uid())
 AND (SELECT count(*) FROM public.members m JOIN public.consents c ON c.user_id=m.user_id AND c.accepted AND c.ai AND c.clone_learning
      WHERE m.couple_id=(SELECT couple_id FROM public.members WHERE user_id=auth.uid()))=2
$f$;

-- Explicit save only. Provenance (author, date) is derived here from entries, never from the model.
CREATE OR REPLACE FUNCTION public.genesis_save_chat_insights(source_uuid uuid, insights jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE who uuid:=auth.uid(); pair uuid; i jsonb; ids uuid[]; t text; authors text; last_on date; first_on date;
BEGIN
 IF who IS NULL THEN RAISE EXCEPTION 'Přihlaste se.'; END IF;
 IF NOT public.genesis_learning_ready() THEN RAISE EXCEPTION 'Učení vyžaduje souhlas s AI i s učením klonu u obou členů.'; END IF;
 IF EXISTS(SELECT 1 FROM public.memory_sources WHERE id=source_uuid) THEN
  IF EXISTS(SELECT 1 FROM public.memory_sources WHERE id=source_uuid AND owner_id=who) THEN RETURN source_uuid; END IF;
  RAISE EXCEPTION 'Neplatný zdroj.'; END IF;
 IF jsonb_typeof(insights)<>'array' OR jsonb_array_length(insights) NOT BETWEEN 1 AND 40 THEN RAISE EXCEPTION 'Neplatné poznatky.'; END IF;
 SELECT couple_id INTO pair FROM public.members WHERE user_id=who;
 SELECT min(created_at)::date,max(created_at)::date INTO first_on,last_on FROM public.entries WHERE kind='message' AND shared AND couple_id=pair
   AND id IN (SELECT (jsonb_array_elements_text(x->'entry_ids'))::uuid FROM jsonb_array_elements(insights) x);
 INSERT INTO public.memory_sources(id,owner_id,title,source_kind,origin_note,period_start,period_end,artifact_status,perspective,context_role,supplied_by)
 VALUES(source_uuid,who,'Poznatky ze společného chatu','shared_chat_learning','AI návrh z uživatelem spuštěné analýzy sdílených zpráv. Simulace perspektivy, nikoli výpověď ani souhlas druhého člena.',first_on,last_on,'not_applicable','one_sided','personal',who);
 FOR i IN SELECT value FROM jsonb_array_elements(insights) LOOP
  t:=i->>'type';
  IF t NOT IN ('fact','preference','interpretation','emotion','contradiction') THEN RAISE EXCEPTION 'Neplatný typ poznatku.'; END IF;
  IF length(coalesce(i->>'statement','')) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Neplatný text poznatku.'; END IF;
  ids:=ARRAY(SELECT DISTINCT jsonb_array_elements_text(i->'entry_ids')::uuid);
  IF cardinality(ids) NOT BETWEEN 1 AND 50 OR (SELECT count(*) FROM public.entries WHERE id=ANY(ids) AND kind='message' AND shared AND couple_id=pair)<>cardinality(ids) THEN RAISE EXCEPTION 'Zdrojová zpráva není sdílená zpráva vašeho prostoru.'; END IF;
  SELECT string_agg(DISTINCT coalesce(nullif(m.display_name,''),'člen'),', '),max(e.created_at)::date INTO authors,last_on FROM public.entries e LEFT JOIN public.members m ON m.user_id=e.owner_id AND m.couple_id=pair WHERE e.id=ANY(ids);
  INSERT INTO public.memory_records(source_id,owner_id,body,occurred_on,claim_type,certainty,sensitivity,review_status,evidence_kind,source_author,conflict_key,source_entry_ids,confidence)
  VALUES(source_uuid,who,left(i->>'statement',2000),last_on,t,'unverified','sensitive','draft','interpretation',left(authors,100),left(coalesce(i->>'conflict_key',''),100),ids,
   CASE WHEN t IN ('interpretation','emotion','contradiction') THEN 'low' WHEN i->>'confidence' IN ('low','medium','high') THEN i->>'confidence' ELSE 'low' END);
 END LOOP;
 RETURN source_uuid;
END $f$;
REVOKE EXECUTE ON FUNCTION public.genesis_learning_ready() FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.genesis_save_chat_insights(uuid,jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.genesis_learning_ready() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.genesis_save_chat_insights(uuid,jsonb) TO authenticated, service_role;