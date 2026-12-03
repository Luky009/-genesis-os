# Závěrečný READ-ONLY audit — Etapa 3.0 Heart Week 1.0 + historický import

Ověřený HEAD: `d8dd96a6385ef302f44fa8d2f2663d439ca1c50f` (pracovní strom čistý). Během auditu nic nebylo změněno.

## Důkazy získané v tomto auditu (prokázáno nyní)
- Unit/integrační testy aplikace: `bunx vitest run` → 6 souborů, 31/31 prošlo, na aktuálním HEAD.
- Produkční DB (jen čtení): všech 10 tabulek `heart_*` i 4 tabulky `memory_*` mají RLS ENABLED + FORCED.
- Oprávnění u `heart_*`: `authenticated` má jen `r` (SELECT), `anon` nemá nic → zůstatky, schválení a historii nejde přímo přepsat. Zápis jde pouze přes `genesis_heart_action` (EXECUTE jen authenticated/service_role).
- Import: 1 zdroj `chat_pdf`, 5 artefaktů (pdf, ocr, records, history_markdown, readme), každý s page_count 51 a SHA-256 (64 znaků).
- 57 záznamů = 51 OCR (51 různých stránek, rozsah 1–51) + 6 shrnutí (stránky 1–51); 0 záznamů bez stránky; všechny `visibility=private`, `context_role=relationship_working`.
- Tabulka `members` je prázdná → v produkci neexistuje žádný reálný pár; partner nemá k archivu ani teoreticky přístup přes členství.
- Notifikace: v kódu žádné `Notification`/`setInterval`; Nastavení výslovně uvádí „Bez automatických notifikací“.

## Pouze reportováno předchozím agentem (v tomto auditu nespuštěno znovu)
- Izolované DB testy `tests/db/heart_week.sql`, `foundation.sql`, `intelligence.sql` na lokálním PostgreSQL 17 (syntetické A/B/C) a `heart_concurrency.py` (souběžná idempotence, souběžné čerpání). Lokální DB již neexistuje; shodu s HEAD nelze nyní doložit — testy se od té doby měnily (`heart_week.sql` +8/−… v 7415323..HEAD).
- Mutační test RLS (`heart_ledger_read USING(true)` zachycen).
- Browser testy se syntetickými účty: pozvánka/spojení, schválení 1/2 → 2/2, pauza kterýmkoli členem, izolace odměn, mobil 390×844, výmaz A se zachováním dat B.
- Kontrola RLS izolace importu proti syntetickému cizímu účtu.

## Vyžaduje ruční test se dvěma reálnými účty
- Spojení Lukáš × Bára přes pozvánku, oboustranné schválení pravidel, pauza z obou stran, Perfect Week vyhodnocení po skutečném týdnu, Black Dot výjimky, čerpání odměny, mobilní UI na reálných telefonech.
- Ověření, že Bára po spojení nevidí archiv, individuální zůstatky ani odměny Lukáše.

## Nálezy podle severity

### BLOCKER
- Žádný.

### HIGH
- H1 — Izolované DB a souběžné testy nejsou doloženy pro aktuální HEAD (pouze report). Oprava: znovu vytvořit `/tmp/pgtest`, spustit `tests/db/local/run.sh` + `heart_concurrency.py` a zapsat výstup s SHA do `docs/etapa-3-verification.md`.

### MEDIUM
- M1 — Zastaralý text souhlasu AI v `src/components/genesis/views.tsx` (SettingsView): „Model není připojen. Žádné texty se neposílají poskytovateli.“ — od Etapy 2.0 je model připojen. Zavádějící pro souhlas. Oprava: přepsat na pravdivý popis (jen na vyžádání, server-side, redakce kontaktů).
- M2 — Export vlastních dat (`views.tsx`, `exportData`) slibuje „úplný vlastní audit“, ale exportuje jen `entries` a `audit_events`; chybí paměť/archiv, analýzy, klony a Heart Week. Oprava: rozšířit export, nebo upřesnit text.
- M3 — `genesis_heart_ready(pair, who)` má EXECUTE pro `authenticated`; jako pomocná funkce dovoluje dotazovat se na připravenost libovolného páru/uživatele. Nutno ověřit tělo funkce; doporučeno REVOKE EXECUTE (volat jen uvnitř `genesis_heart_action`).

### LOW
- L1 — Tabulky `heart_*` a obě sekvence mají i práva pro platformní roli `sandbox_exec` (ar/rU); nejde o aplikační roli, ale stojí za potvrzení, že ji schema_checks tolerují záměrně.
- L2 — `schema_checks.sql` stále používá textové porovnání definic (dříve známý limit) — může dát falešně pozitivní/negativní výsledek u nových funkcí Heart Week.
- L3 — Dokumentace: rozlišit v `docs/etapa-3-verification.md` sloupce „automaticky / reportováno / ručně“ podle tohoto auditu.

## Doporučený další postup (po schválení)
1. H1: znovu spustit izolované DB a souběžné testy na HEAD.
2. M1–M3: malé opravy textu, exportu a ACL (M3 přes aditivní migraci REVOKE).
3. Aktualizace dokumentace a ruční dvouúčtový test podle `tests/db/MANUAL_TESTS.md`.
Nepublikovat.