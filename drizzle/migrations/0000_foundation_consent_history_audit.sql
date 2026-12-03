CREATE TABLE public.consent_history(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 operation text NOT NULL,
 before jsonb,
 after jsonb,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX consent_history_user_idx ON public.consent_history(user_id, created_at DESC);
GRANT SELECT ON public.consent_history TO authenticated;
GRANT ALL ON public.consent_history TO service_role;
ALTER TABLE public.consent_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consent_history FORCE ROW LEVEL SECURITY;
CREATE POLICY consent_history_own ON public.consent_history FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.genesis_consent_history()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE o jsonb; n jsonb; who uuid;
BEGIN
 IF TG_OP<>'INSERT' THEN o:=jsonb_build_object('accepted',OLD.accepted,'ai',OLD.ai,'spotify',OLD.spotify,'voice',OLD.voice,'version',OLD.version); who:=OLD.user_id; END IF;
 IF TG_OP<>'DELETE' THEN n:=jsonb_build_object('accepted',NEW.accepted,'ai',NEW.ai,'spotify',NEW.spotify,'voice',NEW.voice,'version',NEW.version); who:=NEW.user_id; END IF;
 IF TG_OP='UPDATE' AND o=n THEN RETURN NEW; END IF;
 INSERT INTO public.consent_history(user_id,operation,before,after) VALUES(who,TG_OP,o,n);
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.genesis_consent_history() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER consent_history AFTER INSERT OR UPDATE OR DELETE ON public.consents FOR EACH ROW EXECUTE FUNCTION public.genesis_consent_history();

CREATE OR REPLACE FUNCTION public.genesis_audit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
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
    ev:=ev||jsonb_build_object('changed',(SELECT coalesce(jsonb_agg(k),'[]'::jsonb) FROM unnest(ARRAY['accepted','ai','spotify','voice']) k WHERE to_jsonb(NEW)->k IS DISTINCT FROM to_jsonb(OLD)->k));
    IF OLD.accepted AND NOT NEW.accepted THEN ev:=ev||jsonb_build_object('revoked',true); END IF;
   ELSIF TG_OP='DELETE' THEN ev:=ev||jsonb_build_object('revoked',true);
   END IF;
  END IF;
  INSERT INTO public.audit_events(actor_id,action,entity_id,evidence) VALUES(actor,TG_TABLE_NAME||':'||TG_OP,entity,ev);
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.genesis_log_security_event(event_kind text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Přihlaste se'; END IF;
 IF event_kind NOT IN ('sign_in','sign_out','password_changed') THEN RAISE EXCEPTION 'Neznámá událost'; END IF;
 IF event_kind='sign_in' AND EXISTS(SELECT 1 FROM public.audit_events WHERE actor_id=auth.uid() AND action='security:sign_in' AND created_at>now()-interval '1 minute') THEN RETURN; END IF;
 INSERT INTO public.audit_events(actor_id,action,evidence) VALUES(auth.uid(),'security:'||event_kind,jsonb_build_object('event',event_kind));
END $$;
REVOKE ALL ON FUNCTION public.genesis_log_security_event(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.genesis_log_security_event(text) TO authenticated;