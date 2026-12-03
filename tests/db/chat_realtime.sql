-- SEPARATE TEST DATABASE ONLY. Synthetic A,B (pair) and C (outsider). Always aborts at the end.
DO $t$
DECLARE a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); pair uuid; tok uuid; n int; ok boolean; e uuid;
BEGIN
 INSERT INTO auth.users(id,email,aud,role) VALUES(a,'r-a@genesis.test','authenticated','authenticated'),(b,'r-b@genesis.test','authenticated','authenticated'),(c,'r-c@genesis.test','authenticated','authenticated');
 UPDATE public.profiles SET display_name='X' WHERE id IN(a,b,c);
 SET LOCAL ROLE authenticated;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'email','r-a@genesis.test')::text,true);
 INSERT INTO public.consents(user_id,accepted) VALUES(a,true);
 pair:=public.genesis_create_pair('T'); tok:=public.genesis_invite('r-b@genesis.test');
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'email','r-b@genesis.test')::text,true);
 INSERT INTO public.consents(user_id,accepted) VALUES(b,true); PERFORM public.genesis_join(tok);
 PERFORM set_config('request.jwt.claims',json_build_object('sub',c,'email','r-c@genesis.test')::text,true);
 INSERT INTO public.consents(user_id,accepted) VALUES(c,true);
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'email','r-a@genesis.test')::text,true);
 INSERT INTO public.entries(owner_id,couple_id,kind,title,body,shared,payload) VALUES(a,pair,'message','m','TAJNY-TEXT',true,'{"mode":"shared"}') RETURNING id INTO e;
 INSERT INTO public.entries(owner_id,kind,title,body,shared,payload) VALUES(a,'message','m','SOUKROMY',false,'{"mode":"clone"}');
 INSERT INTO public.entries(owner_id,couple_id,kind,title,body,shared) VALUES(a,pair,'memory','x','y',true);
 RESET ROLE;
 SELECT count(*) INTO n FROM realtime.messages; IF n<>1 THEN RAISE EXCEPTION 'FAIL: expected 1 ring, got %',n; END IF;
 SELECT count(*) INTO n FROM realtime.messages WHERE topic='pair:'||pair AND payload='{}'::jsonb AND private AND event='message'; IF n<>1 THEN RAISE EXCEPTION 'FAIL: ring topic/payload'; END IF;
 SELECT count(*) INTO n FROM realtime.messages WHERE payload::text LIKE '%TAJNY%' OR payload::text LIKE '%'||a::text||'%' OR payload::text LIKE '%'||e::text||'%'; IF n<>0 THEN RAISE EXCEPTION 'FAIL: payload leaks'; END IF;
 SET LOCAL ROLE authenticated;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'email','r-a@genesis.test')::text,true);
 DELETE FROM public.entries WHERE id=e;
 RESET ROLE; SELECT count(*) INTO n FROM realtime.messages WHERE payload='{}'::jsonb; IF n<>2 THEN RAISE EXCEPTION 'FAIL: delete ring %',n; END IF;
 SET LOCAL ROLE authenticated; PERFORM set_config('realtime.topic','pair:'||pair,true);
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b)::text,true);
 SELECT count(*) INTO n FROM realtime.messages; IF n<>2 THEN RAISE EXCEPTION 'FAIL: member B cannot read ring (%)',n; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',c)::text,true);
 SELECT count(*) INTO n FROM realtime.messages; IF n<>0 THEN RAISE EXCEPTION 'FAIL: outsider reads ring'; END IF;
 PERFORM set_config('realtime.topic','pair:not-a-uuid',true);
 SELECT count(*) INTO n FROM realtime.messages; IF n<>0 THEN RAISE EXCEPTION 'FAIL: malformed topic'; END IF;
 ok:=false; BEGIN PERFORM public.genesis_chat_ring(); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok OR has_function_privilege('authenticated','public.genesis_chat_ring()','EXECUTE') THEN RAISE EXCEPTION 'FAIL: direct execute allowed'; END IF;
 RAISE EXCEPTION 'CHAT REALTIME TESTS PASSED';
END $t$;