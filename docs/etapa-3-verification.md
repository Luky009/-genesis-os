# Shared Relationship Reality 1.0 + Heart Week 1.0

## Implementováno
- Soukromý import originálního PDF (ověření 51 stran), volitelného OCR JSON po stranách a strukturovaných záznamů. SHA-256, dodavatel, autor výpovědi, stránky, typ evidence, jistota, konfliktní klíče, navazující zdrojové verze a číslovaná doplnění. Import nemění přístup Báry.
- Pracovní vztahový kontext je klasifikace evidence, nikoli potvrzení partnera. Mirror/Emotional jej mohou použít při vlastním spuštění; osobní klon jej nepoužívá jako profil. Původní importované texty nelze přepsat.
- Heart Week: individuální zůstatky a neměnná historie, vlastní dohody, dobrovolná evidence nesplnění/odkladu, objektivní výjimky bez puntíku a bez úbytku, verzovaná vysvětlení, tříúrovňový osobní Reward Vault, podmínky odemykání, čerpání/vrácení a týdenní přehledy.
- Oboustranně potvrzená pravidla platí do budoucna; týdny používají pevnou verzi. Každý může pozastavit celý systém vlastní účastí. Žádné převody, automatické tresty, záporné zůstatky či přepis historie.
- Transakční změny s uzamčením účtu/páru a idempotentním klíčem. Přímé zápisy do Heart tabulek nejsou účtům povoleny. Vlastní výsledky zůstávají soukromé.
- Výmaz zachovává partnerovy výsledky, odstraňuje osobní audit/souhlasy a neuchovává anonymizované statistiky. Soukromé soubory se odstraňují přes Storage před chráněným databázovým výmazem.

## Migrace
- `drizzle/migrations/0004_relationship_archive_provenance.sql`
- `drizzle/migrations/0005_heart_week_individual_vault.sql`
- `drizzle/migrations/0006_archive_and_vault_integrity_guards.sql`
- `drizzle/migrations/0007_memory_force_rls.sql`
- `drizzle/migrations/0008_archive_package_supporting_documents.sql` — soukromé Markdown/README artefakty a transakční importní wrapper; původní RPC zůstává kompatibilní

Všechny aplikované; katalog a oprávnění zkontrolovány pouze čtením. Existující data nebyla resetována. Snapshoty, journal a typy jsou automaticky generované.

## Přesný seznam dalších změněných souborů
```text
AGENTS.md
bun.lock
package.json
roadmap.md
src/components/genesis/archive-import.tsx
src/components/genesis/heart-week.tsx
src/components/genesis/memory-engine.tsx
src/components/genesis/shell.tsx
src/components/genesis/views.tsx
src/integrations/supabase/types.ts (generovaný)
src/lib/genesis/archive-storage.server.ts
src/lib/genesis/archive.functions.ts
src/lib/genesis/archive.ts
src/lib/genesis/heart.functions.ts
src/lib/genesis/heart.ts
src/lib/genesis/intelligence.functions.ts
src/lib/genesis/intelligence.ts
src/routeTree.gen.ts (generovaný)
src/routes/_authenticated/heart-week.tsx
src/test/archive.test.ts
src/test/heart-week.test.ts
src/test/memory-engine.test.ts
tests/db/README.md
tests/db/heart_week.sql
tests/db/local/auth_stub.sql
tests/db/local/run.sh
tests/db/local/heart_concurrency.py
docs/etapa-3-verification.md
```

## Ověření
- Po přizpůsobení skutečnému balíčku 31/31 testů aplikace prošlo; automatické sestavení a kontrola typů: `build OK`.
- Foundation, Intelligence a nové Heart/Archive testy prošly v izolovaném lokálním PostgreSQL se syntetickými identitami; všechny testovací řádky po rollbacku nula.
- Dvě souběžná čerpání: stejný klíč odečte jednou; různé odměny nemohou přečerpat společný vlastní zůstatek. Lokální fixture následně kompletně odstraněna.
- Záměrné lokální oslabení izolace test zachytilo. Produkční destruktivní testy neproběhly.
- Dva dočasné syntetické účty v prohlížeči: pozvánka, obě potvrzení, budoucí týden/dohoda, pauza partnera, vlastní odměna a její nepřístupnost partnerovi; všechny záložky a paměť na mobilu bez vodorovného přetečení, bez chyb stránky.
- Syntetické prázdné PDF 51 stran: import s jedním syntetickým záznamem, odkaz na stranu 4, verzovaná oprava, izolace partnera a výmaz souborů/zdroje. Skutečný archiv nebyl použit.
- Nastavení: výmaz syntetického A zachoval odměnu syntetického B; pak byl odstraněn i testovací obsah B.

## Limity a další ruční ověření
Skutečný balíček byl importován 25. 11. 2026 prostřednictvím autentizovaného UI do vlastníka ověřeného email_match session a s existujícím aktivním souhlasem. Nešifrovaný PDF má 51 obrazových stran a 39 281 867 bajtů; OCR TXT má všech 51 jedinečných hlaviček stran. JSON je historický souhrn, nikoli standardní seznam záznamů. Markdown a README byly zachovány samostatně. Žádné originální soubory nebyly zkopírovány do veřejných projektových cest.

Importer přijímá PDF do 40 MiB, původní OCR TXT/JSON, historický/standardní JSON a oba Markdown dokumenty. Zachovává přesné bajty pěti souborů s otisky; odvozená vrstva zahrnuje všech 51 OCR stran a pouze stránkově doloženou chronologii z JSON (6 doplňkových parafrází, nikoli náhradu archivu). Nepřiřazuje autorství, přesné časy ani stránky neozdrojovaným vzorcům. Ty zůstávají v původním dokumentu. Vše je neověřené a pouze vlastníkovi. Rozpory mezi starším project knowledge a novým souhrnem se nepřepisují ani automaticky nerozhodují.

Syntetický browser test po změně importoval PDF stejné velikosti (39 MB), 51 syntetických OCR stran, 1 syntetickou chronologickou parafrázi a oba Markdown dokumenty; ověřil všech 5 artefaktů v UI a následný výmaz. Mobil 390×844 bez přetečení, zavřené menu vizuálně ověřeno, žádné chyby stránky. Následně odstraněna také testovací aplikovaná data. Skutečné soukromé texty nikdy nebyly použity jako testovací data ani poslány modelu.

Lokální Foundation, Intelligence, Heart/Archive a souběžné čerpání byly zopakovány po migraci 0008, včetně uchování doprovodných dokumentů, odmítnutí cizího balíčku a ACL wrapperu. Vše prošlo a všechny řádky fixture byly po rollbacku/cleanup nula. Read-only produkční schema_checks.sql prošel; není důkazem dvouuživatelské izolace.

Skutečný import dokončen jako nový zdroj bez overwrite; před importem nebyl u vlastníka žádný zdroj ani shodný hash. Výsledek: 5 soukromých artefaktů, 57 záznamů (51 OCR-neověřených stran + 6 neověřených doplňkových parafrází), 51 jedinečných OCR stran, 0 neplatných stránkových vazeb, 0 cizích vlastníků a 0 nesoukromých záznamů. Context relationship_working nemění přístup; perspective one_sided nepředstírá Báry potvrzení. Nepotřebuje Báry souhlas pro vlastní import pracovního kontextu. Mechanismus neprovádí automatické OCR ani rozbalení ZIP.

Všech pět artefaktů bylo staženo zpět přes vlastní autentizovanou Storage session a SHA-256 i velikosti odpovídají přesně přílohám. Souborové cesty odpovídají vlastníkovi a zdroji; metadata MIME jsou správná. Originál: `Posledni_chat_original.pdf` 39 281 867 B / application/pdf, OCR: `OCR_prepis_51_stran.txt` 64 973 B / text/plain, JSON: `Genesis_historicka_pamet.json` 6 239 B / application/json, MD: `Genesis_historicka_pamet.md` 8 568 B / text/markdown, README: `README_IMPORT.md` 2 568 B / text/markdown.

RLS ENABLE/FORCE a owner-only SELECT ověřeny katalogem; anonymní import nemá EXECUTE, bucket zůstává private. Browser syntetického ne-vlastníka přečetl 0 řádků zdroje/záznamů/artefaktů a soukromé PDF mu bylo odmítnuto. Nebyl přidán do skutečného páru ani nebylo měněno členství vlastníka: jde o dynamický test ne-vlastníka, nikoli skutečně spárovaného partnera. Partner nemá žádnou výjimku v owner-only politikách. Po návratu k vlastní session originál i pět tlačítek zdrojů znovu viditelné, čekající stav odstraněn; metadata zdroje vizuálně ověřena. Žádná analýza, modelové volání, přepis souboru ani publikace neproběhly.

Počet stran a otisk neprokazují historickou pravost. Přesnost přepisu/citací vyžaduje ruční porovnání s originálem. Importované texty jsou neověřené; OCR výslovně OCR-neověřené.

Skutečný přirozeně uplynulý týden, splnění/výjimky, čerpání/vrácení a Perfect Week ještě nebyly testovány v prohlížeči v reálném čase; stejná serverová pravidla byla testována s lokálními posuny kalendáře. Analýza skutečného historického archivu a její modelový výstup nebyly spuštěny.

Osobní odměny používají bezpečné typy aktivit a vlastní úroveň/cenu/podmínky, nikoli libovolné nátlakové texty. Každá verze odměny je jednorázová; pro další čerpání vytvořte novou verzi. Výsledky obou partnerů nejsou žebříček ani společný profil; každý vidí pouze své.

Storage a databáze netvoří jednu atomickou transakci; soubory se mažou první, databázový krok hlídá jejich absenci a selhání lze bezpečně opakovat. Simulovaný výpadek sítě při částečném výmazu zbývá ručně ověřit. Lokální auth/Storage stubs nemodelují tokeny, e-maily ani souborový HTTP provoz; ten byl samostatně ověřen v prohlížeči.

## Kredity a publikace
Poslední dostupný údaj platformy: pracovní prostor spotřeboval 56,666278506 kreditů, zbývalo 48,40 ze 105. Filtrované náklady projektu nástroj odmítl pro chybějící oprávnění ke správě fakturace. Rozdíl průběžných měření není potvrzená cena tohoto požadavku a nezahrnuje budoucí doúčtování. Přesnou cenu bloku platforma neposkytla. Projekt nebyl publikován.

Commit hlavní implementace: `7415323`; konečný doplňující commit ověření je uveden v závěrečné odpovědi a historii projektu.
## Závěrečné dokončení po auditu (25. 11. 2026)
Základ: HEAD `d8dd96a`; výsledky níže platí pro strom commitu „Dokončení Etapy 3.0“, který tento oddíl obsahuje (změny jsou pouze v souborech uvedených níže).

Opravy:
- Nastavení: text souhlasu AI pravdivě popisuje připojený model (Lovable AI Gateway), výslovné spuštění, podmínku souhlasu `accepted` + `ai`, redakci kontaktů a ukládání jen na žádost.
- Export: zahrnuje všechna vlastní data (položky, paměť, metadata archivu bez binárních souborů, opravy, analýzy, klony, Heart Week týdny/dohody/výsledky/ledger/odměny/čerpání/pauzy/požadavky, vlastní schválení a navržená pravidla, historii souhlasů, audit). Filtrováno na `owner_id`/`author_id`/`user_id`/`created_by` = volající, nad RLS. Stažení v prohlížeči nebylo ručně spuštěno.
- `genesis_heart_ready`: beze změny DB. Volá `genesis_member(pair,who)`, které vyžaduje `who = auth.uid()`; pro cizí `who` nebo cizí pár vrací vždy `false`, takže enumerace není možná. Funkce je nutná pro RLS `heart_rules_read` a `heart_approvals_read` (proto EXECUTE pro authenticated zůstává). Doplněn test: outsider dostane `false` pro (pair,A), (pair,B) i (pair,outsider). Žádná produkční migrace.

Důkazy (spuštěno v tomto běhu):
- `bunx tsgo -b --noEmit` → exit 0.
- `bunx vitest run` → 6 souborů, 31/31 prošlo.
- `PGBIN=<pg17>/bin sh tests/db/local/run.sh` (lokální PostgreSQL 17.12, schéma z produkce jen ke čtení, syntetické identity) → Foundation PASS, rollback 0=0; Intelligence PASS; Heart a archiv PASS včetně nové kontroly enumerace, všechny fixture řádky vráceny.
- `python3 tests/db/local/heart_concurrency.py` → „same-key retry debits once; competing rewards cannot overspend“, fixture vyčištěny.

Ruční test se dvěma reálnými účty: **prominutý uživatelem / neprovedený** (není pass).
Zbytková rizika: lokální auth stub není plné Supabase Auth; export nebyl stažen v prohlížeči; Perfect Week nikdy neproběhl na skutečném kalendářním týdnu.

## Závěrečný ověřovací průchod (25. 11. 2026)
Testovaný strom: HEAD `ad3d5da36dbd35c5015afed6ab3d1522766c80f6` (kód beze změn; tento oddíl je jediná následná změna a SHA commitu s tímto textem je uvedeno v závěrečné odpovědi).
- Produkční build `npx vite build` → exit 0.
- `bunx vitest run` → exit 0; 6 souborů, 31/31 testů.
- `tests/db/local/run.sh` (lokální PostgreSQL 17.12, syntetické identity) → exit 0; Foundation, Intelligence, Heart+archiv PASS, rollback 0=0.
- `tests/db/local/heart_concurrency.py` → exit 0; fixture vyčištěny.
- Export: všechny tabulky a filtry existují v produkčním schématu (`memory_artifacts.owner_id`, `heart_rules.created_by`, `memory_corrections.author_id`, `consent_history.user_id`, `heart_requests/heart_controls.owner_id`, `heart_approvals.user_id`, `audit_events.actor_id`). Každý dotaz má filtr na vlastníka nad RLS, takže sdílené řádky páru (pravidla, pauzy, schválení, opravy partnera) se exportují jen pokud je vytvořil volající.
- Redakce: `redact()` v `src/lib/genesis/intelligence.ts` odstraňuje e-maily a telefony z textu, záznamů i doplnění před voláním modelu; pokryto unit testem. Text souhlasu tedy odpovídá.
- Ruční test dvou reálných účtů: prominutý uživatelem / neprovedený.