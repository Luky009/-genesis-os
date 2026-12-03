-- PENDING: not applied to Lovable Cloud. Apply only after explicit owner approval (via the migration tool, byte-identical).
-- Content-free doorbell for shared chat messages. entries is NOT added to supabase_realtime.
CREATE OR REPLACE FUNCTION public.genesis_chat_ring() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE pairs uuid[]:='{}';
BEGIN
 IF TG_OP IN ('INSERT','UPDATE') AND NEW.kind='message' AND NEW.shared AND NEW.couple_id IS NOT NULL THEN pairs:=pairs||NEW.couple_id; END IF;
 IF TG_OP IN ('UPDATE','DELETE') AND OLD.kind='message' AND OLD.shared AND OLD.couple_id IS NOT NULL AND NOT OLD.couple_id=ANY(pairs) THEN pairs:=pairs||OLD.couple_id; END IF;
 IF cardinality(pairs)>0 THEN
  PERFORM realtime.send('{}'::jsonb,'message','pair:'||p::text,true) FROM unnest(pairs) p;
 END IF;
 RETURN NULL;
END $$;
REVOKE EXECUTE ON FUNCTION public.genesis_chat_ring() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS genesis_chat_ring ON public.entries;
CREATE TRIGGER genesis_chat_ring AFTER INSERT OR UPDATE OR DELETE ON public.entries FOR EACH ROW EXECUTE FUNCTION public.genesis_chat_ring();
DROP POLICY IF EXISTS genesis_pair_doorbell_read ON realtime.messages;
CREATE POLICY genesis_pair_doorbell_read ON realtime.messages FOR SELECT TO authenticated USING (
 CASE WHEN (SELECT realtime.topic()) ~ '^pair:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
 THEN public.genesis_member(substring((SELECT realtime.topic()) from 6)::uuid,(SELECT auth.uid())) ELSE false END);