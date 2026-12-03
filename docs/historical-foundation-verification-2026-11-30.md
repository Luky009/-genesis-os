# Historical Foundation verification — 2026-11-30

Base: 906be8e4f623072561872ff441625ee44e3da9dd.

## Passed
- Full Vitest: 11 files, 69 tests, exit 0 (6 new synthetic integration tests).
- New tests exercise FoundationPanel grant/revoke, state refetch, separate sharing consent, pending-schema controls, mismatched identity and single-field boolean updates. All clients mocked; no network or real identity.
- Code review: Settings mounts consent-only FoundationPanel; updateOwnConsent checks getUser identity and updates only the selected field. SQL gate status derives `me` from auth.uid().

## Not run / not ready for deployment
- Full production build: not manually run (platform automatic build only; no final success signal recorded).
- PostgreSQL 17, 0011/0012, RLS, shared-report export/deletion integration and Settings navigation tests: NOT RUN. Credits exhausted.
- Local run.sh currently fetches a remote schema using pg_dump; it was NOT executed. A fully offline baseline is missing from the checked-in migration chain (core tables predate 0000).
- 0012 archive allowlist currently accepts any owner chat_pdf/51-page source with syntactically valid PDF hash and OCR artifact. It does NOT pin the known original package's exact hashes. This fails the strict source identity requirement and must be fixed/tested before deployment.
- Shared report publishing accepts client-authored statements/summary; stripped provenance does not prove absence of raw source text in those fields. No raw-content-leak guarantee established.
- Settings export silently skips errors for shared report/comment reads; completeness, pagination and behavior after revocation remain unverified.

## Deployment decision
Do NOT approve or apply 0011/0012 yet. Intended order: existing core schema + 0000–0008, 0009, 0010, then 0011, then corrected/tested 0012. No Cloud access or schema checks were performed in this iteration; actual Cloud prerequisites are unverified.

No Cloud DDL/data queries or writes, real-content AI, partner messages/consent changes or publishing occurred. Only a test file and verification documentation/task status were changed. Resume requires available credits.

## Update 2026-12-02 (security blockers)
- Archive allowlist (pending 0012): now requires PDF **and** OCR SHA-256 to match `archive_identity_pins`. At the start of this correction the table was empty; the later OCR-pin update below added the verified OCR hash. With no PDF pin, archive batches/refs remain blocked until the owner supplies the original PDF's exact SHA-256 and a separately approved migration inserts it.
- Shared report (pending 0012): server-side `genesis_contains_raw_source` was intended to reject copied source text. The 2026-12-03 review below corrects this earlier overstatement: private saved insight statements and published summaries are checked, but published insight statements are not; the scanner also samples rather than checking every possible run. Paraphrase detection is not provided.
- Export: every table is paged (1000/page); any error aborts the download; tables from undeployed migrations are labelled `unavailable_pending_migration`; payload carries `complete` + `completeness`.
- Tests: Vitest 12 files / 73 PASS; typecheck PASS. Local PostgreSQL for 0012 NOT RUN (harness needs the cloud schema baseline; not fetched over the network by rule).

## Update 2026-12-02b (OCR pin)
- Pending 0012 now inserts one pin: kind=ocr, SHA-256 `2b9153e40026b1247e17e1834b986ed5fbe252419d8f8392b774d9fb909a3dd8`, file `OCR_prepis_51_stran.txt`, 64 973 B. Origin: this SHA-256 was actually recomputed in the sandbox from the exact bytes of the file retrieved from Library. The earlier statement that it was not recomputed here was incorrect.
- `Posledni_chat_original.pdf` is not in Library, so there is no PDF pin; the allowlist requires both, so archive batches remain blocked.
- Remaining step: owner supplies the original PDF + its SHA-256, add a `pdf` pin in a pending migration, run the local PostgreSQL check, then seek separate approval for applying 0010–0012.
- Test: `src/test/archive-pins.test.ts` (static check of the pending SQL; DB behaviour NOT RUN locally).

## Update 2026-12-03 (security review; static SQL checks only)

### Confirmed defects — NOT fixed in this iteration
- **HIGH — private-message boundary:** in pending 0012, `genesis_contains_raw_source` selects pair `entries` with `kind='message'` but without `shared=true`. The SECURITY DEFINER helper therefore reads private pair messages while checking caller-supplied text. Direct EXECUTE is revoked, but save/publish errors could reveal whether a guessed 40-character string occurs in a private message. No exploitation or real-data query was performed.
- **HIGH — shared-report source-text guard gap:** `genesis_publish_foundation_report` checks `summary` but does not call `genesis_contains_raw_source` for each `i->>'statement'`. A modified client could therefore put copied archive/chat text into shared insights while all joint gates are granted. Private saving does check every statement.
- **MEDIUM — incomplete substring coverage:** the guard uses `generate_series(..., 10)`, so it samples every tenth starting offset and does not prove rejection of every copied 40+ character run. Paraphrases and shorter/inexact quotations are also outside its guarantee.
- Direct editing of pending SQL under `drizzle/` was refused by the project environment. The offered migration-tool route would apply a Cloud migration, which this task explicitly forbids. Consequently the SQL file is unchanged; no unsafe or untested workaround was used.

### Statically confirmed properties (not PostgreSQL behavior claims)
- Archive allowlist derives owner from `auth.uid()`, requires the attached 51-page `chat_pdf` source and both exact PDF and OCR artifact pins. Exactly one OCR pin exists; no PDF pin or invented PDF hash exists, so archive processing remains blocked.
- Every SECURITY DEFINER function in pending 0012 declares an empty `search_path`. Internal raw-text/reference helpers are not executable directly by `authenticated`; report publishing and archive-source listing are limited to authenticated/service roles after anonymous/public revocation.
- Report/comment tables have forced RLS. Report reads require pair membership plus `genesis_joint_ready()`; comments derive authorship from `auth.uid()` and require joint readiness for insertion. Authenticated users receive no direct report INSERT grant.
- Shared refs are rebuilt from database rows; private record/source IDs are stripped and raw `memory_records.body`/`entries.body` values are not selected into report JSON.
- The member-deletion trigger removes the departing member's comments and published reports. Saved private insights remain owner-only on consent revocation. Actual trigger/deletion behavior remains untested in this iteration.
- Export pages every table and aborts on ordinary read errors. **Limitation:** after consent revocation, pause RLS can hide the caller's own reports/comments as successful empty reads, so export can omit them while marking those reads complete. This is an export-completeness issue, not a demonstrated partner-data leak.
- `archive_identity_pins` has RLS enabled and no authenticated SELECT grant, but unlike report/comment tables it does not use FORCE RLS. No client disclosure is demonstrated; the global forced-RLS schema check would need to be run before deployment.

### Checks in this iteration
- Targeted STATIC tests: `archive-pins.test.ts` + `foundation-sql-security.test.ts`, 11/11 PASS, exit 0. These inspect SQL text only and do not execute PostgreSQL.
- PostgreSQL integration: NOT RUN. No local PostgreSQL 17 binaries/server or `/tmp/pgtest` cluster are available; no offline core-schema baseline is checked in. `tests/db/local/run.sh` requires `PGBIN` and a network `pg_dump` of the hosted schema, both disallowed/unavailable here.
- Full Vitest: **PASS**, 14 files / 84 tests, exit 0, duration 3.29 s. Includes the 11 targeted static tests above.
- `git diff --check`: **PASS**, exit 0.
- Typecheck: **NOT RUN as a standalone command**; the environment reserves project typechecks for its automatic checks and exposed no separate typecheck result.
- Production build: **NOT RUN manually**. Automatic platform build at 2026-12-03T02:22:36Z reported `build OK`; this is recorded as an automatic build signal, not mislabeled as a manually executed production-build command.
- PostgreSQL integration remains **NOT RUN** for the offline reasons above.

No Cloud DDL, Cloud data queries/writes, real-content AI, consent changes, partner communication or publishing occurred. No original PDF or PDF pin was added.