# Etapa 1.0 – Genesis Foundation

## What the inspection found
- **Genesis Core:** already mostly there. There is one shared sign-in provider, and the protected pages reuse it. The only duplication is the protected-area guard, which checks sign-in on its own. Small fix.
- **Function permissions:** checked them all. Signed-out visitors can't run any Genesis function. Internal helpers (audit, revoke, capacity, signup) can't be called by signed-in users either. Only the 7 user-facing functions accept signed-in users. All of them use a safe search_path. No change needed; I'll add a test so it stays that way.
- **Consent history:** missing. The consents table holds only the current state. The audit log records "consents:UPDATE" but not what changed.
- **Black Box gaps:** no records for sign-ins, sign-outs or password changes. Sharing/unsharing and duel approvals are recorded only as generic "entries:UPDATE".
- **Retention:** genesis_delete_data removes the user's whole audit trail. **This needs your decision (see below). I won't change it until you answer.**
- **Tests:** 6 unit tests. None of them run against the real database with two accounts.

## Steps (all additive, no data changes)
1. **Core (about 1 credit):** the protected-area guard reuses the shared provider's identity. Add one shared loading/error state.
2. **Consent history (about 2 credits):** a new append-only `consent_history` table (user, flags before/after, version, time). Owner can read only their own rows, and nobody can write directly. Rows come from the existing consent trigger. Settings shows the history list.
3. **Black Box (about 2–3 credits):** expand `genesis_audit` evidence with metadata only: which flags changed, shared true/false, duel action name. Never titles or bodies. Add a `genesis_log_security_event(kind)` function, limited to an allowlist (sign_in, sign_out, password_changed). The provider calls it on auth events.
4. **Database tests (about 3–4 credits):** one SQL test script, run inside a transaction that rolls back, covering:
   - two simulated users: isolation, shared reads, and blocked reads after revocation
   - invitations: wrong recipient, expired, reused
   - function permissions for anon and authenticated
   - deletion behaviour
   
   It uses the role and JWT-claim switch in Postgres, so it never creates real auth users or leaves data behind. I'll also write manual steps for testing with two real accounts in a browser.
5. **Verify, then commit (about 1 credit).**

**Estimate: about 9–11 credits.** That fits within 15. The platform doesn't show me the live credit cost, so I can't confirm the real spend.

## Decision needed: audit retention on deletion
- A) Keep the current behaviour: delete all audit rows (strongest erasure).
- B) Keep the audit rows but anonymise them: remove actor_id and evidence, keep the action and time. This is a security record that can't be traced back to the person. **(Recommended)**
- C) Keep identifiable rows for a fixed period (e.g. 90 days). This needs a legal basis.

Until you choose, step 4 tests the current behaviour (A).

## Out of scope (not touched)
AI, Mirror, Memory engine, Heart Week, Chat/Duel expansion, voice, Spotify, redesign, publishing.