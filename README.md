# Genesis OS

Genesis OS is a standalone private application. Lovable is not required for development, hosting, authentication, database access, or AI inference.

## Independent architecture

- React 19, TypeScript, TanStack Start/Router and Vite
- Independently managed Supabase project (PostgreSQL, Auth, private Storage and RLS)
- Server-side OpenAI-compatible provider through the Vercel AI SDK
- Any Node-compatible hosting platform that supports the TanStack Start server build

## Required environment

Copy `.env.example` to `.env` for local development. Configure real values in the hosting provider's secret manager:

- `VITE_SUPABASE_URL`: public Supabase project URL
- `VITE_SUPABASE_PUBLISHABLE_KEY`: public/publishable Supabase key
- `SUPABASE_URL`: server-side Supabase URL
- `SUPABASE_PUBLISHABLE_KEY`: server-side publishable key used with the authenticated user's bearer token
- `SUPABASE_SERVICE_ROLE_KEY`: server-only key for explicitly privileged operations; never expose to the browser
- `OPENAI_API_KEY`: server-only AI provider key
- `GENESIS_AI_MODEL`: optional model name (defaults to `gpt-4.1-mini`)

Never commit credentials or put secret keys in variables prefixed with `VITE_`.

## Local development

Requires Bun and a configured independent Supabase project.

```bash
bun install
cp .env.example .env
bun run dev
```

## Checks

```bash
bun run test
bun run lint
bun run build
``

## Database and production readiness

The repository contains committed migrations through 0008 and separately staged migrations 0009–0012. Do not apply the staged migrations to a live database until their dependencies, RLS policies, security-definer functions and PostgreSQL integration tests have been reviewed. The previously connected Lovable database is not assumed to be the independent production database. Provision a new Supabase project, apply a verified migration sequence, and migrate historical private artifacts only through the authenticated import workflow with hashes and provenance preserved.

## Deployment

Deploy the TanStack Start server build to a Node-compatible host (for example, a managed Node runtime or container platform). Configure the environment variables above, Supabase Auth redirect URLs, SMTP/email settings, private Storage buckets, RLS and backups before inviting users. No Lovable account or credit balance is required.
