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
   - `AI_API_KEY` — stačí samotný OpenRouter klíč (`sk-or-…`, jen free
     modely). Gateway si pak sama dosadí `AI_BASE_URL=https://openrouter.ai/api/v1`,
     režim `chat`, hlavičky `HTTP-Referer`/`X-Title` a bezplatný model
     `google/gemma-4-31b-it:free`; při chybě 404/429/5xx zkusí ještě
     `google/gemma-4-26b-a4b-it:free` a `z-ai/glm-5.3:free` (max 3 pokusy).
     Volitelně lze nastavit `AI_MODEL` (explicitní model má přednost a
     fallback se pak nepoužije), `AI_BASE_URL`, `AI_API_MODE`
     (`chat`/`responses`), `AI_HTTP_REFERER` a `AI_APP_NAME`. Pro přímý
     OpenAI klíč je naopak `AI_MODEL` povinný a výchozí režim je `responses`.
   - `GENESIS_CRON_SECRET` zatím NENÍ potřeba: aplikace žádný cron
     endpoint nemá (`authenticateCronRequest` v
     `src/integrations/supabase/cron-auth.ts` nikdo nevolá a `vercel.json`
     žádný cron nedefinuje). Až cron endpoint vznikne, nastav ve Vercelu
     (Project Settings → Environment Variables, Production) dlouhý náhodný
     secret jako `GENESIS_CRON_SECRET` a endpoint volej s hlavičkou
     `Authorization: Bearer <secret>`; při rotaci může dočasně platit i
     `GENESIS_CRON_SECRET_PREVIOUS`. Pozor: Vercel Cron sám posílá
     `Authorization: Bearer $CRON_SECRET`, takže pro něj by bylo nutné
     názvy sladit.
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
