-- Read-only schema checks. Limits: deletion order is matched by statement text (rewording trips it);
-- 'no statistics' only inspects table names; this does NOT prove two-user isolation (see local/run.sh).
-- Read-only schema checks (safe to run against the live database; reads catalog only, no data).
DO $c$
DECLARE def text; p_audit int; p_hist int; last_producing int; n int;
BEGIN
 def:=pg_get_functiondef('public.genesis_delete_data()'::regprocedure);
 p_audit:=strpos(def,'DELETE FROM public.audit_events WHERE actor_id=who');
 p_hist:=strpos(def,'DELETE FROM public.consent_history WHERE user_id=who');
 IF p_audit=0 OR p_hist=0 THEN RAISE EXCEPTION 'FAIL: delete_data missing audit/consent_history cleanup'; END IF;
 -- every statement touching audited tables (entries, answers, consents, profiles) must precede the audit cleanup
 last_producing:=greatest(strpos(def,'DELETE FROM public.consents WHERE user_id=who'),strpos(def,'UPDATE public.profiles'),strpos(def,'DELETE FROM public.answers'),strpos(def,'DELETE FROM public.entries WHERE owner_id=who'));
 IF last_producing>p_audit OR strpos(def,'DELETE FROM public.consents WHERE user_id=who')>p_hist THEN RAISE EXCEPTION 'FAIL: audit-producing step after final cleanup'; END IF;
 IF strpos(substr(def,p_audit),'public.entries')>0 OR strpos(substr(def,p_audit),'public.consents ')>0 OR strpos(substr(def,p_audit),'public.profiles')>0 OR strpos(substr(def,p_audit),'public.answers')>0 THEN RAISE EXCEPTION 'FAIL: audited table touched after audit cleanup'; END IF;
 -- tables touched after cleanup (couples) carry no audit trigger
 SELECT count(*) INTO n FROM pg_trigger WHERE tgrelid='public.couples'::regclass AND NOT tgisinternal; IF n<>0 THEN RAISE EXCEPTION 'FAIL: couples has triggers that may re-create audit rows'; END IF;
 -- no retained statistics/aggregate tables
 SELECT count(*) INTO n FROM pg_tables WHERE schemaname='public' AND (tablename ~ '(stat|aggreg|anonym|metric|counter)'); IF n<>0 THEN RAISE EXCEPTION 'FAIL: statistics table exists'; END IF;
 -- RLS forced everywhere
 SELECT count(*) INTO n FROM pg_class c JOIN pg_namespace s ON s.oid=c.relnamespace WHERE s.nspname='public' AND c.relkind='r' AND NOT (c.relrowsecurity AND c.relforcerowsecurity); IF n<>0 THEN RAISE EXCEPTION 'FAIL: table without forced RLS'; END IF;
 -- no direct writes to audit tables: with forced RLS, writes are blocked unless a write policy exists
 IF EXISTS(SELECT 1 FROM pg_policies WHERE tablename='audit_events' AND cmd IN ('INSERT','ALL')) THEN RAISE EXCEPTION 'FAIL: audit insert policy'; END IF;
 IF has_table_privilege('authenticated','public.consent_history','INSERT') OR has_table_privilege('anon','public.consent_history','SELECT') THEN RAISE EXCEPTION 'FAIL: consent_history grants'; END IF;
 -- function ACLs
 IF has_function_privilege('anon','public.genesis_delete_data()','EXECUTE') OR has_function_privilege('authenticated','public.genesis_audit()','EXECUTE') OR has_function_privilege('authenticated','public.genesis_consent_history()','EXECUTE') OR has_function_privilege('authenticated','public.genesis_consent_revoke()','EXECUTE') OR has_function_privilege('anon','public.genesis_log_security_event(text)','EXECUTE') THEN RAISE EXCEPTION 'FAIL: function ACL too broad'; END IF;
 SELECT count(*) INTO n FROM pg_proc p JOIN pg_namespace s ON s.oid=p.pronamespace WHERE s.nspname='public' AND p.proname LIKE 'genesis%' AND p.prosecdef AND NOT (coalesce(array_to_string(p.proconfig,','),'') LIKE '%search_path=""%'); IF n<>0 THEN RAISE EXCEPTION 'FAIL: SECURITY DEFINER without empty search_path'; END IF;
 RAISE NOTICE 'SCHEMA CHECKS PASSED';
END $c$;