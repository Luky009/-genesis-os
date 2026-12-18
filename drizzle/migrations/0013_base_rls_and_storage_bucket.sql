-- 0013: RLS for the 8 base tables + private Storage bucket 'genesis-archives'.
--
-- Background: the base tables (profiles, consents, couples, members, entries,
-- answers, audit_events, invitations) predate drizzle/migrations; in the old
-- production database their RLS policies were set outside migrations and never
-- landed in this repo. A database built only from migrations 0000-0012 (see
-- genesis-os-new-db.sql) therefore has NO row-level security on them: any
-- authenticated user could read/write every row through PostgREST. Migration
-- 0004 also only adds policies on storage.objects for bucket
-- 'genesis-archives' without ever creating the bucket.
--
-- This migration is idempotent (DROP POLICY IF EXISTS before every CREATE,
-- bucket insert ON CONFLICT DO NOTHING, grants/revokes are repeatable), so it
-- can be re-run safely, e.g. pasted once into the Supabase SQL editor.
-- It deliberately does NOT wrap itself in BEGIN/COMMIT (same style as
-- 0000-0012); if a statement fails midway, fix the cause and re-run the file.
--
-- Access model, matched to what the app actually does as role `authenticated`
-- (src/lib/genesis/data.ts, src/components/genesis/provider.tsx + views.tsx,
-- src/lib/genesis/consent-update.ts, server functions) and to the semantics
-- asserted by tests/db/foundation.sql + tests/db/schema_checks.sql:
--   profiles    own row only (SELECT/INSERT/UPDATE for upsert). The partner's
--               display name comes from `members`; the profile bio is private
--               by product design ("O mne - soukrome"), so no partner read.
--   consents    own row only (SELECT/INSERT/UPDATE for upsert + consent
--               toggles). Deletion happens only via genesis_delete_data().
--   couples     SELECT for members only. Created/changed only by SECURITY
--               DEFINER RPCs (genesis_create_pair, genesis_delete_data).
--   members     SELECT for members of the same couple (both rows). Changed
--               only by genesis_create_pair / genesis_join / delete RPCs.
--   entries     owner always; partner reads only rows that are shared into
--               their couple (or kind='duel', which genesis_duel creates
--               with shared=false but couple_id set and both members must
--               see), and only while the owner still consents - revoking
--               consent immediately hides shared rows from the partner
--               (foundation.sql). Writes are owner-only, require the owner's
--               consent (foundation.sql: write without/after consent fails),
--               and may reference only a couple the owner belongs to.
--               DELETE is owner-only and not consent-gated (erasure).
--   answers     own rows only (SELECT/INSERT/UPDATE for questionnaire upsert).
--   audit_events SELECT own (actor) only. NO direct INSERT policy/grant on
--               purpose: rows are written by the SECURITY DEFINER audit
--               trigger and genesis_log_security_event(); foundation.sql and
--               schema_checks.sql assert direct inserts are rejected.
--   invitations SELECT/DELETE for created_by only (app lists and cancels its
--               own pending invitation). Created/accepted only via the
--               genesis_invite / genesis_join RPCs, so the invitee never
--               needs table access to redeem a token.
--
-- FORCE ROW LEVEL SECURITY is enabled as well, so even the table owner is
-- subject to policies unless it has BYPASSRLS (Supabase `postgres` and
-- `service_role` do; the SECURITY DEFINER helpers/RPCs owned by postgres
-- therefore keep working). Helper functions genesis_consented/genesis_member
-- are SECURITY DEFINER, which also avoids RLS recursion on `members`.

-- ---------------------------------------------------------------------------
-- profiles: own row only. Upsert in onboarding/profile views needs
-- SELECT+INSERT+UPDATE; no consent gate (profile is saved before consent).
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
DROP POLICY IF EXISTS profiles_own_read ON public.profiles;
CREATE POLICY profiles_own_read ON public.profiles FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()));
DROP POLICY IF EXISTS profiles_own_insert ON public.profiles;
CREATE POLICY profiles_own_insert ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = (SELECT auth.uid()));
DROP POLICY IF EXISTS profiles_own_update ON public.profiles;
CREATE POLICY profiles_own_update ON public.profiles FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

-- ---------------------------------------------------------------------------
-- consents: own row only. Upsert in onboarding, single-field UPDATE from
-- consent-update.ts (with .select() back, hence SELECT too).
-- ---------------------------------------------------------------------------
ALTER TABLE public.consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consents FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.consents FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.consents TO authenticated;
GRANT ALL ON public.consents TO service_role;
DROP POLICY IF EXISTS consents_own_read ON public.consents;
CREATE POLICY consents_own_read ON public.consents FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS consents_own_insert ON public.consents;
CREATE POLICY consents_own_insert ON public.consents FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS consents_own_update ON public.consents;
CREATE POLICY consents_own_update ON public.consents FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- ---------------------------------------------------------------------------
-- couples: members may read their couple; all writes via SECURITY DEFINER RPCs.
-- ---------------------------------------------------------------------------
ALTER TABLE public.couples ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.couples FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.couples FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.couples TO authenticated;
GRANT ALL ON public.couples TO service_role;
DROP POLICY IF EXISTS couples_member_read ON public.couples;
CREATE POLICY couples_member_read ON public.couples FOR SELECT TO authenticated
  USING (public.genesis_member(id, (SELECT auth.uid())));

-- ---------------------------------------------------------------------------
-- members: both members of a couple see both rows (data.ts loads members
-- unfiltered and the UI derives the pair + partner name from them);
-- writes only via genesis_create_pair / genesis_join / genesis_delete_data.
-- ---------------------------------------------------------------------------
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.members FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.members FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.members TO authenticated;
GRANT ALL ON public.members TO service_role;
DROP POLICY IF EXISTS members_couple_read ON public.members;
CREATE POLICY members_couple_read ON public.members FOR SELECT TO authenticated
  USING (public.genesis_member(couple_id, (SELECT auth.uid())));

-- ---------------------------------------------------------------------------
-- entries: owner always; partner only shared (or duel) rows of their couple
-- while the owner consents. Owner writes require consent and, when a
-- couple_id is set, membership in that couple; shared rows must carry a
-- couple_id. Unsharing stays possible after consent revocation
-- (UPDATE ... SET shared=false), deleting own rows is never consent-gated.
-- ---------------------------------------------------------------------------
ALTER TABLE public.entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entries FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.entries FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.entries TO authenticated;
GRANT ALL ON public.entries TO service_role;
DROP POLICY IF EXISTS entries_read ON public.entries;
CREATE POLICY entries_read ON public.entries FOR SELECT TO authenticated
  USING (
    owner_id = (SELECT auth.uid())
    OR (
      couple_id IS NOT NULL
      AND (shared OR kind = 'duel')
      AND public.genesis_member(couple_id, (SELECT auth.uid()))
      AND public.genesis_consented(owner_id)
    )
  );
DROP POLICY IF EXISTS entries_own_insert ON public.entries;
CREATE POLICY entries_own_insert ON public.entries FOR INSERT TO authenticated
  WITH CHECK (
    owner_id = (SELECT auth.uid())
    AND public.genesis_consented((SELECT auth.uid()))
    AND (couple_id IS NULL OR public.genesis_member(couple_id, (SELECT auth.uid())))
    AND (NOT shared OR couple_id IS NOT NULL)
  );
DROP POLICY IF EXISTS entries_own_update ON public.entries;
CREATE POLICY entries_own_update ON public.entries FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (
    owner_id = (SELECT auth.uid())
    AND (public.genesis_consented((SELECT auth.uid())) OR NOT shared)
    AND (couple_id IS NULL OR public.genesis_member(couple_id, (SELECT auth.uid())))
    AND (NOT shared OR couple_id IS NOT NULL)
  );
DROP POLICY IF EXISTS entries_own_delete ON public.entries;
CREATE POLICY entries_own_delete ON public.entries FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()));

-- ---------------------------------------------------------------------------
-- answers: own rows only (questionnaire upsert needs SELECT+INSERT+UPDATE).
-- ---------------------------------------------------------------------------
ALTER TABLE public.answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answers FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.answers FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.answers TO authenticated;
GRANT ALL ON public.answers TO service_role;
DROP POLICY IF EXISTS answers_own_read ON public.answers;
CREATE POLICY answers_own_read ON public.answers FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS answers_own_insert ON public.answers;
CREATE POLICY answers_own_insert ON public.answers FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS answers_own_update ON public.answers;
CREATE POLICY answers_own_update ON public.answers FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- ---------------------------------------------------------------------------
-- audit_events: read own only; no INSERT/UPDATE/DELETE grant or policy -
-- writes happen exclusively through SECURITY DEFINER trigger/RPC code.
-- ---------------------------------------------------------------------------
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_events FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.audit_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.audit_events TO authenticated;
GRANT ALL ON public.audit_events TO service_role;
DROP POLICY IF EXISTS audit_events_own_read ON public.audit_events;
CREATE POLICY audit_events_own_read ON public.audit_events FOR SELECT TO authenticated
  USING (actor_id = (SELECT auth.uid()));

-- ---------------------------------------------------------------------------
-- invitations: creator reads/cancels own invitations; creation and joining
-- go through genesis_invite / genesis_join (SECURITY DEFINER), so no
-- INSERT/UPDATE access for authenticated.
-- ---------------------------------------------------------------------------
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitations FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.invitations FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.invitations TO authenticated;
GRANT ALL ON public.invitations TO service_role;
DROP POLICY IF EXISTS invitations_creator_read ON public.invitations;
CREATE POLICY invitations_creator_read ON public.invitations FOR SELECT TO authenticated
  USING (created_by = (SELECT auth.uid()));
DROP POLICY IF EXISTS invitations_creator_delete ON public.invitations;
CREATE POLICY invitations_creator_delete ON public.invitations FOR DELETE TO authenticated
  USING (created_by = (SELECT auth.uid()));

-- ---------------------------------------------------------------------------
-- archive_identity_pins (0012) got ENABLE but not FORCE; schema_checks.sql
-- asserts forced RLS on every public table. Guarded so 0013 also applies on
-- a database where 0012 has not landed yet. No policy/grant changes: the
-- table stays service_role-only as 0012 left it.
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname = 'public' AND c.relname = 'archive_identity_pins' AND c.relkind = 'r') THEN
    ALTER TABLE public.archive_identity_pins ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.archive_identity_pins FORCE ROW LEVEL SECURITY;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Function ACLs that migrations 0000-0012 left at the PostgreSQL default
-- (EXECUTE to PUBLIC, i.e. also anon): the two trigger functions must not be
-- callable directly at all, and genesis_delete_data is for the signed-in
-- user only (the app calls it as authenticated). Guarded by existence so
-- the file also applies where a function is absent. Trigger execution does
-- not require the invoking role to hold EXECUTE on the trigger function.
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regprocedure('public.genesis_audit()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.genesis_audit() FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regprocedure('public.genesis_profile_signup()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.genesis_profile_signup() FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regprocedure('public.genesis_delete_data()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.genesis_delete_data() FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.genesis_delete_data() TO authenticated, service_role;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Storage bucket for the private relationship archive. Migration 0004 created
-- the storage.objects policies (own folder read/delete, insert only with
-- consent) but not the bucket itself. Limits mirror archive.functions.ts:
-- original PDF up to ARCHIVE_MAX_PDF_BYTES = 40 MiB, plus OCR/records as
-- JSON or TXT (<=10 MiB, enforced in app) and Markdown notes (<=1 MiB, app).
-- ON CONFLICT DO NOTHING keeps re-runs safe; if the bucket already exists
-- with different settings this statement will NOT reconcile them - check
-- Dashboard -> Storage -> genesis-archives (private, 40 MiB, mime list).
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'genesis-archives',
  'genesis-archives',
  false,
  41943040, -- 40 MiB = ARCHIVE_MAX_PDF_BYTES
  ARRAY['application/pdf', 'application/json', 'text/plain', 'text/markdown']
)
ON CONFLICT (id) DO NOTHING;
