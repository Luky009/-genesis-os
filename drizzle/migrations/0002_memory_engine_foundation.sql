CREATE TABLE public.memory_sources(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL,
 title text NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
 source_kind text NOT NULL DEFAULT 'manual' CHECK (source_kind IN ('chat_pdf','ocr_transcript','working_summary','manual')),
 origin_note text NOT NULL DEFAULT '' CHECK (length(origin_note)<=2000),
 period_start date, period_end date,
 page_count int CHECK (page_count IS NULL OR page_count BETWEEN 1 AND 10000),
 artifact_status text NOT NULL DEFAULT 'pending_upload' CHECK (artifact_status IN ('pending_upload','attached','not_applicable')),
 perspective text NOT NULL DEFAULT 'one_sided' CHECK (perspective IN ('one_sided','own')),
 visibility text NOT NULL DEFAULT 'private' CHECK (visibility='private'),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (period_end IS NULL OR period_start IS NULL OR period_end>=period_start));
CREATE TABLE public.memory_records(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 source_id uuid NOT NULL REFERENCES public.memory_sources(id) ON DELETE CASCADE,
 owner_id uuid NOT NULL,
 body text NOT NULL CHECK (length(body) BETWEEN 1 AND 10000),
 occurred_on date,
 page_from int CHECK (page_from IS NULL OR page_from>=1),
 page_to int,
 claim_type text NOT NULL CHECK (claim_type IN ('direct_quote','paraphrase','interpretation','hypothesis')),
 certainty text NOT NULL DEFAULT 'unverified' CHECK (certainty IN ('verified_original','ocr_unverified','unverified','uncertain')),
 sensitivity text NOT NULL DEFAULT 'sensitive' CHECK (sensitivity IN ('ordinary','sensitive','safety')),
 review_status text NOT NULL DEFAULT 'draft' CHECK (review_status IN ('draft','reviewed','disputed','withdrawn')),
 people text[] NOT NULL DEFAULT '{}',
 topics text[] NOT NULL DEFAULT '{}',
 media_unavailable boolean NOT NULL DEFAULT false,
 visibility text NOT NULL DEFAULT 'private' CHECK (visibility='private'),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (page_to IS NULL OR (page_from IS NOT NULL AND page_to>=page_from)),
 CHECK (claim_type<>'direct_quote' OR page_from IS NOT NULL));
CREATE INDEX memory_records_owner_idx ON public.memory_records(owner_id, occurred_on);
CREATE INDEX memory_records_source_idx ON public.memory_records(source_id);
CREATE TABLE public.memory_corrections(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 record_id uuid NOT NULL REFERENCES public.memory_records(id) ON DELETE CASCADE,
 author_id uuid NOT NULL,
 kind text NOT NULL CHECK (kind IN ('correction','addition','own_perspective')),
 body text NOT NULL CHECK (length(body) BETWEEN 1 AND 4000),
 created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX memory_corrections_record_idx ON public.memory_corrections(record_id);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.memory_sources,public.memory_records,public.memory_corrections TO authenticated;
GRANT ALL ON public.memory_sources,public.memory_records,public.memory_corrections TO service_role;
ALTER TABLE public.memory_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memory_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memory_corrections ENABLE ROW LEVEL SECURITY;
CREATE POLICY memory_sources_read ON public.memory_sources FOR SELECT TO authenticated USING (owner_id=auth.uid());
CREATE POLICY memory_sources_insert ON public.memory_sources FOR INSERT TO authenticated WITH CHECK (owner_id=auth.uid() AND public.genesis_consented(auth.uid()));
CREATE POLICY memory_sources_update ON public.memory_sources FOR UPDATE TO authenticated USING (owner_id=auth.uid()) WITH CHECK (owner_id=auth.uid() AND public.genesis_consented(auth.uid()));
CREATE POLICY memory_sources_delete ON public.memory_sources FOR DELETE TO authenticated USING (owner_id=auth.uid());
CREATE POLICY memory_records_read ON public.memory_records FOR SELECT TO authenticated USING (owner_id=auth.uid());
CREATE POLICY memory_records_insert ON public.memory_records FOR INSERT TO authenticated WITH CHECK (owner_id=auth.uid() AND public.genesis_consented(auth.uid()) AND EXISTS(SELECT 1 FROM public.memory_sources s WHERE s.id=source_id AND s.owner_id=auth.uid()));
CREATE POLICY memory_records_update ON public.memory_records FOR UPDATE TO authenticated USING (owner_id=auth.uid()) WITH CHECK (owner_id=auth.uid() AND public.genesis_consented(auth.uid()) AND EXISTS(SELECT 1 FROM public.memory_sources s WHERE s.id=source_id AND s.owner_id=auth.uid()));
CREATE POLICY memory_records_delete ON public.memory_records FOR DELETE TO authenticated USING (owner_id=auth.uid());
CREATE POLICY memory_corrections_read ON public.memory_corrections FOR SELECT TO authenticated USING (author_id=auth.uid() OR EXISTS(SELECT 1 FROM public.memory_records r WHERE r.id=record_id AND r.owner_id=auth.uid()));
CREATE POLICY memory_corrections_insert ON public.memory_corrections FOR INSERT TO authenticated WITH CHECK (author_id=auth.uid() AND public.genesis_consented(auth.uid()) AND EXISTS(SELECT 1 FROM public.memory_records r WHERE r.id=record_id AND r.owner_id=auth.uid()));
CREATE POLICY memory_corrections_delete ON public.memory_corrections FOR DELETE TO authenticated USING (author_id=auth.uid());
CREATE TRIGGER memory_sources_audit AFTER INSERT OR UPDATE OR DELETE ON public.memory_sources FOR EACH ROW EXECUTE FUNCTION public.genesis_audit();
CREATE TRIGGER memory_records_audit AFTER INSERT OR UPDATE OR DELETE ON public.memory_records FOR EACH ROW EXECUTE FUNCTION public.genesis_audit();
CREATE TRIGGER memory_corrections_audit AFTER INSERT OR DELETE ON public.memory_corrections FOR EACH ROW EXECUTE FUNCTION public.genesis_audit();
CREATE OR REPLACE FUNCTION public.genesis_delete_data()
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$ DECLARE who uuid:=auth.uid(); pair uuid; other_id uuid; d public.entries; remaining jsonb; BEGIN IF who IS NULL THEN RAISE EXCEPTION 'Přihlaste se'; END IF; SELECT couple_id INTO pair FROM public.members WHERE user_id=who; PERFORM 1 FROM public.couples WHERE id=pair FOR UPDATE; SELECT user_id INTO other_id FROM public.members WHERE couple_id=pair AND user_id<>who; FOR d IN SELECT * FROM public.entries WHERE kind='duel' AND couple_id=pair FOR UPDATE LOOP SELECT coalesce(jsonb_agg(t),'[]'::jsonb) INTO remaining FROM jsonb_array_elements(d.payload->'turns') t WHERE t->>'actor'<>who::text; IF d.owner_id=who AND other_id IS NOT NULL THEN UPDATE public.entries SET owner_id=other_id,title='Vyjasnění po odchodu člena',body=CASE WHEN d.payload->>'summary_actor'=other_id::text THEN d.body ELSE '' END,payload=jsonb_build_object('state','ended','turns',remaining),shared=false WHERE id=d.id; ELSIF d.owner_id<>who THEN UPDATE public.entries SET body=CASE WHEN d.payload->>'summary_actor'=who::text THEN '' ELSE d.body END,payload=jsonb_build_object('state','ended','turns',remaining),shared=false WHERE id=d.id; END IF; END LOOP; DELETE FROM public.entries WHERE owner_id=who; DELETE FROM public.memory_corrections WHERE author_id=who; DELETE FROM public.memory_records WHERE owner_id=who; DELETE FROM public.memory_sources WHERE owner_id=who; DELETE FROM public.answers WHERE user_id=who; DELETE FROM public.invitations WHERE created_by=who; DELETE FROM public.members WHERE user_id=who; UPDATE public.profiles SET display_name='',bio='' WHERE id=who; DELETE FROM public.consents WHERE user_id=who; DELETE FROM public.consent_history WHERE user_id=who; DELETE FROM public.audit_events WHERE actor_id=who; IF pair IS NOT NULL THEN UPDATE public.couples SET created_by=other_id WHERE id=pair AND created_by=who AND other_id IS NOT NULL; DELETE FROM public.couples WHERE id=pair AND NOT EXISTS(SELECT 1 FROM public.members WHERE couple_id=pair); END IF; END $function$;