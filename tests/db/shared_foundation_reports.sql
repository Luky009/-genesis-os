-- SEPARATE TEST DATABASE ONLY. Synthetic A/B pair. Always aborts and rolls back fixtures.
DO $t$
DECLARE
 a uuid:=gen_random_uuid();
 b uuid:=gen_random_uuid();
 pair uuid;
 tok uuid;
 private_message uuid;
 shared_message uuid;
 report_id uuid;
 ok boolean;
 n int;
BEGIN
 INSERT INTO auth.users(id,email,aud,role)
 VALUES(a,'sfr-a@genesis.test','authenticated','authenticated'),
       (b,'sfr-b@genesis.test','authenticated','authenticated');
 UPDATE public.profiles SET display_name=CASE WHEN id=a THEN 'Alfa' ELSE 'Beta' END WHERE id IN(a,b);

 SET LOCAL ROLE authenticated;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'email','sfr-a@genesis.test')::text,true);
 INSERT INTO public.consents(user_id,accepted,ai,clone_learning) VALUES(a,true,true,true);
 pair:=public.genesis_create_pair('T');
 tok:=public.genesis_invite('sfr-b@genesis.test');

 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'email','sfr-b@genesis.test')::text,true);
 INSERT INTO public.consents(user_id,accepted,ai,clone_learning) VALUES(b,true,true,true);
 PERFORM public.genesis_join(tok);
 UPDATE public.consents SET historical_archive='granted',shared_analysis='granted' WHERE user_id=b;

 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'email','sfr-a@genesis.test')::text,true);
 UPDATE public.consents SET historical_archive='granted',shared_analysis='granted' WHERE user_id=a;
 IF NOT public.genesis_joint_ready() THEN RAISE EXCEPTION 'FAIL: joint consent gates are not ready'; END IF;

 INSERT INTO public.entries(owner_id,couple_id,kind,title,body,shared)
 VALUES(a,pair,'message','private','PRIVATE-ONLY SENTENCE THAT MUST NOT BE TREATED AS A SHARED SOURCE 1234567890',false)
 RETURNING id INTO private_message;
 INSERT INTO public.entries(owner_id,couple_id,kind,title,body,shared)
 VALUES(b,pair,'message','shared','SHARED SOURCE SENTENCE THAT MUST BE REJECTED WHEN COPIED INTO A PUBLISHED INSIGHT 1234567890',true)
 RETURNING id INTO shared_message;

 -- A private pair-scoped message must not trigger the shared-source copy guard.
 report_id:=public.genesis_publish_foundation_report(
  'Bezpečný společný souhrn.',
  jsonb_build_array(jsonb_build_object(
   'type','fact',
   'statement','PRIVATE-ONLY SENTENCE THAT MUST NOT BE TREATED AS A SHARED SOURCE 1234567890',
   'refs',jsonb_build_array(jsonb_build_object('kind','message','id',shared_message))
  ))
 );
 IF report_id IS NULL THEN RAISE EXCEPTION 'FAIL: report with private-only phrase was not saved'; END IF;

 -- A verbatim shared message must be rejected even when only an insight statement contains it.
 ok:=false;
 BEGIN
  PERFORM public.genesis_publish_foundation_report(
   'Bezpečný společný souhrn.',
   jsonb_build_array(jsonb_build_object(
    'type','fact',
    'statement','SHARED SOURCE SENTENCE THAT MUST BE REJECTED WHEN COPIED INTO A PUBLISHED INSIGHT 1234567890',
    'refs',jsonb_build_array(jsonb_build_object('kind','message','id',shared_message))
   ))
  );
 EXCEPTION WHEN others THEN ok:=true;
 END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: copied shared text in insight statement was accepted'; END IF;

 -- A one-character prefix must not evade the source scanner at a 40-character boundary.
 ok:=false;
 BEGIN
  PERFORM public.genesis_publish_foundation_report(
   'Bezpečný společný souhrn.',
   jsonb_build_array(jsonb_build_object(
    'type','fact',
    'statement','X'||left('SHARED SOURCE SENTENCE THAT MUST BE REJECTED WHEN COPIED INTO A PUBLISHED INSIGHT 1234567890',40),
    'refs',jsonb_build_array(jsonb_build_object('kind','message','id',shared_message))
   ))
  );
 EXCEPTION WHEN others THEN ok:=true;
 END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: a prefixed 40-character source copy evaded the scanner'; END IF;

 SELECT count(*) INTO n FROM public.shared_foundation_reports WHERE id=report_id;
 IF n<>1 THEN RAISE EXCEPTION 'FAIL: expected exactly one saved report'; END IF;

 -- The other consenting member can read the published report.
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'email','sfr-b@genesis.test')::text,true);
 SELECT count(*) INTO n FROM public.shared_foundation_reports WHERE id=report_id;
 IF n<>1 THEN RAISE EXCEPTION 'FAIL: consenting partner cannot read published report'; END IF;

 -- Revoking either member's shared-analysis consent must immediately hide the report from both.
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'email','sfr-a@genesis.test')::text,true);
 UPDATE public.consents SET shared_analysis='revoked' WHERE user_id=a;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'email','sfr-b@genesis.test')::text,true);
 SELECT count(*) INTO n FROM public.shared_foundation_reports WHERE id=report_id;
 IF n<>0 THEN RAISE EXCEPTION 'FAIL: report remained visible after one member revoked consent'; END IF;
 ok:=false;
 BEGIN
  INSERT INTO public.shared_foundation_comments(report_id,author_id,body)
  VALUES(report_id,b,'Komentář po odvolání souhlasu nesmí projít.');
 EXCEPTION WHEN others THEN ok:=true;
 END;
 IF NOT ok THEN RAISE EXCEPTION 'FAIL: comment was accepted after consent revocation'; END IF;
 RESET ROLE;
 RAISE EXCEPTION 'SHARED FOUNDATION REPORT TESTS PASSED';
END $t$;
