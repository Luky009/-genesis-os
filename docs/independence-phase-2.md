# Phase 2 — independence migration status

Working branch: `independence/phase-2`
Base snapshot: `5f97696a45197bad97c080d37d76f659b474a5d6`

## Implemented in this branch

- Replaced the Lovable OAuth wrapper with direct Supabase Google OAuth.
- Removed the Lovable-only sign-in button and brand component from the auth screen.
- Replaced Lovable AI Gateway transport with the official OpenAI provider using server-only `OPENAI_API_KEY` and configurable `GENESIS_AI_MODEL`.
- Removed Lovable AI run-ID plumbing.
- Replaced editor-specific Lovable error telemetry with local server/browser console diagnostics.
- Removed the direct `@lovable.dev/cloud-auth-js` dependency from `package.json`.
- Updated `.env.example` for the independent AI provider.

## Still coupled to Lovable

- `@lovable.dev/vite-tanstack-config` and `vite.config.ts` still control the build pipeline. Do not remove until equivalent TanStack Start, Vite, Tailwind and Nitro configuration is implemented and verified.
- `bun.lock` has not yet been regenerated after the package manifest change. Regenerate it with the repository's Bun version before relying on frozen-lockfile installs.
- Supabase is still the auth/database provider. It is not inherently a Lovable dependency, but the project must be connected to an independently managed Supabase project before leaving Lovable Cloud.
- Google OAuth must be enabled and configured in the independent Supabase project, including allowed callback URLs.
- Server-side Supabase service-role access remains highly privileged and must stay server-only.

## Not yet verified

No local dependency install, typecheck, unit test, production build, OAuth callback, AI provider request, or PostgreSQL integration test has been executed for this branch. These changes are not approved for production deployment yet.

## Security work still required

The previously identified three shared-report text validation findings remain open:
1. Private partner messages must never influence a shared-text presence/overlap result.
2. Every report insight must pass the same disclosure validation as its summary.
3. Text overlap scanning must examine all valid starting offsets, not sparse offsets.

Pending database migrations 0009–0012 remain unapplied. No live database was modified.
