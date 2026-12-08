# Genesis OS — development rules

This repository is developed through GitHub. Do not depend on the Lovable editor or Lovable Cloud for source changes, deployment, authentication, or AI.

## Build and runtime
- The app uses React 19, TypeScript, TanStack Start, Vite, Nitro (Node server preset), Supabase and the Vercel AI SDK.
- Keep the custom server entry at `src/server.ts`; the Vite config points TanStack Start to it.
- Run `bun install --frozen-lockfile`, `bun run lint`, `bun run test`, and `bun run build` before considering a code change verified.
- The production Node start command is `bun run start` after a successful build.
- Do not expose server credentials through `VITE_*` variables or client bundles.

## Authentication and AI
- Use the official `@supabase/supabase-js` client for authentication and database access.
- Google OAuth is configured in the Supabase project; no Lovable auth broker is used.
- AI requests run only on the server through the OpenAI-compatible provider adapter in `src/lib/genesis/ai/gateway.server.ts`.
- Configure `AI_API_KEY` and `AI_MODEL` as server secrets. Optional `AI_BASE_URL`, `AI_API_MODE`, `AI_HTTP_REFERER`, and `AI_APP_NAME` configure compatible providers.
- Never put API keys, service-role credentials, user archives, or conversation exports in Git.

## Database and privacy
- `drizzle/migrations/` contains the established migration history through 0008.
- `drizzle/pending/` contains unapproved migrations 0009–0012. Never apply them to a live database as part of routine code work.
- Pending migrations must be reviewed and tested in a disposable PostgreSQL 17 database using the scripts under `tests/db/local/`.
- Consent is per person and revocable. Never infer one member's consent from the other member's action.
- Personal memory, private messages, corrections, audit evidence, and AI runs remain owner-scoped. Shared data requires explicit shared status and the applicable consent gates.
- AI analysis is user-initiated only. No background processing, automatic publication, or external side effects without an explicit user action.
- Imported source material remains unverified until independently checked; preserve provenance and never invent original archive hashes.

## Product integrity
- Preserve the Genesis visual system, responsive layout, and existing routes while changing infrastructure.
- Keep UI changes separate from privacy, consent, and database policy changes where practical.
- Distinguish source implementation, automated test coverage, live integration verification, and deployed availability in documentation.
- Update `docs/current-capabilities.md` when a capability or blocker changes.
