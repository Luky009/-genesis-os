-- SEPARATE TEST DATABASE ONLY. Synthetic A,B (pair) and C (outsider). Always aborts at the end.
DO $t$
DECLARE a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); pair uuid; tok uuid; n int; ok boolean; m1 uuid; m2 uuid; priv uuid; src uuid:=gen_random_uuid(); rec uuid; r record;
BEGIN
 INSERT INTO auth.users(id,email,aud,role) VALUES(a,'l-a@genesis.test','authenticated','authenticated'),(b,'l-b@genesis.test','authenticated','authenticated'),(c,'l-c@genesis.test','authenticated','authenticated');
 UPDATE public.profiles SET display_name=CASE WHEN id=a THEN 'Alfa' WHEN id=b THEN 'Beta' ELSE 'Cizí' END WHERE id IN(a,b,c);
 SET LOCAL ROLE authenticated;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'email','l-a@genesis.test')::text,true);
 INSERT INTO public.consents(user_id,accepted,ai) VALUES(a,true,true);
 SELECT clone_learning INTO ok FROM public.consents WHERE user_id=a; IF ok THEN RAISE EXCEPTION 'FAIL: default must be false'; END IF;
 pair:=public.genesis_create_pair('T'); tok:=public.genesis_invite('l-b@genesis.test');
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'email','l-b@genesis.test')::text,true);
 INSERT INTO public.consents(user_id,accepted,ai,clone_learning) VALUES(b,true,true,false); PERFORM public.genesis_join(tok);
 INSERT INTO public.entries(owner_id,couple_id,kind,title,body,shared) VALUES(b,pair,'message','m','B zprava',true) RETURNING id INTO m2;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'email','l-a@genesis.test')::text,true);
 UPDATE public.consents SET clone_learning=true WHERE user_id=a;
 INSERT INTO public.entries(owner_id,couple_id,kind,title,body,shared) VALUES(a,pair,'message','m','A zprava',true) RETURNING id INTO m1;
 INSERT INTO public.entries(owner_id,kind,title,body,shared) VALUES(a,'message','m','SOUKROMY',false) RETURNING id INTO priv;
 -- Partner B has clone_learning off: blocked.
 IF public.genesis_learning_ready() THEN RAISE EXCEPTION 'FAIL: ready without partner consent'; END IF;
 ok:=false; BEGIN PERFORM public.genesis_save_chat_insights(src,jsonb_build_array(jsonb_build_object('type','fact','statement','x','confidence','high','entry_ids',jsonb_build_array(m1)))); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: save without partner consent'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'email','l-b@genesis.test')::text,true);
 UPDATE public.consents SET clone_learning=true WHERE user_id=b;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'email','l-a@genesis.test')::text,true);
 IF NOT public.genesis_learning_ready() THEN RAISE EXCEPTION 'FAIL: not ready with both consents'; END IF;
 -- Private entry id rejected.
 ok:=false; BEGIN PERFORM public.genesis_save_chat_insights(gen_random_uuid(),jsonb_build_array(jsonb_build_object('type','fact','statement','x','confidence','high','entry_ids',jsonb_build_array(priv)))); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: private entry accepted'; END IF;
 PERFORM public.genesis_save_chat_insights(src,jsonb_build_array(
   jsonb_build_object('type','interpretation','statement','int','confidence','high','entry_ids',jsonb_build_array(m2),'conflict_key',''),
   jsonb_build_object('type','emotion','statement','emo','confidence','high','entry_ids',jsonb_build_array(m1)),
   jsonb_build_object('type','preference','statement','pref','confidence','high','entry_ids',jsonb_build_array(m1)),
   jsonb_build_object('type','contradiction','statement','ano','confidence','high','entry_ids',jsonb_build_array(m1),'conflict_key','k'),
   jsonb_build_object('type','contradiction','statement','ne','confidence','high','entry_ids',jsonb_build_array(m2),'conflict_key','k')));
 SELECT count(*) INTO n FROM public.memory_records WHERE source_id=src; IF n<>5 THEN RAISE EXCEPTION 'FAIL: expected 5 insights got %',n; END IF;
 SELECT source_author INTO r FROM public.memory_records WHERE source_id=src AND body='int'; IF r.source_author<>'Beta' THEN RAISE EXCEPTION 'FAIL: provenance author %',r.source_author; END IF;
 SELECT count(*) INTO n FROM public.memory_records WHERE source_id=src AND (certainty<>'unverified' OR (claim_type IN ('interpretation','emotion','contradiction') AND confidence<>'low')); IF n<>0 THEN RAISE EXCEPTION 'FAIL: forced unverified/low'; END IF;
 SELECT count(*) INTO n FROM public.memory_records WHERE source_id=src AND claim_type='preference' AND confidence='high'; IF n<>1 THEN RAISE EXCEPTION 'FAIL: preference confidence'; END IF;
 SELECT count(*) INTO n FROM public.memory_records WHERE source_id=src AND conflict_key='k'; IF n<>2 THEN RAISE EXCEPTION 'FAIL: contradictions side by side'; END IF;
 SELECT count(*) INTO n FROM public.memory_records WHERE source_id=src AND source_entry_ids=ARRAY[m2]; IF n<>2 THEN RAISE EXCEPTION 'FAIL: source refs'; END IF;
 IF public.genesis_save_chat_insights(src,'[{"type":"fact","statement":"z","entry_ids":[]}]')<>src THEN RAISE EXCEPTION 'FAIL: idempotent'; END IF;
 -- Owner correction (versioned) and delete.
 SELECT id INTO rec FROM public.memory_records WHERE source_id=src AND body='pref';
 INSERT INTO public.memory_corrections(record_id,author_id,kind,body) VALUES(rec,a,'correction','oprava 1'),(rec,a,'correction','oprava 2');
 SELECT max(revision) INTO n FROM public.memory_corrections WHERE record_id=rec; IF n<>2 THEN RAISE EXCEPTION 'FAIL: revision'; END IF;
 IF (SELECT body FROM public.memory_records WHERE id=rec)<>'pref' THEN RAISE EXCEPTION 'FAIL: original rewritten'; END IF;
 -- Partner and outsider see nothing.
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'email','l-b@genesis.test')::text,true);
 SELECT count(*) INTO n FROM public.memory_records WHERE source_id=src; IF n<>0 THEN RAISE EXCEPTION 'FAIL: partner sees insights'; END IF;
 SELECT count(*) INTO n FROM public.memory_sources WHERE id=src; IF n<>0 THEN RAISE EXCEPTION 'FAIL: partner sees source'; END IF;
 DELETE FROM public.memory_records WHERE source_id=src; -- partner delete must be no-op
 -- B revokes: A's saved insights remain, new learning stops.
 UPDATE public.consents SET clone_learning=false WHERE user_id=b;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',c,'email','l-c@genesis.test')::text,true);
 SELECT count(*) INTO n FROM public.memory_records WHERE source_id=src; IF n<>0 THEN RAISE EXCEPTION 'FAIL: outsider sees'; END IF;
 IF public.genesis_learning_ready() THEN RAISE EXCEPTION 'FAIL: outsider ready'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'email','l-a@genesis.test')::text,true);
 SELECT count(*) INTO n FROM public.memory_records WHERE source_id=src; IF n<>5 THEN RAISE EXCEPTION 'FAIL: revoke removed owner insights (%)',n; END IF;
 IF public.genesis_learning_ready() THEN RAISE EXCEPTION 'FAIL: ready after partner revoke'; END IF;
 ok:=false; BEGIN PERFORM public.genesis_save_chat_insights(gen_random_uuid(),jsonb_build_array(jsonb_build_object('type','fact','statement','x','entry_ids',jsonb_build_array(m1)))); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: save after revoke'; END IF;
 -- Audit and consent history: metadata only.
 RESET ROLE;
 SELECT count(*) INTO n FROM public.audit_events WHERE evidence::text LIKE '%pref%' OR evidence::text LIKE '%zprava%'; IF n<>0 THEN RAISE EXCEPTION 'FAIL: audit leaks text'; END IF;
 SELECT count(*) INTO n FROM public.consent_history WHERE user_id=b AND after ? 'clone_learning'; IF n<2 THEN RAISE EXCEPTION 'FAIL: consent history'; END IF;
 IF has_function_privilege('anon','public.genesis_save_chat_insights(uuid,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'FAIL: anon execute'; END IF;
 -- Owner delete of one record, then delete-data.
 SET LOCAL ROLE authenticated; PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'email','l-a@genesis.test')::text,true);
 DELETE FROM public.memory_records WHERE id=rec; SELECT count(*) INTO n FROM public.memory_records WHERE source_id=src; IF n<>4 THEN RAISE EXCEPTION 'FAIL: owner delete'; END IF;
 PERFORM public.genesis_delete_data();
 RESET ROLE; SELECT count(*) INTO n FROM public.memory_records WHERE owner_id=a; IF n<>0 THEN RAISE EXCEPTION 'FAIL: delete_data left insights'; END IF;
 RAISE EXCEPTION 'CLONE LEARNING TESTS PASSED';
END $t$;