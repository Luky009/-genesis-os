# Genesis OS — practical capability inventory

Updated: 2026-12-08 (working branch genesis/finish-2026-12-08, from genesis/completion + PR #2)
Source branch: `genesis/completion` (PR #4, draft)

This inventory separates implemented source code from features that are actually available in a deployed environment. A successful CI build is not evidence that Supabase, authentication, AI credentials, database migrations, or a production deployment are configured.

## Implemented in the application source

- **Dashboard / Control Center:** responsive Genesis shell, six module shortcuts, five-level private mood check-in, profile/pair overview, data/privacy inventory.
- **Accounts:** Supabase email/password sign-up, sign-in, password reset, session handling and sign-out. Google OAuth is initiated directly through Supabase; the Lovable OAuth button, auth wrapper and preview-session broker have been removed. Google provider configuration in Supabase is still required.
- **Profiles and pair workspace:** own profile, member/invitation flows and consent-aware onboarding are represented in routes and UI.
- **Dialog:** chat UI and Supabase Realtime doorbell/client subscription code exist. The realtime SQL migration `0009_chat_realtime_doorbell.sql` is pending; realtime cannot be treated as live until that migration and hosted configuration are verified.
- **Check-ins and personal entries:** private entries are saved under the signed-in user; sharing is an explicit choice.
- **Genesis Memory:** private archive upload for a readable, unencrypted 1–51-page PDF (max 40 MB), optional 1–51-page OCR TXT/JSON and structured JSON records, optional Markdown notes, page provenance, filters, private corrections, signed source links (60 seconds), source deletion and account data deletion. Imported text is marked unverified; the app does not perform OCR extraction or automatically parse ChatGPT ZIP exports.
- **Genesis Intelligence:** user-triggered Mirror Logic, Emotional Processor and self-clone simulation. The output separates observations, interpretations, uncertainty, unknowns, de-escalation suggestions and cited record IDs. Crisis phrases route away from analysis to safety contacts. The clone is explicitly a simulation, not the person.
- **Clone Learning:** explicit user-triggered analysis of up to 50 shared chat messages; requires both members' base, AI and clone-learning consents; shows proposed insights for selection before private save. Migration `0010_clone_learning.sql` is pending, so this is not confirmed as usable against the hosted database.
- **Historical Foundation:** code for page-batched archive/chat processing, consent gates, private or joint result modes, candidate review and manual approval exists. Migrations `0011` and `0012` are pending. The supplied 51-page `Poslední chat.pdf` and a locally generated Czech OCR transcript now have exact SHA-256 identity pins in migration `0012`; the transcript remains unverified and is not a substitute for visual page review.
- **Heart Week:** UI and server actions exist for weekly agreements, allowed activities, points/ledger, exceptions, pause controls, rewards/redemptions and history. Treat hosted availability as unverified until the live schema and two-account browser flow are checked.
- **Privacy controls:** separate consent history/settings, audit events, owner-scoped data access, export completeness handling, and deletion flows are present in code. The latest pending migrations and hosted behavior are not fully integration-tested.

## Automated checks on this branch

GitHub Actions run `47708665957` completed successfully:
- `bun install --frozen-lockfile`: PASS
- `bun run lint`: PASS (ESLint rules; repository-wide Prettier enforcement is not part of this command)
- `bun run test`: PASS — 14 test files, 84 tests
- `bun run build`: PASS — production Nitro bundle generated

These are source-level CI checks. They do not prove live database behavior or deployed runtime operation.

## Not verified / blocking practical use

1. **Deployment:** no production deployment or end-to-end live URL was verified in this work.
2. **Environment:** the app needs Supabase URL and publishable key; server-side features need matching runtime Supabase URL and AI gateway credentials. No secrets are stored in this repository.
3. **Lovable coupling:** the runtime auth flow uses Supabase directly, the AI server uses a configurable OpenAI-compatible provider, and Vite now uses the native TanStack Start, Nitro, React, Tailwind and TypeScript-path plugins with a Node server preset. The server requires `AI_API_KEY` and `AI_MODEL`, with optional `AI_BASE_URL` and `AI_API_MODE`. No application source imports Lovable packages; the package manifest no longer references Lovable dependencies; orphaned package metadata remains in `bun.lock` but is not part of the active dependency graph. A standalone build passes CI, but a live deployment and runtime configuration are not yet verified.
4. **Database:** pending migrations 0009–0012 were not applied. PostgreSQL integration checks for 0011/0012 have not been completed.
5. **Migration 0012 security:** this branch now limits raw-source scanning to shared chat messages and checks each published insight statement as well as the report summary. A database regression scenario now covers private/shared message boundaries, visibility to both consenting members, immediate visibility revocation when either member withdraws consent, rejection of subsequent comments, and a one-character-prefix test for the 40-character raw-source-copy guard. The guard now checks every possible window rather than stepping by ten characters. The SQL scenario has not yet been executed against PostgreSQL; broader substring-coverage and integration verification remain open. Do not deploy this migration until PostgreSQL-tested.
6. **Archive authenticity:** the supplied original PDF and generated OCR transcript now have exact SHA-256 pins in pending migration `0012`. The PDF hash identifies the exact uploaded bytes; OCR output is machine-generated and unverified. The migration is still pending and must pass disposable-PostgreSQL integration tests before deployment.
7. **AI clones:** the last inspected application database snapshot had zero `ai_clones` rows. The clone screen and server logic exist, but no configured, enabled clone was verified.
8. **Historical import:** no complete, independently verified ChatGPT ZIP/`conversations.json` import exists. The present archive uploader accepts its documented PDF/OCR/JSON/Markdown formats only.
9. **Assets:** restored 2026-12-08 from `public/genesis-icon.svg`: `public/favicon.ico`, `public/genesis-192.png`, and `public/genesis-512.png` now exist in the working branch.

**Database RLS + archive bucket (migration 0013, 2026-12-18):** the 8 base tables (`profiles`, `consents`, `couples`, `members`, `entries`, `answers`, `audit_events`, `invitations`) historically had no RLS policies in this repo — they lived only in the old production database — and migration 0004 referenced the `genesis-archives` Storage bucket without creating it. `drizzle/migrations/0013_base_rls_and_storage_bucket.sql` now closes both gaps idempotently: ENABLE+FORCE RLS with owner/member-scoped policies matched to the app's actual queries (shared entries visible to the partner only while the owner consents; audit events read-own with no direct insert; invitations creator-only), least-privilege grants for `authenticated` with `anon`/`PUBLIC` revoked, a FORCE-RLS fix for `archive_identity_pins`, tightened EXECUTE ACLs on `genesis_audit`/`genesis_profile_signup`/`genesis_delete_data`, and creation of the private `genesis-archives` bucket (40 MiB limit; PDF/JSON/TXT/Markdown). Verified locally on PGlite (PostgreSQL WASM) against the full 0000–0012 schema: migration applies twice cleanly, all 28 public tables end up with forced RLS, the bucket row exists with the expected settings, and two/three-user isolation checks pass (37/37). Production is **not** done until the SQL is actually run once in the Supabase SQL editor (a ready-to-paste copy is kept outside the repo as `genesis-os-0013-apply.sql`) and the post-checks in its header return 0 unprotected tables plus the expected bucket row; if the bucket already exists with different settings, the migration will not reconcile them, so verify it in Dashboard → Storage as well.

## Repository visibility

The GitHub API reported this repository's visibility as **public** on 2026-12-06. Do not place credentials, private archives, chat exports, or other sensitive material in this repository. Review visibility and tracked history before treating it as a private workspace.

## Deployment decision

Working branch `genesis/finish-2026-12-08` (2026-12-08): merged PR #2 clone threads into genesis/completion, removed Lovable error reporting / cron secret names / AI Gateway wording from source, fixed 2 TypeScript errors from PR #2 (`tsc --noEmit` now clean), added mockup Etapa 4.0 brand tokens and Inter font, added free-tier deployment docs (`docs/deployment-free.md`), Vercel config and a static presentation `beta/` with GitHub Pages workflow. Local verification on the working branch: `bun install --frozen-lockfile` PASS, lint 0 errors (9 warnings), tests 84/84 PASS, `tsc --noEmit` PASS, production build PASS, local Node server serves home/chat/auth with HTTP 200. Do not merge into `main` without separate user approval. Do not apply pending migrations or deploy to production until the blockers above are addressed and verified.

## Update 2026-12-18 (evening, main)

- **Live:** https://genesis-os-mocha.vercel.app/ on free Vercel Hobby; Supabase project `genesis-os` (ref nevlhowgnngtplofgoks) populated with migrations 0000–0012 (28 tables). `AI_API_KEY` (OpenRouter, free models only) set in Vercel and redeployed Ready on 2026-12-18. Google OAuth provider setup in Supabase was in progress the same evening.
- **AI gateway:** works with only `AI_API_KEY` when it is an OpenRouter key (`sk-or-…`): defaults base URL, chat mode and a free-model fallback chain; explicit `AI_MODEL`/`AI_BASE_URL`/`AI_API_MODE` still override. `GENESIS_CRON_SECRET` is not needed (no cron endpoint). Live structured-output call against a free model still needs verification after sign-in.
- **Mockup Etapa 4.0 screens:** all nine reachable — Ovládací centrum `/`, Chat `/chat`, AI Klony `/intelligence`, Paměť & Učení `/memory`, Genesis – Asistent `/assistant` (new; quick actions + optional voice input behind the voice consent), Analýzy & Vzorec `/analytics` (new; real check-in/entry/Heart Week data only, no invented scores), Heart Week `/heart-week`, Archiv `/archive` (new; real entries and memory-source counts), Nastavení & Soukromí `/settings`. PWA manifest and icons already present.
- **Still open:** run migration 0013 SQL once in the Supabase SQL editor (RLS for 8 base tables + `genesis-archives` bucket — bucket confirmed missing via Storage API on 2026-12-18, anon table access confirmed denied); verify Google sign-in, pair Lukáš+Bára, test AI chat signed in; email sign-up requires confirmation and SMTP is not configured; historical archive import remains a manual, consent-gated step.
- **Web push (2026-12-18, migration 0014):** service worker `public/sw.js`, per-device opt-in in Nastavení (zapnout/vypnout, stav, zkušební oznámení), subscriptions in `push_subscriptions` (owner-scoped RLS), VAPID pair generated server-side into service-role-only `push_config` (private key never in repo/browser/env). New shared chat message notifies the partner server-side; notification body contains only the sender's display name, never message content; click opens `/chat`; recipient's data consent is respected. Requires running migration 0014 SQL once in the Supabase SQL editor, each person enabling notifications on their own device (iPhone: add to home screen first), and a live two-device check.
