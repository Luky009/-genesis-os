# Genesis OS — nasazení zdarma (bez investic)

Cíl: plná aplikace běží na bezplatných tarifech. Žádné placené plány,
žádné placené klíče, žádná placená doména.

## 1. Plná aplikace — Vercel Hobby (zdarma)

1. Vytvoř si účet na vercel.com (zdarma, Hobby tarif).
2. Importuj repozitář `Luky009/-genesis-os`, větev `genesis/finish-2026-12-08`
   (po schválení sloučení pak `main`).
3. Vercel použije `vercel.json` z repozitáře: instalace přes Bun,
   build s Nitro presetem `vercel`.
4. V Project Settings → Environment Variables nastav (hodnoty NIKDY
   necommituj do repa ani neposílej do chatu):
   - `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
     (service-role pouze server, nikdy do prohlížeče)
   - `AI_API_KEY`, `AI_MODEL`, `AI_BASE_URL=https://openrouter.ai/api/v1`,
     `AI_API_MODE=chat` — bezplatný model označený `:free` na openrouter.ai/models
   - `GENESIS_CRON_SECRET` (jen pokud se použije cron endpoint)
5. Deploy. Vercel dá bezplatnou subdoménu s HTTPS.

Bezplatný tarif má limity (např. nečinnost / kvóty) — funkčnost tím není
podmíněna platbou; pomalejší start po nečinnosti je přijatelný.

## 2. Supabase — free tier (zdarma)

- Nový projekt na supabase.com (free tier), nebo potvrzený stávající
  projekt `euwnknzkyhuofgqbsehl`.
- Migrace 0000–0008 jsou zařazené, 0009–0012 jsou v `drizzle/pending/`
  a NESMÍ se aplikovat na produkci bez zvláštního schválení a bez
  předchozího ověření v disposable PostgreSQL 17.
- Google OAuth: v Supabase → Authentication → Providers → Google,
  redirect URL nastavit na Vercel doménu.

## 3. Statická prezentační beta — GitHub Pages (zdarma)

Složka `beta/` je pouze prezentační ukázka vzhledu Etapa 4.0, ne plná
aplikace (ta potřebuje server, Supabase a AI). Publikuje se přes
`.github/workflows/pages-beta.yml` z větve `main`.
Žádná falešná data: ukázka neuvádí žádné počty zpráv ani skóre.

## 4. Co zatím není živě ověřeno

- Supabase projekt a jeho tabulky/RLS/Storage/Realtime/OAuth/SMTP.
- Živý AI hovor přes OpenRouter (bezplatný model).
- Migrace 0009–0012 v disposable PostgreSQL 17 — blokováno chybějícím
  dumpem základního schématu z produkčního Supabase (`drizzle/schema.ts`
  je v repu prázdný; základní schéma žije jen v produkční databázi).
- Ověření dvěma účty — uživatel druhý účet nedá; použijí se syntetické
  testovací účty v testovací DB a živé ověření párem je označené
  jako neověřené.
