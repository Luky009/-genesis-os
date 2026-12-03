# Genesis OS

Private source snapshot of the Genesis OS project, exported from Lovable project `449fc021-2653-4015-8171-b6a0dbfc3acd` at source commit `39abc43374bec752cd9ebac2064715f61a698dc4`.

## Current status

This is a source-code export, **not yet a verified standalone deployment**. The application still contains Lovable-specific integrations, including its authentication package, AI gateway, and Vite/TanStack configuration. Do not assume it can run independently of Lovable yet.

## Stack

- React 19, TypeScript, TanStack Start/Router
- Supabase client and PostgreSQL/Drizzle schema
- Vercel AI SDK with Lovable AI Gateway
- Vitest, Testing Library, ESLint, Prettier

## Local development

Requires a compatible Node.js runtime and package manager. The repository includes `bun.lock` and `package.json`.

```bash
bun install
cp .env.example .env
bun run dev
```

The current app expects Supabase configuration and Lovable-specific services. A working local environment cannot be assumed until the provider integrations are migrated and environment variables are configured.

## Environment variables

See `.env.example` for variable names only. Put real credentials in your local `.env` or deployment secret store. Never commit `.env`, service-role keys, AI keys, or other credentials.

## Tests

```bash
bun run test
bun run lint
bun run build
```

These commands are provided for future verification. They have **not** been run against this GitHub export in this environment.

## Database migrations

- `drizzle/migrations/` contains the committed migration history through 0008.
- `drizzle/pending/` contains migrations 0009–0012. They are intentionally kept separate and **must not be applied to a live database** until reviewed and integration-tested.

## Security notes

The last reviewed source snapshot had unresolved security findings in shared-report text validation. Treat the application as non-production until those findings are fixed and PostgreSQL integration tests pass.

## Export notes

- Source ref: `39abc43374bec752cd9ebac2064715f61a698dc4`
- The source `.env` file was intentionally excluded.
- Binary files `public/favicon.ico`, `public/genesis-192.png`, and `public/genesis-512.png` were not exported by the available source-reading interface. The SVG icon and text assets were exported.
- No database contents, user archives, credentials, deployments, or live migrations were copied or changed.

## Next steps

1. Verify the exported file inventory and restore the three missing binary assets through a safe binary-capable export.
2. Replace Lovable authentication, AI gateway, and build configuration with provider-neutral integrations.
3. Fix the known security findings and run PostgreSQL integration tests.
4. Configure independent hosting, database, auth, and AI providers.
