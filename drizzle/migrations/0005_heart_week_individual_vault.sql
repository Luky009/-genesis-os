CREATE TABLE public.heart_rules(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), couple_id uuid NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE, created_by uuid, effective_on date NOT NULL, target integer NOT NULL CHECK(target BETWEEN 1 AND 21), points integer NOT NULL CHECK(points BETWEEN 1 AND 10), bonus integer NOT NULL CHECK(bonus BETWEEN 0 AND 20), activities text[] NOT NULL CHECK(cardinality(activities)>0 AND activities <@ ARRAY['reflection','walk','household','rest','care']::text[]), strictness text NOT NULL DEFAULT 'balanced' CHECK(strictness='balanced'), reward_mode text NOT NULL DEFAULT 'vault' CHECK(reward_mode='vault'), earning_mode text NOT NULL DEFAULT 'individual' CHECK(earning_mode='individual'), created_at timestamptz NOT NULL DEFAULT now(), CHECK(extract(isodow FROM effective_on)=1));
GRANT SELECT ON public.heart_rules TO authenticated; GRANT ALL ON public.heart_rules TO service_role; ALTER TABLE public.heart_rules ENABLE ROW LEVEL SECURITY; ALTER TABLE public.heart_rules FORCE ROW LEVEL SECURITY;
CREATE TABLE public.heart_approvals(rule_id uuid NOT NULL REFERENCES public.heart_rules(id) ON DELETE CASCADE, user_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(rule_id,user_id));
GRANT SELECT ON public.heart_approvals TO authenticated; GRANT ALL ON public.heart_approvals TO service_role; ALTER TABLE public.heart_approvals ENABLE ROW LEVEL SECURITY; ALTER TABLE public.heart_approvals FORCE ROW LEVEL SECURITY;
CREATE TABLE public.heart_controls(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), couple_id uuid NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE, owner_id uuid NOT NULL, paused boolean NOT NULL, seq bigint GENERATED ALWAYS AS IDENTITY, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.heart_controls TO authenticated; GRANT ALL ON public.heart_controls TO service_role; ALTER TABLE public.heart_controls ENABLE ROW LEVEL SECURITY; ALTER TABLE public.heart_controls FORCE ROW LEVEL SECURITY;
CREATE TABLE public.heart_weeks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL, couple_id uuid NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE, rule_id uuid NOT NULL REFERENCES public.heart_rules(id), week_start date NOT NULL CHECK(extract(isodow FROM week_start)=1), perfect boolean, completed integer, exempt integer, planned integer, finalized_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(owner_id,week_start));
GRANT SELECT ON public.heart_weeks TO authenticated; GRANT ALL ON public.heart_weeks TO service_role; ALTER TABLE public.heart_weeks ENABLE ROW LEVEL SECURITY; ALTER TABLE public.heart_weeks FORCE ROW LEVEL SECURITY;
CREATE TABLE public.heart_agreements(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL, week_id uuid NOT NULL REFERENCES public.heart_weeks(id) ON DELETE CASCADE, activity text NOT NULL CHECK(activity IN ('reflection','walk','household','rest','care')), due_on date NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(week_id,activity,due_on));
GRANT SELECT ON public.heart_agreements TO authenticated; GRANT ALL ON public.heart_agreements TO service_role; ALTER TABLE public.heart_agreements ENABLE ROW LEVEL SECURITY; ALTER TABLE public.heart_agreements FORCE ROW LEVEL SECURITY;
CREATE TABLE public.heart_outcomes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL, agreement_id uuid NOT NULL REFERENCES public.heart_agreements(id) ON DELETE CASCADE, status text NOT NULL CHECK(status IN ('completed','missed','postponed','exempt','planned')), reason text NOT NULL CHECK(reason IN ('none','illness','work','childcare','emergency','other_obstacle','personal')), explanation text NOT NULL DEFAULT '' CHECK(length(explanation)<=2000), seq bigint GENERATED ALWAYS AS IDENTITY, created_at timestamptz NOT NULL DEFAULT now(), CHECK(status<>'exempt' OR reason IN ('illness','work','childcare','emergency','other_obstacle')), CHECK(reason NOT IN ('illness','work','childcare','emergency','other_obstacle') OR status='exempt'));
GRANT SELECT ON public.heart_outcomes TO authenticated; GRANT ALL ON public.heart_outcomes TO service_role; ALTER TABLE public.heart_outcomes ENABLE ROW LEVEL SECURITY; ALTER TABLE public.heart_outcomes FORCE ROW LEVEL SECURITY;
CREATE TABLE public.heart_rewards(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('tea','book','walk','rest','hobby')), tier integer NOT NULL CHECK(tier BETWEEN 1 AND 3), cost integer NOT NULL CHECK(cost BETWEEN 1 AND 10000), perfect_required integer NOT NULL CHECK(perfect_required BETWEEN 0 AND 52), active boolean NOT NULL DEFAULT true, previous_reward_id uuid REFERENCES public.heart_rewards(id) ON DELETE SET NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.heart_rewards TO authenticated; GRANT ALL ON public.heart_rewards TO service_role; ALTER TABLE public.heart_rewards ENABLE ROW LEVEL SECURITY; ALTER TABLE public.heart_rewards FORCE ROW LEVEL SECURITY;
CREATE TABLE public.heart_redemptions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL, reward_id uuid NOT NULL REFERENCES public.heart_rewards(id) ON DELETE CASCADE, kind text NOT NULL, tier integer NOT NULL, cost integer NOT NULL CHECK(cost>0), created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.heart_redemptions TO authenticated; GRANT ALL ON public.heart_redemptions TO service_role; ALTER TABLE public.heart_redemptions ENABLE ROW LEVEL SECURITY; ALTER TABLE public.heart_redemptions FORCE ROW LEVEL SECURITY;
CREATE TABLE public.heart_ledger(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL, delta integer NOT NULL CHECK(delta<>0), category text NOT NULL CHECK(category IN ('agreement','perfect_week','redemption','refund','reversal')), agreement_id uuid REFERENCES public.heart_agreements(id) ON DELETE CASCADE, week_id uuid REFERENCES public.heart_weeks(id) ON DELETE CASCADE, redemption_id uuid REFERENCES public.heart_redemptions(id) ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.heart_ledger TO authenticated; GRANT ALL ON public.heart_ledger TO service_role; ALTER TABLE public.heart_ledger ENABLE ROW LEVEL SECURITY; ALTER TABLE public.heart_ledger FORCE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX heart_once_refund ON public.heart_ledger(redemption_id) WHERE category='refund';
CREATE UNIQUE INDEX heart_once_perfect ON public.heart_ledger(week_id) WHERE category='perfect_week';
CREATE TABLE public.heart_requests(owner_id uuid NOT NULL, request_id uuid NOT NULL, operation text NOT NULL, input_hash text NOT NULL, result_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(owner_id,request_id));
GRANT SELECT ON public.heart_requests TO authenticated; GRANT ALL ON public.heart_requests TO service_role; ALTER TABLE public.heart_requests ENABLE ROW LEVEL SECURITY; ALTER TABLE public.heart_requests FORCE ROW LEVEL SECURITY;
CREATE INDEX heart_ledger_owner ON public.heart_ledger(owner_id,created_at); CREATE INDEX heart_outcome_latest ON public.heart_outcomes(agreement_id,seq DESC); CREATE INDEX heart_control_latest ON public.heart_controls(couple_id,owner_id,seq DESC);
CREATE FUNCTION public.genesis_heart_ready(pair uuid,who uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT public.genesis_member(pair,who) AND (SELECT count(*) FROM public.members WHERE couple_id=pair)=2 AND NOT EXISTS(SELECT 1 FROM public.members m WHERE m.couple_id=pair AND NOT public.genesis_consented(m.user_id)) $$;
REVOKE ALL ON FUNCTION public.genesis_heart_ready(uuid,uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.genesis_heart_ready(uuid,uuid) TO authenticated,service_role;
CREATE POLICY heart_rules_read ON public.heart_rules FOR SELECT TO authenticated USING(public.genesis_heart_ready(couple_id,auth.uid()) OR EXISTS(SELECT 1 FROM public.heart_weeks w WHERE w.rule_id=heart_rules.id AND w.owner_id=auth.uid()));
CREATE POLICY heart_approvals_read ON public.heart_approvals FOR SELECT TO authenticated USING(user_id=auth.uid() OR EXISTS(SELECT 1 FROM public.heart_rules r WHERE r.id=rule_id AND public.genesis_heart_ready(r.couple_id,auth.uid())));
CREATE POLICY heart_controls_read ON public.heart_controls FOR SELECT TO authenticated USING(public.genesis_member(couple_id,auth.uid()));
CREATE POLICY heart_weeks_read ON public.heart_weeks FOR SELECT TO authenticated USING(owner_id=auth.uid()); CREATE POLICY heart_agreements_read ON public.heart_agreements FOR SELECT TO authenticated USING(owner_id=auth.uid()); CREATE POLICY heart_outcomes_read ON public.heart_outcomes FOR SELECT TO authenticated USING(owner_id=auth.uid()); CREATE POLICY heart_rewards_read ON public.heart_rewards FOR SELECT TO authenticated USING(owner_id=auth.uid()); CREATE POLICY heart_redemptions_read ON public.heart_redemptions FOR SELECT TO authenticated USING(owner_id=auth.uid()); CREATE POLICY heart_ledger_read ON public.heart_ledger FOR SELECT TO authenticated USING(owner_id=auth.uid()); CREATE POLICY heart_requests_read ON public.heart_requests FOR SELECT TO authenticated USING(owner_id=auth.uid());
CREATE FUNCTION public.genesis_heart_action(operation text,request_uuid uuid,input jsonb DEFAULT '{}'::jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE who uuid:=auth.uid(); pair uuid; today date:=(now() AT TIME ZONE 'UTC')::date; next_week date:=date_trunc('week',now() AT TIME ZONE 'UTC')::date+7; result uuid; old_request public.heart_requests; rule public.heart_rules; wk public.heart_weeks; ag public.heart_agreements; reward public.heart_rewards; redemption public.heart_redemptions; latest public.heart_outcomes; bal bigint; rid uuid; st text; rs text; done integer; exceptions integer; total integer; isperfect boolean; start_day date; act text; credit integer;
BEGIN
IF who IS NULL OR request_uuid IS NULL THEN RAISE EXCEPTION 'Přihlaste se.'; END IF;
SELECT couple_id INTO pair FROM public.members WHERE user_id=who;
PERFORM 1 FROM public.couples WHERE id=pair FOR UPDATE;
PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(who::text,0));
SELECT * INTO old_request FROM public.heart_requests WHERE owner_id=who AND request_id=request_uuid;
IF FOUND THEN IF old_request.operation<>operation OR old_request.input_hash<>md5(input::text) THEN RAISE EXCEPTION 'Klíč akce už patří jinému požadavku.'; END IF; RETURN old_request.result_id; END IF;
IF operation='pause' THEN
IF pair IS NULL THEN RAISE EXCEPTION 'Chybí společný prostor.'; END IF;
INSERT INTO public.heart_controls(owner_id,couple_id,paused) VALUES(who,pair,coalesce((input->>'paused')::boolean,true)) RETURNING id INTO result;
ELSE
PERFORM 1 FROM public.consents WHERE user_id IN (SELECT user_id FROM public.members WHERE couple_id=pair) OR user_id=who ORDER BY user_id FOR SHARE;
IF NOT public.genesis_consented(who) THEN RAISE EXCEPTION 'Potvrďte vlastní souhlas.'; END IF;
IF operation NOT IN ('reward','archive_reward','refund') THEN
IF NOT public.genesis_heart_ready(pair,who) THEN RAISE EXCEPTION 'Jsou nutní dva členové s aktivním souhlasem.'; END IF;
IF EXISTS(SELECT 1 FROM (SELECT DISTINCT ON(owner_id) paused FROM public.heart_controls WHERE couple_id=pair ORDER BY owner_id,seq DESC) p WHERE p.paused) THEN RAISE EXCEPTION 'Heart Week je pozastavený.'; END IF;
END IF;
IF operation='propose' THEN
start_day:=(input->>'effective_on')::date;
IF start_day IS NULL OR start_day<next_week OR start_day>next_week+84 THEN RAISE EXCEPTION 'Pravidla platí nejdříve od příštího pondělí UTC.'; END IF;
INSERT INTO public.heart_rules(couple_id,created_by,effective_on,target,points,bonus,activities) VALUES(pair,who,start_day,(input->>'target')::int,(input->>'points')::int,(input->>'bonus')::int,ARRAY(SELECT jsonb_array_elements_text(input->'activities'))) RETURNING id INTO result;
ELSIF operation='approve' THEN
SELECT * INTO rule FROM public.heart_rules WHERE id=(input->>'id')::uuid AND couple_id=pair;
IF NOT FOUND OR rule.effective_on<=today THEN RAISE EXCEPTION 'Pravidla nelze schválit zpětně.'; END IF;
INSERT INTO public.heart_approvals(rule_id,user_id) VALUES(rule.id,who) ON CONFLICT DO NOTHING; result:=rule.id;
ELSIF operation='week' THEN
start_day:=(input->>'week_start')::date;
IF start_day IS NULL OR start_day<next_week OR start_day>next_week+84 OR extract(isodow FROM start_day)<>1 THEN RAISE EXCEPTION 'Plánujte budoucí týden od pondělí.'; END IF;
SELECT r.* INTO rule FROM public.heart_rules r WHERE r.couple_id=pair AND r.effective_on<=start_day AND (SELECT count(*) FROM public.heart_approvals a JOIN public.members m ON m.user_id=a.user_id AND m.couple_id=pair WHERE a.rule_id=r.id)=2 ORDER BY r.effective_on DESC,r.created_at DESC,r.id DESC LIMIT 1;
IF NOT FOUND THEN RAISE EXCEPTION 'Chybí oboustranně schválená pravidla.'; END IF;
INSERT INTO public.heart_weeks(owner_id,couple_id,rule_id,week_start) VALUES(who,pair,rule.id,start_day) ON CONFLICT(owner_id,week_start) DO NOTHING;
SELECT id INTO result FROM public.heart_weeks WHERE owner_id=who AND week_start=start_day;
ELSIF operation='plan' THEN
SELECT * INTO wk FROM public.heart_weeks WHERE id=(input->>'week_id')::uuid AND owner_id=who AND couple_id=pair;
IF NOT FOUND OR wk.week_start<=today THEN RAISE EXCEPTION 'Dohody se plánují před začátkem týdne.'; END IF;
SELECT * INTO rule FROM public.heart_rules WHERE id=wk.rule_id;
act:=input->>'activity'; start_day:=(input->>'due_on')::date;
IF act IS NULL OR NOT(act=ANY(rule.activities)) OR start_day IS NULL OR start_day<wk.week_start OR start_day>wk.week_start+6 OR (SELECT count(*) FROM public.heart_agreements WHERE week_id=wk.id)>=21 THEN RAISE EXCEPTION 'Dohoda neodpovídá pravidlům týdne.'; END IF;
INSERT INTO public.heart_agreements(owner_id,week_id,activity,due_on) VALUES(who,wk.id,act,start_day) ON CONFLICT(week_id,activity,due_on) DO NOTHING;
SELECT id INTO result FROM public.heart_agreements WHERE week_id=wk.id AND activity=act AND due_on=start_day;
ELSIF operation IN ('outcome','explain','undo') THEN
SELECT * INTO ag FROM public.heart_agreements WHERE id=(input->>'id')::uuid AND owner_id=who;
IF NOT FOUND THEN RAISE EXCEPTION 'Cizí nebo chybějící dohoda.'; END IF;
SELECT * INTO wk FROM public.heart_weeks WHERE id=ag.week_id AND couple_id=pair;
IF NOT FOUND OR today<wk.week_start OR (wk.finalized_at IS NOT NULL AND operation<>'explain') THEN RAISE EXCEPTION 'Týden ještě nezačal nebo je již uzavřen.'; END IF;
SELECT * INTO rule FROM public.heart_rules WHERE id=wk.rule_id;
SELECT * INTO latest FROM public.heart_outcomes WHERE agreement_id=ag.id ORDER BY seq DESC LIMIT 1;
SELECT coalesce(sum(delta),0)::int INTO credit FROM public.heart_ledger WHERE agreement_id=ag.id;
IF operation='undo' THEN
SELECT coalesce(sum(delta),0) INTO bal FROM public.heart_ledger WHERE owner_id=who;
IF credit>bal THEN RAISE EXCEPTION 'Vrácení by způsobilo záporný zůstatek; nejdříve vraťte odměnu.'; END IF;
IF credit>0 THEN INSERT INTO public.heart_ledger(owner_id,delta,category,agreement_id,week_id) VALUES(who,-credit,'reversal',ag.id,wk.id); END IF; st:='planned'; rs:='none';
ELSIF operation='explain' THEN st:=coalesce(latest.status,'planned'); rs:=coalesce(latest.reason,'none');
ELSE
st:=input->>'status'; rs:=coalesce(input->>'reason','none');
IF rs IN ('illness','work','childcare','emergency','other_obstacle') THEN st:='exempt'; END IF;
IF st NOT IN ('completed','missed','postponed','exempt') OR st IS NULL THEN RAISE EXCEPTION 'Neplatný stav.'; END IF;
IF credit>0 AND st<>'completed' THEN RAISE EXCEPTION 'Nejdříve dobrovolně vraťte přírůstek.'; END IF;
IF st='completed' AND credit=0 THEN INSERT INTO public.heart_ledger(owner_id,delta,category,agreement_id,week_id) VALUES(who,rule.points,'agreement',ag.id,wk.id); END IF;
END IF;
INSERT INTO public.heart_outcomes(owner_id,agreement_id,status,reason,explanation) VALUES(who,ag.id,st,rs,coalesce(input->>'explanation','')) RETURNING id INTO result;
ELSIF operation='reward' THEN
rid:=nullif(input->>'previous_id','')::uuid;
IF rid IS NOT NULL THEN UPDATE public.heart_rewards SET active=false WHERE id=rid AND owner_id=who; IF NOT FOUND THEN RAISE EXCEPTION 'Cizí odměna.'; END IF; END IF;
INSERT INTO public.heart_rewards(owner_id,kind,tier,cost,perfect_required,previous_reward_id) VALUES(who,input->>'kind',(input->>'tier')::int,(input->>'cost')::int,(input->>'perfect_required')::int,rid) RETURNING id INTO result;
ELSIF operation='archive_reward' THEN
UPDATE public.heart_rewards SET active=false WHERE id=(input->>'id')::uuid AND owner_id=who RETURNING id INTO result; IF result IS NULL THEN RAISE EXCEPTION 'Cizí odměna.'; END IF;
ELSIF operation='redeem' THEN
SELECT * INTO reward FROM public.heart_rewards WHERE id=(input->>'id')::uuid AND owner_id=who AND active;
IF NOT FOUND THEN RAISE EXCEPTION 'Odměna není dostupná.'; END IF;
SELECT coalesce(sum(delta),0) INTO bal FROM public.heart_ledger WHERE owner_id=who;
IF bal<reward.cost OR (SELECT count(*) FROM public.heart_weeks WHERE owner_id=who AND perfect)<reward.perfect_required THEN RAISE EXCEPTION 'Odměna zatím není odemčená.'; END IF;
INSERT INTO public.heart_redemptions(owner_id,reward_id,kind,tier,cost) VALUES(who,reward.id,reward.kind,reward.tier,reward.cost) RETURNING id INTO result;
INSERT INTO public.heart_ledger(owner_id,delta,category,redemption_id) VALUES(who,-reward.cost,'redemption',result);
ELSIF operation='refund' THEN
SELECT * INTO redemption FROM public.heart_redemptions WHERE id=(input->>'id')::uuid AND owner_id=who;
IF NOT FOUND THEN RAISE EXCEPTION 'Cizí čerpání.'; END IF;
INSERT INTO public.heart_ledger(owner_id,delta,category,redemption_id) VALUES(who,redemption.cost,'refund',redemption.id) ON CONFLICT DO NOTHING; result:=redemption.id;
ELSIF operation='finalize' THEN
SELECT * INTO wk FROM public.heart_weeks WHERE id=(input->>'id')::uuid AND owner_id=who AND couple_id=pair;
IF NOT FOUND OR today<wk.week_start+7 THEN RAISE EXCEPTION 'Týden lze vyhodnotit až po jeho skončení.'; END IF;
IF wk.finalized_at IS NOT NULL THEN result:=wk.id;
ELSE
SELECT * INTO rule FROM public.heart_rules WHERE id=wk.rule_id;
SELECT count(*),count(*) FILTER(WHERE o.status='completed'),count(*) FILTER(WHERE o.status='exempt') INTO total,done,exceptions FROM public.heart_agreements a LEFT JOIN LATERAL(SELECT status FROM public.heart_outcomes WHERE agreement_id=a.id ORDER BY seq DESC LIMIT 1) o ON true WHERE a.week_id=wk.id;
isperfect:=total>=rule.target AND total-exceptions>0 AND done=total-exceptions;
-- Any pause during the week invalidates the bonus, never penalises the balance.
IF EXISTS(SELECT 1 FROM public.heart_controls WHERE couple_id=pair AND paused AND (created_at AT TIME ZONE 'UTC')::date BETWEEN wk.week_start AND wk.week_start+6) OR EXISTS(SELECT 1 FROM (SELECT DISTINCT ON(owner_id) paused FROM public.heart_controls WHERE couple_id=pair AND (created_at AT TIME ZONE 'UTC')::date<wk.week_start ORDER BY owner_id,seq DESC) p WHERE p.paused) THEN isperfect:=false; END IF;
UPDATE public.heart_weeks SET perfect=isperfect,completed=done,exempt=exceptions,planned=total,finalized_at=now() WHERE id=wk.id;
IF isperfect AND rule.bonus>0 THEN INSERT INTO public.heart_ledger(owner_id,delta,category,week_id) VALUES(who,rule.bonus,'perfect_week',wk.id); END IF; result:=wk.id;
END IF;
ELSE RAISE EXCEPTION 'Neznámá akce.'; END IF;
END IF;
IF result IS NULL THEN RAISE EXCEPTION 'Akce nemá výsledek.'; END IF;
INSERT INTO public.heart_requests(owner_id,request_id,operation,input_hash,result_id) VALUES(who,request_uuid,operation,md5(input::text),result);
INSERT INTO public.audit_events(actor_id,action,evidence) VALUES(who,'heart:'||operation,jsonb_build_object('operation',operation));
RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.genesis_heart_action(text,uuid,jsonb) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.genesis_heart_action(text,uuid,jsonb) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.genesis_delete_data() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE who uuid:=auth.uid(); pair uuid; other_id uuid; d public.entries; remaining jsonb;
BEGIN
IF who IS NULL THEN RAISE EXCEPTION 'Přihlaste se'; END IF;
IF EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='genesis-archives' AND (storage.foldername(name))[1]=who::text) THEN RAISE EXCEPTION 'Nejdříve odstraňte soukromé soubory bezpečným výmazem v Nastavení.'; END IF;
SELECT couple_id INTO pair FROM public.members WHERE user_id=who; PERFORM 1 FROM public.couples WHERE id=pair FOR UPDATE; PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(who::text,0)); SELECT user_id INTO other_id FROM public.members WHERE couple_id=pair AND user_id<>who;
FOR d IN SELECT * FROM public.entries WHERE kind='duel' AND couple_id=pair FOR UPDATE LOOP
SELECT coalesce(jsonb_agg(t),'[]'::jsonb) INTO remaining FROM jsonb_array_elements(d.payload->'turns') t WHERE t->>'actor'<>who::text;
IF d.owner_id=who AND other_id IS NOT NULL THEN UPDATE public.entries SET owner_id=other_id,title='Vyjasnění po odchodu člena',body=CASE WHEN d.payload->>'summary_actor'=other_id::text THEN d.body ELSE '' END,payload=jsonb_build_object('state','ended','turns',remaining),shared=false WHERE id=d.id;
ELSIF d.owner_id<>who THEN UPDATE public.entries SET body=CASE WHEN d.payload->>'summary_actor'=who::text THEN '' ELSE d.body END,payload=jsonb_build_object('state','ended','turns',remaining),shared=false WHERE id=d.id; END IF;
END LOOP;
DELETE FROM public.heart_requests WHERE owner_id=who; DELETE FROM public.heart_ledger WHERE owner_id=who; DELETE FROM public.heart_redemptions WHERE owner_id=who; DELETE FROM public.heart_rewards WHERE owner_id=who; DELETE FROM public.heart_outcomes WHERE owner_id=who; DELETE FROM public.heart_agreements WHERE owner_id=who; DELETE FROM public.heart_weeks WHERE owner_id=who; DELETE FROM public.heart_controls WHERE owner_id=who; DELETE FROM public.heart_approvals WHERE user_id=who; UPDATE public.heart_rules SET created_by=NULL WHERE created_by=who; DELETE FROM public.heart_rules WHERE couple_id=pair AND NOT EXISTS(SELECT 1 FROM public.heart_weeks WHERE rule_id=heart_rules.id) AND NOT EXISTS(SELECT 1 FROM public.heart_approvals WHERE rule_id=heart_rules.id);
DELETE FROM public.entries WHERE owner_id=who; DELETE FROM public.intelligence_runs WHERE owner_id=who; DELETE FROM public.ai_clones WHERE owner_id=who; DELETE FROM public.memory_corrections WHERE author_id=who; DELETE FROM public.memory_records WHERE owner_id=who; DELETE FROM public.memory_sources WHERE owner_id=who; DELETE FROM public.answers WHERE user_id=who; DELETE FROM public.invitations WHERE created_by=who; DELETE FROM public.members WHERE user_id=who; UPDATE public.profiles SET display_name='',bio='' WHERE id=who; DELETE FROM public.consents WHERE user_id=who;
IF pair IS NOT NULL THEN UPDATE public.couples SET created_by=other_id WHERE id=pair AND created_by=who AND other_id IS NOT NULL; DELETE FROM public.couples WHERE id=pair AND NOT EXISTS(SELECT 1 FROM public.members WHERE couple_id=pair); END IF;
DELETE FROM public.consent_history WHERE user_id=who; DELETE FROM public.audit_events WHERE actor_id=who;
END $$;