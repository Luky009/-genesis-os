# Genesis OS

Genesis OS source repository. The initial codebase was exported from Lovable project `449fc021-2653-4015-8171-b6a0dbfc3acd` at source commit `39abc43374bec752cd9ebac2064715f61a698dc4`; subsequent development is tracked in GitHub.

## Current status

This repository now has a standalone source-level build configuration: Supabase authentication, an OpenAI-compatible server-side AI provider, native TanStack Start/Vite plugins and a Nitro Node server target. It is **not yet a verified live deployment**. The package manifest no longer references Lovable packages; a small amount of orphaned package metadata remains in `bun.lock`.

## Stack

- React 19, TypeScript, TanStack Start/Router
- Supabase client and PostgreSQL/Drizzle schema
- Vercel AI SDK with configurable OpenAI-compatible provider
- Vitest, Testing Library, ESLint, Prettier

## Local development

Requires a compatible Node.js runtime and package manager. The repository includes `bun.lock` and `package.json`.

```bash
bun install
cp .env.example .env
bun run dev
```

The app requires Supabase configuration. AI features additionally require server-only `AI_API_KEY` and `AI_MODEL`; optional `AI_BASE_URL` and `AI_API_MODE` select an OpenAI-compatible endpoint and Responses/Chat API. For OpenRouter, configure its OpenAI-compatible base URL and use `AI_API_MODE=chat`.

## Environment variables

See `.env.example` for variable names only. Put real credentials in your local `.env` or deployment secret store. Never commit `.env`, service-role keys, AI keys, or other credentials.

## Tests

```bash
bun run test
bun run lint
bun run build
```

GitHub Actions has passed frozen dependency installation, ESLint, 14 Vitest files / 84 tests, and a production Nitro build on the `genesis/completion` branch. This does not verify a live Supabase database, AI provider credentials, or deployment.

## Database migrations

- `drizzle/migrations/` contains the committed migration history through 0008.
- `drizzle/pending/` contains migrations 0009–0012. They are intentionally kept separate and **must not be applied to a live database** until reviewed and integration-tested.

## Security notes

The pending migration 0012 source-text guard has been hardened for private/shared message boundaries and per-insight statements. Its new PostgreSQL regression scenario is wired into the disposable local DB runner but has not yet been executed. Treat the application as non-production until pending migrations and live integration behavior are verified.

## Export notes

- Source ref: `39abc43374bec752cd9ebac2064715f61a698dc4`
- The source `.env` file was intentionally excluded.
- Binary files `public/favicon.ico`, `public/genesis-192.png`, and `public/genesis-512.png` were not exported by the available source-reading interface. The SVG icon and text assets were exported.
- No database contents, user archives, credentials, deployments, or live migrations were copied or changed.

## Next steps

1. Verify the exported file inventory and restore the three missing binary assets through a safe binary-capable export.
2. Regenerate the lockfile to remove unused Lovable dependencies, then verify the standalone runtime configuration.
3. Fix the known security findings and run PostgreSQL integration tests.
4. Configure independent hosting, database, Supabase auth, and AI providers.
