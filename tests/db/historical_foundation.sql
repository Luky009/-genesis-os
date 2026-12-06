-- SEPARATE TEST DATABASE ONLY. Synthetic A (archive supplier), B (partner), C (outsider). Always aborts.
DO $t$
DECLARE a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); pair uuid; tok uuid; n int; ok boolean; arch uuid:=gen_random_uuid(); p1 uuid; p2 uuid; s1 uuid; m1 uuid; mb uuid; priv uuid; shared_long uuid; report_id uuid; src uuid:=gen_random_uuid(); j jsonb;
BEGIN
 INSERT INTO auth.users(id,email,aud,role) VALUES(a,'h-a@genesis.test','authenticated','authenticated'),(b,'h-b@genesis.test','authenticated','authenticated'),(c,'h-c@genesis.test','authenticated','authenticated');
 UPDATE public.profiles SET display_name=CASE WHEN id=a THEN 'Alfa' WHEN id=b THEN 'Beta' ELSE 'Cizí' END WHERE id IN(a,b,c);
 SET LOCAL ROLE authenticated;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'email','h-a@genesis.test')::text,true);
 INSERT INTO public.consents(user_id,accepted,ai,clone_learning) VALUES(a,true,true,true);
 IF (SELECT historical_archive FROM public.consents WHERE user_id=a)<>'pending' THEN RAISE EXCEPTION 'FAIL: default pending'; END IF;
 pair:=public.genesis_create_pair('T'); tok:=public.genesis_invite('h-b@genesis.test');
 INSERT INTO public.memory_sources(id,owner_id,title,source_kind,context_role) VALUES(arch,a,'Archiv','ocr_transcript','relationship_working');
 INSERT INTO public.memory_records(source_id,owner_id,body,page_from,page_to,claim_type,certainty,evidence_kind) SELECT arch,a,'OCR strana '||g,g,g,'direct_quote','ocr_unverified','ocr' FROM generate_series(1,51) g;
 INSERT INTO public.memory_records(source_id,owner_id,body,page_from,page_to,claim_type,evidence_kind) VALUES(arch,a,'souhrn',3,3,'paraphrase','summary') RETURNING id INTO s1;
 SELECT count(DISTINCT page_from) INTO n FROM public.memory_records WHERE source_id=arch AND evidence_kind='ocr'; IF n<>51 THEN RAISE EXCEPTION 'FAIL: 51 pages'; END IF;
 SELECT id INTO p1 FROM public.memory_records WHERE source_id=arch AND page_from=3 AND evidence_kind='ocr';
 SELECT id INTO p2 FROM public.memory_records WHERE source_id=arch AND page_from=51;
 -- Archive gate pending: blocked.
 IF public.genesis_archive_ready() THEN RAISE EXCEPTION 'FAIL: archive ready without grant'; END IF;
 ok:=false; BEGIN PERFORM public.genesis_save_foundation_insights(gen_random_uuid(),jsonb_build_array(jsonb_build_object('type','fact','statement','x','refs',jsonb_build_array(jsonb_build_object('kind','ocr_page','id',p1))))); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: archive save without grant'; END IF;
 ok:=false; BEGIN UPDATE public.consents SET historical_archive='revoked' WHERE user_id=a; EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: revoke from pending allowed'; END IF;
 UPDATE public.consents SET historical_archive='granted' WHERE user_id=a;
 IF NOT public.genesis_archive_ready() THEN RAISE EXCEPTION 'FAIL: archive not ready'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'email','h-b@genesis.test')::text,true);
 INSERT INTO public.consents(user_id,accepted,ai,clone_learning) VALUES(b,true,true,true); PERFORM public.genesis_join(tok);
 -- B cannot change A's gate, nor read A's archive.
 UPDATE public.consents SET historical_archive='granted' WHERE user_id=a; GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'FAIL: B edits A gate'; END IF;
 SELECT count(*) INTO n FROM public.memory_records WHERE source_id=arch; IF n<>0 THEN RAISE EXCEPTION 'FAIL: B reads archive'; END IF;
 IF public.genesis_archive_ready() THEN RAISE EXCEPTION 'FAIL: B archive ready'; END IF;
 ok:=false; BEGIN PERFORM public.genesis_save_foundation_insights(gen_random_uuid(),jsonb_build_array(jsonb_build_object('type','fact','statement','x','refs',jsonb_build_array(jsonb_build_object('kind','ocr_page','id',p1))))); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: B saved using A archive'; END IF;
 UPDATE public.consents SET historical_archive='declined' WHERE user_id=b;
 j:=public.genesis_foundation_gates(); IF jsonb_array_length(j)<>2 OR j::text LIKE '%OCR%' THEN RAISE EXCEPTION 'FAIL: gates view'; END IF;
 IF public.genesis_joint_ready() THEN RAISE EXCEPTION 'FAIL: joint ready with decline'; END IF;
 FOR n IN 1..60 LOOP INSERT INTO public.entries(owner_id,couple_id,kind,title,body,shared,created_at) VALUES(b,pair,'message','m','B '||n,true,now()-interval '1 hour'+n*interval '1 second') RETURNING id INTO mb; END LOOP;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'email','h-a@genesis.test')::text,true);
 INSERT INTO public.entries(owner_id,couple_id,kind,title,body,shared) VALUES(a,pair,'message','m','A',true) RETURNING id INTO m1;
 SELECT count(*) INTO n FROM public.entries WHERE kind='message' AND shared AND couple_id=pair; IF n<>61 THEN RAISE EXCEPTION 'FAIL: >50 messages visible (%)',n; END IF;
 PERFORM public.genesis_save_foundation_insights(src,jsonb_build_array(
  jsonb_build_object('type','fact','statement','f','confidence','high','refs',jsonb_build_array(jsonb_build_object('kind','ocr_page','id',p1),jsonb_build_object('kind','summary_record','id',s1))),
  jsonb_build_object('type','emotion','statement','e','confidence','high','safety',true,'refs',jsonb_build_array(jsonb_build_object('kind','ocr_page','id',p2))),
  jsonb_build_object('type','contradiction','statement','ano','conflict_key','k','refs',jsonb_build_array(jsonb_build_object('kind','message','id',m1))),
  jsonb_build_object('type','contradiction','statement','ne','conflict_key','k','refs',jsonb_build_array(jsonb_build_object('kind','message','id',mb)))));
 SELECT count(*) INTO n FROM public.memory_records WHERE source_id=src; IF n<>4 THEN RAISE EXCEPTION 'FAIL: 4 insights'; END IF;
 IF (SELECT basis FROM public.memory_sources WHERE id=src)<>'mixed' THEN RAISE EXCEPTION 'FAIL: basis'; END IF;
 SELECT count(*) INTO n FROM public.memory_records WHERE source_id=src AND body='f' AND confidence='low' AND page_from=3 AND source_refs->0->>'visual_status'='not_verified' AND source_refs->0->>'basis'='owner_supplied_historical_archive' AND (source_refs->0->>'primary')::boolean AND NOT (source_refs->1->>'primary')::boolean; IF n<>1 THEN RAISE EXCEPTION 'FAIL: archive provenance'; END IF;
 IF (SELECT sensitivity FROM public.memory_records WHERE source_id=src AND body='e')<>'safety' THEN RAISE EXCEPTION 'FAIL: safety signal'; END IF;
 IF (SELECT source_author FROM public.memory_records WHERE source_id=src AND body='ne')<>'Beta' THEN RAISE EXCEPTION 'FAIL: chat author'; END IF;
 SELECT count(*) INTO n FROM public.memory_records WHERE source_id=src AND conflict_key='k'; IF n<>2 THEN RAISE EXCEPTION 'FAIL: contradictions'; END IF;
 -- Published statements must be checked too, while private pair-scoped messages are not shared sources.
 INSERT INTO public.entries(owner_id,couple_id,kind,title,body,shared) VALUES
  (a,pair,'message','private','PRIVATE-ONLY SENTENCE THAT MUST NOT BE TREATED AS A SHARED SOURCE 1234567890',false)
  RETURNING id INTO priv;
 UPDATE public.consents SET historical_archive='granted',shared_analysis='granted' WHERE user_id=b;
 UPDATE public.consents SET shared_analysis='granted' WHERE user_id=a;
 IF NOT public.genesis_joint_ready() THEN RAISE EXCEPTION 'FAIL: joint gates not ready for report test'; END IF;
 INSERT INTO public.entries(owner_id,couple_id,kind,title,body,shared) VALUES(a,pair,'message','shared-long','SHARED SOURCE SENTENCE THAT MUST BE REJECTED WHEN COPIED INTO A PUBLISHED INSIGHT 1234567890',true) RETURNING id INTO shared_long;
 report_id:=public.genesis_publish_foundation_report('Bezpečný společný souhrn.',jsonb_build_array(
  jsonb_build_object('type','fact','statement','PRIVATE-ONLY SENTENCE THAT MUST NOT BE TREATED AS A SHARED SOURCE 1234567890','refs',jsonb_build_array(jsonb_build_object('kind','message','id',m1)))));
 IF report_id IS NULL THEN RAISE EXCEPTION 'FAIL: private message incorrectly blocked report'; END IF;
 ok:=false; BEGIN
  PERFORM public.genesis_publish_foundation_report('Bezpečný společný souhrn.',jsonb_build_array(
   jsonb_build_object('type','fact','statement','SHARED SOURCE SENTENCE THAT MUST BE REJECTED WHEN COPIED INTO A PUBLISHED INSIGHT 1234567890','refs',jsonb_build_array(jsonb_build_object('kind','message','id',shared_long)))));
 EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: shared source text in published statement accepted'; END IF;
 -- No refs / private entry rejected.
 ok:=false; BEGIN PERFORM public.genesis_save_foundation_insights(gen_random_uuid(),'[{"type":"fact","statement":"x","refs":[]}]'); EXCEPTION WHEN others THEN ok:=true; END; IF NOT ok THEN RAISE EXCEPTION 'FAIL: no refs'; END IF;
 -- Revoke mid-run: B turns clone_learning off; chat stops, archive still allowed for A, saved stays.
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'email','h-b@genesis.test')::text,true);
 UPDATE public.consents SET clone_learning=false WHERE user_id=b;
 SELECT count(*) INTO n FROM public.memory_records WHERE source_id=src; IF n<>0 THEN RAISE EXCEPTION 'FAIL: B sees A insights'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'email','h-a@genesis.test')::text,true);
 ok:=false; BEGIN PERFORM public.genesis_save_foundation_insights(gen_random_uuid(),jsonb_build_array(jsonb_build_object('type','fact','statement','x','refs',jsonb_build_array(jsonb_build_object('kind','message','id',m1))))); EXCEPTION WHEN others THEN ok:=true; END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: chat save after partner revoke'; END IF;
 UPDATE public.consents SET historical_archive='revoked' WHERE user_id=a;
 IF public.genesis_archive_ready() THEN RAISE EXCEPTION 'FAIL: archive ready after revoke'; END IF;
 SELECT count(*) INTO n FROM public.memory_records WHERE source_id=src; IF n<>4 THEN RAISE EXCEPTION 'FAIL: revoke removed saved'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',c,'email','h-c@genesis.test')::text,true);
 SELECT count(*) INTO n FROM public.memory_records WHERE source_id IN(src,arch); IF n<>0 THEN RAISE EXCEPTION 'FAIL: outsider'; END IF;
 IF jsonb_array_length(public.genesis_foundation_gates())<>0 THEN RAISE EXCEPTION 'FAIL: outsider gates'; END IF;
 RESET ROLE;
 SELECT count(*) INTO n FROM public.consent_history WHERE user_id=a AND after->>'historical_archive'='revoked'; IF n<>1 THEN RAISE EXCEPTION 'FAIL: gate history'; END IF;
 SELECT count(*) INTO n FROM public.audit_events WHERE evidence::text LIKE '%OCR strana%' OR evidence::text LIKE '%"ano"%'; IF n<>0 THEN RAISE EXCEPTION 'FAIL: audit leak'; END IF;
 IF has_function_privilege('anon','public.genesis_save_foundation_insights(uuid,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'FAIL: anon'; END IF;
 SET LOCAL ROLE authenticated; PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'email','h-a@genesis.test')::text,true);
 PERFORM public.genesis_delete_data(); RESET ROLE;
 SELECT count(*) INTO n FROM public.memory_records WHERE owner_id=a; IF n<>0 THEN RAISE EXCEPTION 'FAIL: delete_data'; END IF;
 RAISE EXCEPTION 'HISTORICAL FOUNDATION TESTS PASSED';
END $t$;