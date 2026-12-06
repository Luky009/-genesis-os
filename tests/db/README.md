# Database tests

| File | Type | Result |
|---|---|---|
| `schema_checks.sql` | Automated, read-only catalog checks (deletion order, no stats tables, forced RLS, function ACLs, search_path). Safe on the live DB. Does not prove isolation. | PASSED on production (read-only), 2026-11-25 |
| `foundation.sql` via `local/run.sh` | Automated two-account behaviour test on a throwaway local Postgres 17 holding only the production schema (read-only `pg_dump --schema-only`, no data). Synthetic users only. | PASSED, rollback verified (row counts 0 before/after), 2026-11-25 |
| `MANUAL_TESTS.md` | Real-browser two-account steps. | NOT RUN |
| `shared_foundation_reports.sql` via `local/run.sh` | After pending migration 0012: copied private pair-scoped text does not block publication; copied shared-message text in an insight statement is rejected; both consenting members can read the report; revoking either member's shared-analysis consent hides it from both and blocks comments; fixture rollback is checked. | EXTENDED 2026-12-06; NOT RUN |

Mutation check (local only): weakening the entries read policy or stubbing genesis_join made `foundation.sql` fail as expected (`outsider sees entries`, `partner cannot read shared entry`, `wrong recipient joined`).

Local run: start Postgres 17 as an unprivileged user with socket dir /tmp/pgtest on port 55432, then set `PGBIN=<pg17 bin>` and `SUPABASE_DB_URL` to a read-only schema-dump connection before running `tests/db/local/run.sh`. The runner applies pending migrations 0009–0012 in order and runs their disposable-database suites; never point its write target at a hosted database.

Auth stub limits (`local/auth_stub.sql`): no real auth service, no signed tokens, no email confirmation; `auth.uid()`/`auth.jwt()` read the `request.jwt.claims` setting the same way the hosted API does. Hosted-only grants and roles are approximated. Browser flows (sign-in/out events, password change, consent history UI, Settings copy) remain manual.

Retention policy (owner decision, option C): deletion removes all of the person's audit events and consent history, including rows produced by the deletion itself. No anonymised statistics are kept.

## Etapa 2.0 Intelligence (intelligence.sql)
Synthetic identities A/B in the isolated local DB only. Covers: no clone/saved run without consents.accepted+ai; clone must be acknowledged simulation of self (subject='self'); runs private only; audit holds no output; partner cannot read A's memory/runs/clones, cannot write as A, reference A's records or clone, toggle or delete A's clone; AI revoke blocks new saves; genesis_delete_data removes A's runs/clones/audit and keeps B's run.
Result 2026-11-25: PASSED (local/run.sh, RESULT2: PASS). Mutation check: intelligence_runs_read weakened to USING(true) → test failed with "partner reads runs".
Not covered by SQL: the server function (consent check, crisis routing, redaction) — covered by src/test/intelligence.test.ts unit tests; no signed-in browser run was performed.

## Etapa 3.0 + Shared Relationship Reality (2026-11-25)

- `heart_week.sql` via `local/run.sh`: **PASSED** against the real public schema in disposable PostgreSQL 17, with local synthetic A/B/C and auth/Storage catalog stubs. The final exception rolls back all fixtures; runner confirms **zero rows across public/auth/storage**. Original Foundation and Intelligence suites also passed again.
- Covers individual balances, idempotent credits/debits/refunds/weekly bonuses, direct-write rejection, owner isolation, shared criteria approval by both accounts, no retrospective criteria, either member's pause, consent revocation, objective exceptions (illness/work/childcare/emergency/other obstacle), append-only explanations, safe reward allowlist, duplicate reward/redemption rejection, zero-floor balance, finalized history, private relationship-context import, 51-page metadata, immutable records, numbered corrections, guarded file deletion, complete audit/consent cleanup and unchanged partner results.
- `local/heart_concurrency.py`: **PASSED**. Two simultaneous connections with the same request debit once; two different rewards competing for a balance sufficient for only one result in one success and balance zero. This script uses committed local-only fixtures (cross-connection tests cannot share rollback transactions), then deletes only its synthetic fixtures and confirms all row counts zero. Never run it outside the fixed disposable socket.
- Mutation test: locally changing `heart_ledger_read` to `USING(true)` made the suite fail with `FAIL: partner reads private hearts`. Restored the original policy immediately; no production policy was changed.
- App unit tests: **28/28 passed** (`bunx vitest run`); automatic build and typecheck: **build OK**.
- Production catalog check: **PASSED, read-only**. Found and corrected missing FORCE RLS on the three existing Memory Engine tables; ownership policies were not widened.

### Browser verification performed with disposable synthetic accounts
Signed-in UI tests on desktop and 390×844 mobile verified invitation/join, separate A/B approvals (1/2 then 2/2), prospective week and agreement creation/readback, partner pause blocking A, individual reward save/readback and absence in B's catalog. No page errors; no mobile horizontal overflow.

Synthetic **blank 51-page PDF** plus a synthetic structured record tested the authenticated upload, private Storage, signed page-4 source link, correction revision, absence from partner's memory, source/file deletion and restored waiting state. This was **not** the historical Bára × Lukáš archive. No real private conversations were used. Synthetic archive files and records were explicitly deleted during the test.

Final browser cleanup verified Settings deletion of synthetic A's application data while synthetic B's reward remained visible, then removed B's application data through the same Settings flow. Every Heart Week tab and Memory fit at 390×844 without horizontal overflow. Only disposable helper-created test accounts were used; no actual user content was deleted.

### Residual limitations / manual checks
- Real original PDF/OCR/JSON is absent; the historical import is **not complete**. Supply the original PDF with optional page-indexed OCR JSON / structured records JSON through Genesis Memory. Automatic OCR extraction and ZIP parsing are not implemented; JSON schemas are downloadable in the import form.
- Page count/readability and SHA-256 are verified, **not historical authenticity or OCR accuracy**. All imported text remains unverified/OCR-unverified. A direct statement still needs comparison with the original page; model output is not verification.
- SQL calendar fixtures simulate a completed week locally. Real-browser completion, exceptions, redemption/refund and Perfect Week over a naturally elapsed week remain manual. The actual server logic is covered in the local tests, including concurrent requests.
- Historical-model analysis was not executed; no AI call used the real archive. Existing AI safety unit tests passed; full model-response correctness cannot be guaranteed by them.
- Local auth/Storage stubs do not reproduce real token signing, mail, file bytes or signed URLs. Native file upload/open/delete was separately exercised in the signed-in browser.
- Native Storage deletion and database deletion cannot be one atomic transaction: files are removed first and the guarded database step follows. A failure is explicit and retry-safe; partial failure recovery under simulated network outage remains manual.
- Archive limits: 20 MB PDF, 10 MB each OCR/records JSON, 51 pages, 3,000 records, 10,000 characters per record/page. Larger originals require an explicit limit change. SHA-256 and source versions persist privately until owner deletion; no retention statistics are created.
- Personal rewards use five safe activity categories and configurable tier/cost/Perfect Week gates; arbitrary reward promises or free-text demands are deliberately excluded to prevent coercive rewards. Each reward version can be redeemed once; create a new version for a future reward. A refund restores the balance once but preserves the consumed version's history.
- Partner scores, explanations and individual results are intentionally not shared. Both members see shared criteria, approvals and pause state only. Finalized results are immutable; explanatory corrections append without recalculating old scores. Common rule snapshots necessary for the partner's remaining weeks stay without the departing author's identifier; departing personal audit and consent history is fully deleted.