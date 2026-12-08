-- Etapa 4D-H shared output layer. PENDING: apply only after separate approval, after 0010 and 0011. Additive.

-- Exact package identity pins. The PDF hash is computed from the owner-supplied 51-page original;
-- the OCR hash is computed from the derived Czech OCR TXT. The OCR remains an unverified transcription,
-- not a substitute for visual review. These hashes identify exact bytes; they do not certify OCR correctness.
CREATE TABLE public.archive_identity_pins(kind text NOT NULL CHECK (kind IN ('pdf','ocr')), sha256 text NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'), note text, PRIMARY KEY(kind, sha256));
GRANT ALL ON public.archive_identity_pins TO service_role;
ALTER TABLE public.archive_identity_pins ENABLE ROW LEVEL SECURITY;
-- Previously supplied OCR pin retained for backwards compatibility.
INSERT INTO public.archive_identity_pins(kind,sha256,note) VALUES('ocr','2b9153e40026b1247e17e1834b986ed5fbe252419d8f8392b774d9fb909a3dd8','OCR_prepis_51_stran.txt, prior owner-supplied artifact');
-- New source package supplied in this conversation. The original PDF is 51 pages; OCR TXT was generated locally with Tesseract ces and is explicitly unverified.
INSERT INTO public.archive_identity_pins(kind,sha256,note) VALUES
('pdf','4ceee389befdba2200f5a959a98d97510d1d7a85b2216299565ac0d888e9ccbb','Poslední chat.pdf, 51 pages, 39281867 bytes, SHA-256 computed from supplied original'),
('ocr','de33e57ad5e089917ab48f92640707b3f0aa200befff4e82f188ca49302c4b6c','Posledni_chat_OCR.txt, 51 pages, Tesseract ces OCR, unverified transcription');

-- Server allowlist: only the caller's imported 51-page original archive (chat_pdf, attached, pdf+ocr artifacts with hashes).
CREATE OR REPLACE FUNCTION public.genesis_archive_sources() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $f$
 SELECT coalesce(array_agg(s.id),'{}') FROM public.memory_sources s
 WHERE s.owner_id=auth.uid() AND s.source_kind='chat_pdf' AND s.artifact_status='attached' AND s.page_count=51
  AND EXISTS(SELECT 1 FROM public.memory_artifacts a WHERE a.source_id=s.id AND a.kind='pdf' AND a.page_count=51 AND a.sha256 IN (SELECT p.sha256 FROM public.archive_identity_pins p WHERE p.kind='pdf'))
  AND EXISTS(SELECT 1 FROM public.memory_artifacts a WHERE a.source_id=s.id AND a.kind='ocr' AND a.sha256 IN (SELECT p.sha256 FROM public.archive_identity_pins p WHERE p.kind='ocr'))
$f$;

-- Builds content-free provenance for refs; archive refs must come from the allowlist. Never returns source text.
CREATE OR REPLACE FUNCTION public.genesis_foundation_refs(refs jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE who uuid:=auth.uid(); pair uuid; ref jsonb; rr public.memory_records; ee public.entries; built jsonb:='[]'; allow uuid[]:=public.genesis_archive_sources();
BEGIN
 SELECT couple_id INTO pair FROM public.members WHERE user_id=who;
 IF jsonb_typeof(refs)<>'array' OR jsonb_array_length(refs) NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'Poznatek musí mít zdroje.'; END IF;
 FOR ref IN SELECT value FROM jsonb_array_elements(refs) LOOP
  IF ref->>'kind' IN ('ocr_page','summary_record') THEN
   SELECT * INTO rr FROM public.memory_records WHERE id=(ref->>'id')::uuid AND owner_id=who AND source_id=ANY(allow) AND evidence_kind=CASE WHEN ref->>'kind'='ocr_page' THEN 'ocr' ELSE 'summary' END;
   IF rr.id IS NULL THEN RAISE EXCEPTION 'Zdroj není v ověřeném archivu.'; END IF;
   built:=built||jsonb_build_object('kind',ref->>'kind','record_id',rr.id,'source_id',rr.source_id,'artifact_id',(SELECT id FROM public.memory_artifacts WHERE source_id=rr.source_id AND kind='pdf'),'page',rr.page_from,'certainty',rr.certainty,'visual_status','not_verified','supplied_by',who,'basis','owner_supplied_historical_archive','primary',ref->>'kind'='ocr_page');
  ELSIF ref->>'kind'='message' THEN
   SELECT * INTO ee FROM public.entries WHERE id=(ref->>'id')::uuid AND kind='message' AND shared AND couple_id=pair;
   IF ee.id IS NULL THEN RAISE EXCEPTION 'Zdrojová zpráva není sdílená zpráva vašeho prostoru.'; END IF;
   built:=built||jsonb_build_object('kind','message','entry_id',ee.id,'author_id',ee.owner_id,'author',(SELECT display_name FROM public.members WHERE user_id=ee.owner_id),'at',ee.created_at,'basis','shared_genesis_chat','primary',true);
  ELSE RAISE EXCEPTION 'Neznámý typ zdroje.'; END IF;
 END LOOP;
 RETURN built;
END $f$;

-- Private save now also enforces the allowlist (replaces 0011 version).
CREATE OR REPLACE FUNCTION public.genesis_save_foundation_insights(source_uuid uuid, insights jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE who uuid:=auth.uid(); i jsonb; t text; built jsonb; has_archive boolean; has_chat boolean; weak boolean;
BEGIN
 IF who IS NULL THEN RAISE EXCEPTION 'Přihlaste se.'; END IF;
 IF EXISTS(SELECT 1 FROM public.memory_sources WHERE id=source_uuid) THEN
  IF EXISTS(SELECT 1 FROM public.memory_sources WHERE id=source_uuid AND owner_id=who) THEN RETURN source_uuid; END IF; RAISE EXCEPTION 'Neplatný zdroj.'; END IF;
 IF jsonb_typeof(insights)<>'array' OR jsonb_array_length(insights) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Neplatné poznatky.'; END IF;
 SELECT coalesce(bool_or(r->>'kind' IN ('ocr_page','summary_record')),false),coalesce(bool_or(r->>'kind'='message'),false) INTO has_archive,has_chat FROM jsonb_array_elements(insights) x, jsonb_array_elements(x->'refs') r;
 IF has_archive AND NOT public.genesis_archive_ready() THEN RAISE EXCEPTION 'Zpracování historického archivu vyžaduje váš souhlas s archivem, AI a učením klonu.'; END IF;
 IF has_chat AND NOT public.genesis_learning_ready() THEN RAISE EXCEPTION 'Společný chat vyžaduje souhlas s AI i učením klonu u obou členů.'; END IF;
 INSERT INTO public.memory_sources(id,owner_id,title,source_kind,origin_note,artifact_status,perspective,context_role,supplied_by,basis)
 VALUES(source_uuid,who,'Historical Foundation – soukromé poznatky','historical_foundation','AI návrhy z uživatelem spuštěné analýzy. Archiv je jednostranně dodaný vlastníkem, není společně ověřený ani profilem druhého člena. Originál nebyl vizuálně ověřen; OCR je pomocný přepis.','not_applicable','one_sided','relationship_working',who,
  CASE WHEN has_archive AND has_chat THEN 'mixed' WHEN has_chat THEN 'shared_genesis_chat' ELSE 'owner_supplied_historical_archive' END);
 FOR i IN SELECT value FROM jsonb_array_elements(insights) LOOP
  t:=i->>'type';
  IF t NOT IN ('fact','preference','interpretation','emotion','contradiction','hypothesis') OR length(coalesce(i->>'statement','')) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Neplatný poznatek.'; END IF;
  IF public.genesis_contains_raw_source(i->>'statement') THEN RAISE EXCEPTION 'Poznatek nesmí obsahovat doslovný text zdrojů.'; END IF;
  built:=public.genesis_foundation_refs(i->'refs');
  weak:=t IN ('interpretation','emotion','contradiction','hypothesis') OR EXISTS(SELECT 1 FROM jsonb_array_elements(built) r WHERE r->>'kind' IN ('ocr_page','summary_record'));
  INSERT INTO public.memory_records(source_id,owner_id,body,occurred_on,page_from,page_to,claim_type,certainty,sensitivity,review_status,evidence_kind,source_author,conflict_key,source_entry_ids,source_refs,confidence)
  VALUES(source_uuid,who,left(i->>'statement',2000),(SELECT max((r->>'at')::timestamptz)::date FROM jsonb_array_elements(built) r WHERE r ? 'at'),
   (SELECT min((r->>'page')::int) FROM jsonb_array_elements(built) r WHERE r ? 'page'),(SELECT max((r->>'page')::int) FROM jsonb_array_elements(built) r WHERE r ? 'page'),
   t,'unverified',CASE WHEN coalesce((i->>'safety')::boolean,false) THEN 'safety' ELSE 'sensitive' END,'draft','interpretation',
   left(coalesce((SELECT string_agg(DISTINCT r->>'author',', ') FROM jsonb_array_elements(built) r WHERE r ? 'author'),''),100),left(coalesce(i->>'conflict_key',''),100),
   ARRAY(SELECT (r->>'entry_id')::uuid FROM jsonb_array_elements(built) r WHERE r ? 'entry_id'),built,
   CASE WHEN weak THEN 'low' WHEN i->>'confidence' IN ('low','medium','high') THEN i->>'confidence' ELSE 'low' END);
 END LOOP;
 RETURN source_uuid;
END $f$;

CREATE TABLE public.shared_foundation_reports(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 couple_id uuid NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
 created_by uuid,
 summary text NOT NULL CHECK (length(summary) BETWEEN 1 AND 4000),
 insights jsonb NOT NULL CHECK (jsonb_typeof(insights)='array'),
 disclaimer text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX shared_foundation_reports_couple_idx ON public.shared_foundation_reports(couple_id, created_at DESC);
CREATE TABLE public.shared_foundation_comments(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 report_id uuid NOT NULL REFERENCES public.shared_foundation_reports(id) ON DELETE CASCADE,
 author_id uuid NOT NULL,
 body text NOT NULL CHECK (length(body) BETWEEN 1 AND 4000),
 created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX shared_foundation_comments_report_idx ON public.shared_foundation_comments(report_id, created_at);
CREATE INDEX shared_foundation_comments_author_idx ON public.shared_foundation_comments(author_id);
GRANT SELECT, DELETE ON public.shared_foundation_reports TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.shared_foundation_comments TO authenticated;
GRANT ALL ON public.shared_foundation_reports, public.shared_foundation_comments TO service_role;
ALTER TABLE public.shared_foundation_reports ENABLE ROW LEVEL SECURITY; ALTER TABLE public.shared_foundation_reports FORCE ROW LEVEL SECURITY;
ALTER TABLE public.shared_foundation_comments ENABLE ROW LEVEL SECURITY; ALTER TABLE public.shared_foundation_comments FORCE ROW LEVEL SECURITY;
-- Visible to both members only while BOTH have all gates; any revoke pauses (hides) the report for both without deleting it.
CREATE POLICY sfr_read ON public.shared_foundation_reports FOR SELECT TO authenticated USING (couple_id IN (SELECT couple_id FROM public.members WHERE user_id=(select auth.uid())) AND (select public.genesis_joint_ready()));
CREATE POLICY sfr_delete ON public.shared_foundation_reports FOR DELETE TO authenticated USING (created_by=(select auth.uid()));
CREATE POLICY sfc_read ON public.shared_foundation_comments FOR SELECT TO authenticated USING (report_id IN (SELECT id FROM public.shared_foundation_reports));
CREATE POLICY sfc_insert ON public.shared_foundation_comments FOR INSERT TO authenticated WITH CHECK (author_id=(select auth.uid()) AND (select public.genesis_joint_ready()) AND report_id IN (SELECT id FROM public.shared_foundation_reports));
CREATE POLICY sfc_delete ON public.shared_foundation_comments FOR DELETE TO authenticated USING (author_id=(select auth.uid()));

-- Server-side raw-text guard: published text may not copy any 40+ character run of the caller's archive records
-- (OCR/summary/README) or any shared chat message. Normalised (lowercase, collapsed whitespace). Blocks rather than trusts the client.
CREATE OR REPLACE FUNCTION public.genesis_contains_raw_source(txt text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE who uuid:=auth.uid(); pair uuid; n text; w int:=40; k int;
BEGIN
 n:=lower(regexp_replace(coalesce(txt,''),'\s+',' ','g'));
 IF length(n)<w THEN RETURN false; END IF;
 SELECT couple_id INTO pair FROM public.members WHERE user_id=who;
 -- Scan every possible 40-character window; a stride can miss copied text after an arbitrary prefix.
 FOR k IN SELECT generate_series(1, length(n)-w+1) LOOP
  IF EXISTS(SELECT 1 FROM public.memory_records r WHERE r.owner_id=who AND r.evidence_kind IN ('original_text','ocr','summary')
       AND strpos(lower(regexp_replace(coalesce(r.body,''),'\s+',' ','g')), substr(n,k,w))>0)
  OR EXISTS(SELECT 1 FROM public.entries e WHERE e.couple_id=pair AND e.kind='message' AND e.shared IS TRUE
       AND strpos(lower(regexp_replace(coalesce(e.body,''),'\s+',' ','g')), substr(n,k,w))>0) THEN RETURN true; END IF;
 END LOOP;
 RETURN false;
END $f$;
REVOKE EXECUTE ON FUNCTION public.genesis_contains_raw_source(text) FROM public, anon, authenticated;

-- Explicit publish of confirmed insights to the pair. Only statements + content-free provenance are copied; never OCR/PDF text.
CREATE OR REPLACE FUNCTION public.genesis_publish_foundation_report(summary text, insights jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE who uuid:=auth.uid(); pair uuid; i jsonb; t text; out jsonb:='[]'; built jsonb; rid uuid;
BEGIN
 IF who IS NULL OR NOT public.genesis_joint_ready() THEN RAISE EXCEPTION 'Společný report vyžaduje všechny souhlasy obou členů.'; END IF;
 IF length(coalesce(summary,'')) NOT BETWEEN 1 AND 4000 OR jsonb_typeof(insights)<>'array' OR jsonb_array_length(insights) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Neplatný report.'; END IF;
 IF public.genesis_contains_raw_source(summary) THEN RAISE EXCEPTION 'Report nesmí obsahovat doslovný text zdrojů.'; END IF;
 SELECT couple_id INTO pair FROM public.members WHERE user_id=who;
 FOR i IN SELECT value FROM jsonb_array_elements(insights) LOOP
  t:=i->>'type';
  IF t NOT IN ('fact','preference','interpretation','emotion','contradiction','hypothesis') OR length(coalesce(i->>'statement','')) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Neplatný poznatek.'; END IF;
  -- Apply the raw-source guard to every published statement, not only the report summary.
  IF public.genesis_contains_raw_source(i->>'statement') THEN RAISE EXCEPTION 'Poznatek nesmí obsahovat doslovný text zdrojů.'; END IF;
  built:=(SELECT jsonb_agg(r - 'record_id' - 'source_id') FROM jsonb_array_elements(public.genesis_foundation_refs(i->'refs')) r);
  out:=out||jsonb_build_object('type',t,'statement',left(i->>'statement',2000),'conflict_key',left(coalesce(i->>'conflict_key',''),100),'safety',coalesce((i->>'safety')::boolean,false),'certainty','unverified',
   'confidence',CASE WHEN t IN ('interpretation','emotion','contradiction','hypothesis') OR EXISTS(SELECT 1 FROM jsonb_array_elements(built) r WHERE r->>'kind'<>'message') THEN 'low' WHEN i->>'confidence' IN ('medium','high') THEN i->>'confidence' ELSE 'low' END,'refs',built);
 END LOOP;
 INSERT INTO public.shared_foundation_reports(couple_id,created_by,summary,insights,disclaimer) VALUES(pair,who,left(summary,4000),out,
  'AI návrh, ne fakt. Historický archiv dodal jednostranně jeden člen; není společně ověřený ani osobním profilem druhého. Originál nebyl vizuálně ověřen, OCR může chybovat. Žádné diagnózy ani určování viny.') RETURNING id INTO rid;
 RETURN rid;
END $f$;

REVOKE EXECUTE ON FUNCTION public.genesis_archive_sources(), public.genesis_foundation_refs(jsonb), public.genesis_publish_foundation_report(text,jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.genesis_archive_sources(), public.genesis_publish_foundation_report(text,jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.genesis_foundation_refs(jsonb) TO service_role;

-- Account deletion (genesis_delete_data removes the caller's members row): remove the leaver's comments and reports they published.
CREATE OR REPLACE FUNCTION public.genesis_foundation_member_left() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
BEGIN
 DELETE FROM public.shared_foundation_comments WHERE author_id=OLD.user_id;
 DELETE FROM public.shared_foundation_reports WHERE created_by=OLD.user_id AND couple_id=OLD.couple_id;
 RETURN OLD;
END $f$;
REVOKE EXECUTE ON FUNCTION public.genesis_foundation_member_left() FROM public, anon, authenticated;
CREATE TRIGGER members_foundation_cleanup AFTER DELETE ON public.members FOR EACH ROW EXECUTE FUNCTION public.genesis_foundation_member_left();