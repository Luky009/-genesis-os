CREATE TABLE public.ai_clones(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL,
 label text NOT NULL CHECK (length(label) BETWEEN 1 AND 80),
 subject text NOT NULL DEFAULT 'self' CHECK (subject='self'),
 enabled boolean NOT NULL DEFAULT true,
 simulation_acknowledged boolean NOT NULL CHECK (simulation_acknowledged),
 visibility text NOT NULL DEFAULT 'private' CHECK (visibility='private'),
 created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ai_clones_owner_idx ON public.ai_clones(owner_id);
CREATE TABLE public.intelligence_runs(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL,
 module text NOT NULL CHECK (module IN ('mirror','emotional','clone')),
 clone_id uuid REFERENCES public.ai_clones(id) ON DELETE SET NULL,
 record_ids uuid[] NOT NULL DEFAULT '{}',
 output jsonb NOT NULL,
 model text NOT NULL DEFAULT '' CHECK (length(model)<=100),
 ai_draft boolean NOT NULL DEFAULT true CHECK (ai_draft),
 visibility text NOT NULL DEFAULT 'private' CHECK (visibility='private'),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (pg_column_size(output) <= 200000));
CREATE INDEX intelligence_runs_owner_idx ON public.intelligence_runs(owner_id, created_at);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.ai_clones,public.intelligence_runs TO authenticated;
GRANT ALL ON public.ai_clones,public.intelligence_runs TO service_role;
ALTER TABLE public.ai_clones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intelligence_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_clones FORCE ROW LEVEL SECURITY;
ALTER TABLE public.intelligence_runs FORCE ROW LEVEL SECURITY;
CREATE POLICY ai_clones_read ON public.ai_clones FOR SELECT TO authenticated USING (owner_id=auth.uid());
CREATE POLICY ai_clones_insert ON public.ai_clones FOR INSERT TO authenticated WITH CHECK (owner_id=auth.uid() AND EXISTS(SELECT 1 FROM public.consents c WHERE c.user_id=auth.uid() AND c.accepted AND c.ai));
CREATE POLICY ai_clones_update ON public.ai_clones FOR UPDATE TO authenticated USING (owner_id=auth.uid()) WITH CHECK (owner_id=auth.uid());
CREATE POLICY ai_clones_delete ON public.ai_clones FOR DELETE TO authenticated USING (owner_id=auth.uid());
CREATE POLICY intelligence_runs_read ON public.intelligence_runs FOR SELECT TO authenticated USING (owner_id=auth.uid());
CREATE POLICY intelligence_runs_insert ON public.intelligence_runs FOR INSERT TO authenticated WITH CHECK (owner_id=auth.uid() AND EXISTS(SELECT 1 FROM public.consents c WHERE c.user_id=auth.uid() AND c.accepted AND c.ai) AND (clone_id IS NULL OR EXISTS(SELECT 1 FROM public.ai_clones k WHERE k.id=clone_id AND k.owner_id=auth.uid())) AND NOT EXISTS(SELECT 1 FROM unnest(record_ids) rid WHERE NOT EXISTS(SELECT 1 FROM public.memory_records r WHERE r.id=rid AND r.owner_id=auth.uid())));
CREATE POLICY intelligence_runs_delete ON public.intelligence_runs FOR DELETE TO authenticated USING (owner_id=auth.uid());
CREATE TRIGGER ai_clones_audit AFTER INSERT OR UPDATE OR DELETE ON public.ai_clones FOR EACH ROW EXECUTE FUNCTION public.genesis_audit();
CREATE TRIGGER intelligence_runs_audit AFTER INSERT OR DELETE ON public.intelligence_runs FOR EACH ROW EXECUTE FUNCTION public.genesis_audit();
CREATE OR REPLACE FUNCTION public.genesis_delete_data()
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$ DECLARE who uuid:=auth.uid(); pair uuid; other_id uuid; d public.entries; remaining jsonb; BEGIN IF who IS NULL THEN RAISE EXCEPTION 'Přihlaste se'; END IF; SELECT couple_id INTO pair FROM public.members WHERE user_id=who; PERFORM 1 FROM public.couples WHERE id=pair FOR UPDATE; SELECT user_id INTO other_id FROM public.members WHERE couple_id=pair AND user_id<>who; FOR d IN SELECT * FROM public.entries WHERE kind='duel' AND couple_id=pair FOR UPDATE LOOP SELECT coalesce(jsonb_agg(t),'[]'::jsonb) INTO remaining FROM jsonb_array_elements(d.payload->'turns') t WHERE t->>'actor'<>who::text; IF d.owner_id=who AND other_id IS NOT NULL THEN UPDATE public.entries SET owner_id=other_id,title='Vyjasnění po odchodu člena',body=CASE WHEN d.payload->>'summary_actor'=other_id::text THEN d.body ELSE '' END,payload=jsonb_build_object('state','ended','turns',remaining),shared=false WHERE id=d.id; ELSIF d.owner_id<>who THEN UPDATE public.entries SET body=CASE WHEN d.payload->>'summary_actor'=who::text THEN '' ELSE d.body END,payload=jsonb_build_object('state','ended','turns',remaining),shared=false WHERE id=d.id; END IF; END LOOP; DELETE FROM public.entries WHERE owner_id=who; DELETE FROM public.intelligence_runs WHERE owner_id=who; DELETE FROM public.ai_clones WHERE owner_id=who; DELETE FROM public.memory_corrections WHERE author_id=who; DELETE FROM public.memory_records WHERE owner_id=who; DELETE FROM public.memory_sources WHERE owner_id=who; DELETE FROM public.answers WHERE user_id=who; DELETE FROM public.invitations WHERE created_by=who; DELETE FROM public.members WHERE user_id=who; UPDATE public.profiles SET display_name='',bio='' WHERE id=who; DELETE FROM public.consents WHERE user_id=who; DELETE FROM public.consent_history WHERE user_id=who; DELETE FROM public.audit_events WHERE actor_id=who; IF pair IS NOT NULL THEN UPDATE public.couples SET created_by=other_id WHERE id=pair AND created_by=who AND other_id IS NOT NULL; DELETE FROM public.couples WHERE id=pair AND NOT EXISTS(SELECT 1 FROM public.members WHERE couple_id=pair); END IF; END $function$;