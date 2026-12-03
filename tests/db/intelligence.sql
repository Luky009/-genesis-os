-- Etapa 2.0 Intelligence DB isolation tests (ai_clones, intelligence_runs). Always aborts at the end, nothing persists.
-- SEPARATE TEST DATABASE ONLY — synthetic identities, never production. Run via local/run.sh.
DO $t$
DECLARE a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); pair uuid; tok uuid; src uuid; rec uuid; cl uuid; brun uuid; n int; ok boolean;
BEGIN
 INSERT INTO auth.users(id,email,aud,role) VALUES(a,'i-a@genesis.test','authenticated','authenticated'),(b,'i-b@genesis.test','authenticated','authenticated');
 INSERT INTO public.profiles(id) VALUES(a),(b) ON CONFLICT DO NOTHING;
 SET LOCAL ROLE authenticated;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'email','i-a@genesis.test','role','authenticated')::text,true);
 INSERT INTO public.consents(user_id,accepted,ai) VALUES(a,true,false);
 pair:=public.genesis_create_pair('T'); tok:=public.genesis_invite('i-b@genesis.test');
 INSERT INTO public.memory_sources(owner_id,title) VALUES(a,'s') RETURNING id INTO src;
 INSERT INTO public.memory_records(source_id,owner_id,body,claim_type) VALUES(src,a,'private body','paraphrase') RETURNING id INTO rec;
 -- AI consent off -> no clone, no saved run
 ok:=false; BEGIN INSERT INTO public.ai_clones(owner_id,label,simulation_acknowledged) VALUES(a,'k',true); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: clone without ai consent'; END IF;
 ok:=false; BEGIN INSERT INTO public.intelligence_runs(owner_id,module,output) VALUES(a,'emotional','{}'); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: run saved without ai consent'; END IF;
 UPDATE public.consents SET ai=true WHERE user_id=a;
 ok:=false; BEGIN INSERT INTO public.ai_clones(owner_id,label,simulation_acknowledged) VALUES(a,'k',false); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: clone without simulation acknowledgement'; END IF;
 ok:=false; BEGIN INSERT INTO public.ai_clones(owner_id,label,simulation_acknowledged,subject) VALUES(a,'k',true,'partner'); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: clone of partner allowed'; END IF;
 INSERT INTO public.ai_clones(owner_id,label,simulation_acknowledged) VALUES(a,'k',true) RETURNING id INTO cl;
 INSERT INTO public.intelligence_runs(owner_id,module,record_ids,clone_id,output) VALUES(a,'mirror',ARRAY[rec],cl,'{"x":1}');
 ok:=false; BEGIN INSERT INTO public.intelligence_runs(owner_id,module,output,visibility) VALUES(a,'mirror','{}','shared'); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: shared run allowed'; END IF;
 SELECT count(*) INTO n FROM public.audit_events WHERE actor_id=a AND action LIKE 'intelligence_runs:%' AND evidence::text LIKE '%x%1%'; IF n<>0 THEN RAISE EXCEPTION 'FAIL: audit contains output'; END IF;
 -- partner B
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'email','i-b@genesis.test','role','authenticated')::text,true);
 INSERT INTO public.consents(user_id,accepted,ai) VALUES(b,true,true); PERFORM public.genesis_join(tok);
 SELECT count(*) INTO n FROM public.memory_records; IF n<>0 THEN RAISE EXCEPTION 'FAIL: partner reads private memory'; END IF;
 SELECT count(*) INTO n FROM public.intelligence_runs; IF n<>0 THEN RAISE EXCEPTION 'FAIL: partner reads runs'; END IF;
 SELECT count(*) INTO n FROM public.ai_clones; IF n<>0 THEN RAISE EXCEPTION 'FAIL: partner reads clones'; END IF;
 ok:=false; BEGIN INSERT INTO public.intelligence_runs(owner_id,module,output) VALUES(a,'mirror','{}'); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: partner writes run as owner'; END IF;
 ok:=false; BEGIN INSERT INTO public.intelligence_runs(owner_id,module,record_ids,output) VALUES(b,'mirror',ARRAY[rec],'{}'); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: partner references foreign record'; END IF;
 ok:=false; BEGIN INSERT INTO public.intelligence_runs(owner_id,module,clone_id,output) VALUES(b,'clone',cl,'{}'); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: partner uses foreign clone'; END IF;
 UPDATE public.ai_clones SET enabled=false WHERE id=cl; GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'FAIL: partner toggles clone'; END IF;
 DELETE FROM public.ai_clones WHERE id=cl; GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'FAIL: partner deletes clone'; END IF;
 INSERT INTO public.intelligence_runs(owner_id,module,output) VALUES(b,'emotional','{}') RETURNING id INTO brun;
 -- A: revoke AI blocks new saves; owner can disable clone; deletion removes own runs/clones only
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'email','i-a@genesis.test','role','authenticated')::text,true);
 UPDATE public.consents SET ai=false WHERE user_id=a;
 ok:=false; BEGIN INSERT INTO public.intelligence_runs(owner_id,module,output) VALUES(a,'emotional','{}'); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: run saved after ai revoke'; END IF;
 UPDATE public.ai_clones SET enabled=false WHERE id=cl; GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'FAIL: owner cannot disable clone'; END IF;
 PERFORM public.genesis_delete_data();
 RESET ROLE;
 SELECT count(*) INTO n FROM public.intelligence_runs WHERE owner_id=a; IF n<>0 THEN RAISE EXCEPTION 'FAIL: runs survive deletion'; END IF;
 SELECT count(*) INTO n FROM public.ai_clones WHERE owner_id=a; IF n<>0 THEN RAISE EXCEPTION 'FAIL: clones survive deletion'; END IF;
 SELECT count(*) INTO n FROM public.audit_events WHERE actor_id=a; IF n<>0 THEN RAISE EXCEPTION 'FAIL: audit survives deletion'; END IF;
 SELECT count(*) INTO n FROM public.intelligence_runs WHERE id=brun; IF n<>1 THEN RAISE EXCEPTION 'FAIL: partner run deleted'; END IF;
 RAISE EXCEPTION 'INTELLIGENCE TESTS PASSED';
END $t$;