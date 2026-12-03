-- Genesis Foundation DB tests. Always aborts at the end (RAISE), so nothing persists.
-- SEPARATE TEST DATABASE ONLY — never run against production. Inserts synthetic auth.users rows (needs a privileged role not available to the agent). Status: PASSED on the isolated local DB via local/run.sh (2026-11-25); never run on production.
-- Result: the final error message is 'FOUNDATION TESTS PASSED' or names the failing assertion.
DO $t$
DECLARE a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
 pair uuid; tok uuid; a0 uuid; a_audit int; a_hist int; e_priv uuid; e_shared uuid; n int; ok boolean;
BEGIN
 INSERT INTO auth.users(id,email,aud,role) VALUES(a,'t-a@genesis.test','authenticated','authenticated'),(b,'t-b@genesis.test','authenticated','authenticated'),(c,'t-c@genesis.test','authenticated','authenticated');
 INSERT INTO public.profiles(id) VALUES(a),(b),(c) ON CONFLICT DO NOTHING;
 UPDATE public.profiles SET display_name='A' WHERE id=a; UPDATE public.profiles SET display_name='B' WHERE id=b; UPDATE public.profiles SET display_name='C' WHERE id=c;

 a0:=a;
 -- helper: act as user
 SET LOCAL ROLE authenticated;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'email','t-a@genesis.test','role','authenticated')::text,true);
 -- no consent -> cannot write
 ok:=false; BEGIN INSERT INTO public.entries(owner_id,kind,title) VALUES(a,'memory','x'); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: write without consent allowed'; END IF;
 INSERT INTO public.consents(user_id,accepted) VALUES(a,true);
 -- 4B regression: consent without profile must fail clearly; repeated create must not duplicate
 RESET ROLE; DELETE FROM public.profiles WHERE id=a; SET LOCAL ROLE authenticated;
 ok:=false; BEGIN PERFORM public.genesis_create_pair('Test'); EXCEPTION WHEN others THEN ok:=SQLERRM LIKE 'Chybí vlastní profil%'; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: create without profile not rejected clearly'; END IF;
 INSERT INTO public.profiles(id,display_name) VALUES(a,'A');
 pair:=public.genesis_create_pair('Test');
 ok:=false; BEGIN PERFORM public.genesis_create_pair('Test'); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok OR (SELECT count(*) FROM public.members WHERE user_id=a)<>1 THEN RAISE EXCEPTION 'FAIL: double create'; END IF;
 tok:=public.genesis_invite('t-b@genesis.test');
 INSERT INTO public.entries(owner_id,couple_id,kind,title,body) VALUES(a,pair,'memory','private','secret') RETURNING id INTO e_priv;
 INSERT INTO public.entries(owner_id,couple_id,kind,title,shared) VALUES(a,pair,'memory','shared',true) RETURNING id INTO e_shared;

 -- C (wrong recipient) cannot join
 PERFORM set_config('request.jwt.claims',json_build_object('sub',c,'email','t-c@genesis.test','role','authenticated')::text,true);
 INSERT INTO public.consents(user_id,accepted) VALUES(c,true);
 ok:=false; BEGIN PERFORM public.genesis_join(tok); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: wrong recipient joined'; END IF;
 SELECT count(*) INTO n FROM public.entries; IF n<>0 THEN RAISE EXCEPTION 'FAIL: outsider sees entries'; END IF;
 SELECT count(*) INTO n FROM public.invitations; IF n<>0 THEN RAISE EXCEPTION 'FAIL: outsider sees invitations'; END IF;

 -- B joins, sees shared only
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'email','t-b@genesis.test','role','authenticated')::text,true);
 INSERT INTO public.consents(user_id,accepted) VALUES(b,true);
 PERFORM public.genesis_join(tok);
 ok:=false; BEGIN PERFORM public.genesis_join(tok); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: invitation reusable'; END IF;
 SELECT count(*) INTO n FROM public.entries WHERE id=e_priv; IF n<>0 THEN RAISE EXCEPTION 'FAIL: partner reads private entry'; END IF;
 SELECT count(*) INTO n FROM public.entries WHERE id=e_shared; IF n<>1 THEN RAISE EXCEPTION 'FAIL: partner cannot read shared entry'; END IF;
 UPDATE public.entries SET title='hijack' WHERE id=e_shared; GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'FAIL: partner edited owner entry'; END IF;
 DELETE FROM public.entries WHERE id=e_shared; GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'FAIL: partner deleted owner entry'; END IF;
 SELECT count(*) INTO n FROM public.audit_events WHERE actor_id<>b; IF n<>0 THEN RAISE EXCEPTION 'FAIL: partner reads foreign audit'; END IF;
 SELECT count(*) INTO n FROM public.consent_history WHERE user_id<>b; IF n<>0 THEN RAISE EXCEPTION 'FAIL: partner reads foreign consent history'; END IF;

 -- privileged/internal functions
 ok:=false; BEGIN PERFORM public.genesis_log_security_event('admin'); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: arbitrary security event accepted'; END IF;
 PERFORM public.genesis_log_security_event('sign_in');
 ok:=false; BEGIN INSERT INTO public.audit_events(actor_id,action) VALUES(b,'forged'); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: direct audit insert allowed'; END IF;
 ok:=false; BEGIN INSERT INTO public.consent_history(user_id,operation) VALUES(b,'forged'); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: direct consent history insert allowed'; END IF;
 IF has_function_privilege('authenticated','public.genesis_audit()','EXECUTE') OR has_function_privilege('authenticated','public.genesis_consent_revoke()','EXECUTE') OR has_function_privilege('authenticated','public.genesis_consent_history()','EXECUTE') OR has_function_privilege('anon','public.genesis_delete_data()','EXECUTE') OR has_function_privilege('anon','public.genesis_invite(text)','EXECUTE') OR has_function_privilege('anon','public.genesis_log_security_event(text)','EXECUTE') THEN RAISE EXCEPTION 'FAIL: function EXECUTE grants too broad'; END IF;

 -- A revokes consent -> B loses shared read immediately
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'email','t-a@genesis.test','role','authenticated')::text,true);
 UPDATE public.consents SET accepted=false WHERE user_id=a;
 SELECT count(*) INTO n FROM public.consent_history WHERE user_id=a; IF n<>2 THEN RAISE EXCEPTION 'FAIL: consent history count % (expected 2)',n; END IF;
 SELECT count(*) INTO n FROM public.audit_events WHERE actor_id=a AND evidence->>'revoked'='true'; IF n<>1 THEN RAISE EXCEPTION 'FAIL: revocation not audited'; END IF;
 SELECT count(*) INTO n FROM public.audit_events WHERE actor_id=a AND (evidence::text LIKE '%secret%'); IF n<>0 THEN RAISE EXCEPTION 'FAIL: audit contains body text'; END IF;
 ok:=false; BEGIN INSERT INTO public.entries(owner_id,kind,title) VALUES(a,'memory','after'); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: write after revoke allowed'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'email','t-b@genesis.test','role','authenticated')::text,true);
 SELECT count(*) INTO n FROM public.entries WHERE owner_id=a; IF n<>0 THEN RAISE EXCEPTION 'FAIL: partner still reads after revoke'; END IF;

 -- expired invitation (new pair by C)
 PERFORM set_config('request.jwt.claims',json_build_object('sub',c,'email','t-c@genesis.test','role','authenticated')::text,true);
 PERFORM public.genesis_create_pair('C');
 tok:=public.genesis_invite('t-x@genesis.test');
 RESET ROLE; UPDATE public.invitations SET expires_at=now()-interval '1 second' WHERE token=tok;
 INSERT INTO auth.users(id,email,aud,role) VALUES(gen_random_uuid(),'t-x@genesis.test','authenticated','authenticated') RETURNING id INTO a;
 SET LOCAL ROLE authenticated;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'email','t-x@genesis.test','role','authenticated')::text,true);
 INSERT INTO public.consents(user_id,accepted) VALUES(a,true);
 ok:=false; BEGIN PERFORM public.genesis_join(tok); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: expired invitation accepted'; END IF;

 -- deletion (current semantics: full erase incl. audit + consent history)
 RESET ROLE;
 SELECT count(*) INTO a_audit FROM public.audit_events WHERE actor_id=a0; SELECT count(*) INTO a_hist FROM public.consent_history WHERE user_id=a0;
 SET LOCAL ROLE authenticated;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'email','t-b@genesis.test','role','authenticated')::text,true);
 PERFORM public.genesis_delete_data();
 PERFORM public.genesis_delete_data(); -- idempotent: second run must not fail
 RESET ROLE;
 SELECT count(*) INTO n FROM public.audit_events WHERE actor_id=a0; IF n<>a_audit THEN RAISE EXCEPTION 'FAIL: partner audit changed by deletion'; END IF;
 SELECT count(*) INTO n FROM public.consent_history WHERE user_id=a0; IF n<>a_hist THEN RAISE EXCEPTION 'FAIL: partner consent history changed by deletion'; END IF;
 SELECT count(*) INTO n FROM public.audit_events WHERE evidence::text LIKE '%'||b::text||'%' OR entity_id=b; IF n<>0 THEN RAISE EXCEPTION 'FAIL: audit still references deleted user'; END IF;
 SELECT count(*) INTO n FROM public.consents WHERE user_id=b; IF n<>0 THEN RAISE EXCEPTION 'FAIL: consent retained after delete'; END IF;
 SELECT count(*) INTO n FROM pg_tables WHERE schemaname='public' AND tablename ~ '(stat|aggreg|anonym|metric|counter)'; IF n<>0 THEN RAISE EXCEPTION 'FAIL: statistics retained'; END IF;
 SELECT count(*) INTO n FROM public.audit_events WHERE actor_id=b; IF n<>0 THEN RAISE EXCEPTION 'FAIL: audit retained after delete'; END IF;
 SELECT count(*) INTO n FROM public.consent_history WHERE user_id=b; IF n<>0 THEN RAISE EXCEPTION 'FAIL: consent history retained after delete'; END IF;
 SELECT count(*) INTO n FROM public.members WHERE user_id=b; IF n<>0 THEN RAISE EXCEPTION 'FAIL: membership retained after delete'; END IF;
 SELECT count(*) INTO n FROM public.entries WHERE id=e_priv; IF n<>1 THEN RAISE EXCEPTION 'FAIL: partner delete removed owner data'; END IF;

 RAISE EXCEPTION 'FOUNDATION TESTS PASSED';
END $t$;