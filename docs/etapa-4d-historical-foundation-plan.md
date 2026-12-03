# Etapa 4D-H – Historical Foundation Import/Analysis (plán, bez implementace)

Krok 0 (vždy první po schválení): obnovit `.lovable/plan.md` přesně z `a388351` (audit Etapy 3.0), tento plán uložit do `docs/etapa-4d-historical-foundation-plan.md` a ověřit byte-identitu.

## 1. Zdroje a jejich stav
| Zdroj | V Genesis | Čitelné serverem dnes |
|---|---|---|
| Posledni_chat_original.pdf (51 obrazových stran) | ano, privátní artefakt + SHA-256 | NE jako text. Jen bajty; server (Worker) neumí stránky rasterizovat ani číst obraz. Analýza originálu vyžaduje vizuální krok (viz 3B). |
| OCR_prepis_51_stran.txt | ano, artefakt + 51 záznamů (1 na stranu, ocr_unverified) | ano, text v paměti vlastníka |
| Genesis_historicka_pamet.json | ano, artefakt + 6 souhrnných záznamů (paraphrase) | ano |
| Genesis_historicka_pamet.md, README_IMPORT.md | ano, jen artefakty (bez záznamů) | ano přes privátní stažení (text) |
| kompletni_vytah_pripad_Bara_Lukas.pdf | NE. V tomto projektu ani nahraných souborech není dostupný | ne – nutné nahrát a ověřit hash |
| Společný Genesis chat | entries kind='message', shared=true | ano, přes RLS |

Stav 4D (commit 01deaf3): kód + testy hotové, migrace `0010` NEaplikovaná, limit 50 zpráv, jen chat.

## 2. Pravidla souhlasů (dvě oddělené brány)
- Historický archiv = `owner_supplied_historical_archive`, soukromý Lukášovi. Čtení pro jeho analýzu: jeho accepted + ai + clone_learning. Nikdy se nepovažuje za Bářin souhlas, profil ani výpověď; Bářin klon k němu nemá přístup.
- Společný chat = `shared_genesis_chat`: oba accepted + ai + clone_learning, ověřeno před čtením textu, před každým AI voláním a v DB při uložení. Bez souhlasu partnera běh pokračuje jen s archivem a chat označí „nepoužit – chybí souhlas“.
- Odvolání: okamžitě zastaví další dávky; uložené poznatky zůstávají owner-only (vaše pravidlo).

## 3. Architektura pipeline (vše na výslovný klik, bez pozadí)
A) Textová vrstva (bez vize): 51 OCR stran po dávkách 5 stran; 6 souhrnů + MD jako sekundární index; chat stránkovaně po 150 zprávách bez horního limitu (kurzor created_at,id).
B) Vizuální ověření originálu: prohlížeč vlastníka vyrenderuje stránku PDF (pdf.js, jen v paměti, nic se znovu nenahrává) a pošle obrázek serverové funkci → vision model vrátí přepis + čitelnost (legible/partial/illegible) a rozdíly vůči OCR. Nečitelné = nejistota, žádné domýšlení. Dokud stránka neprojde B, poznatek nese „originál vizuálně neověřen“. Před implementací ověřit jedním syntetickým obrázkem, že gateway model přijímá obraz.
C) Map: každá dávka → kandidáti {typ, výrok, citace odkazů}. Reduce: sloučení duplicit podle primárních odkazů (strana PDF/zpráva); OCR/MD/JSON/výtah se připojí jako podpůrné reference, nenásobí váhu; odlišné výroky se neslučují; rozpory vedle sebe.
D) Pokračování: kurzor a kandidáti drženi v prohlížeči; volitelné „uložit rozpracovaný běh“ jako soukromý koncept v intelligence_runs. Zobrazení odhadu volání předem, tlačítko Stop.
E) Uložení: jednotlivě potvrzené poznatky přes rozšířenou RPC; provenience odvozena serverem.

Bezpečnost obsahu: symetrie obou stran, žádné diagnózy ani motivy jako fakt; výroky o sebevraždě = bezpečnostní signál (sensitivity 'safety'), nikdy manipulace; aktuální krizový text → bezpečnostní panel. Redakce e-mailů/telefonů.

## 4. Datový model (úprava dosud neaplikované 0010, aditivní)
- `memory_records.source_refs jsonb default '[]'`: [{kind: pdf_page|ocr_page|summary_record|markdown|secondary_report|message, artifact_id, record_id, entry_id, page, author, at, ocr_uncertain, visual_status}]; `source_entry_ids` zůstává pro chat.
- `memory_records.claim_type` rozšířit (už v 0010); `evidence_kind` + 'visual_transcript'.
- `memory_sources.basis` ('owner_supplied_historical_archive','shared_genesis_chat','mixed'); source_kind + 'historical_foundation'.
- `memory_artifacts.kind` + 'secondary_report' a uvolnění `page_count=51` jen pro tento druh.
- RPC `genesis_save_foundation_insights`: ověří brány dle typu odkazů, že každý odkaz patří vlastníkovi/páru, odvodí autora/čas/stránku; interpretace/emoce/rozpor vždy unverified + low.
- Nová tabulka žádná.

## 5. Soubory
- `drizzle/pending/0010_clone_learning.sql` (rozšířit), `src/lib/genesis/clone-learning.ts` (chunking, dedupe, refs), `clone-learning.functions.ts` (dávkové funkce archiv/chat/vision), `src/components/genesis/clone-learning.tsx` (průběh, Stop, štítky zdrojů), `src/lib/genesis/archive.ts`+`archive.functions.ts` (secondary_report, hash duplicita), testy `src/test/clone-learning.test.ts`, `tests/db/clone_learning.sql`, AGENTS.md, roadmap.md.

## 6. Testy (jen syntetická data)
Consent obě brány + revoke uprostřed běhu; RLS partner/outsider; stránkování > 50 zpráv bez ztráty; 51 stran bez díry; dedupe OCR/MD/JSON pod primární ref; odlišné výroky zachovány; OCR nejistota a nečitelná strana; cizí/soukromý odkaz odmítnut; owner-only; export/delete-data; duplicitní hash výtahu odmítnut.

## 7. Odhad a fáze (zbývá ~1 kredit)
- Fáze 1 (~1,0): textová vrstva A + C + E, plný chat, provenience, štítky, testy. Originál výslovně „vizuálně neověřen“.
- Fáze 2 (~0,8): vizuální ověření 51 stran (B).
- Fáze 3 (~0,4): import výtahu po nahrání a ověření hash.
- Plus aplikace migrace po samostatném schválení. AI volání se účtují z kreditů prostoru zvlášť (odhad Fáze 1: ~11 dávek archivu + chat/150 + 1 reduce; Fáze 2: 51 vizuálních volání).

## 8. Rizika
- Sdílená cloud DB: migrace jen po schválení. Plán `.lovable/plan.md` přepisuje plánovací režim – proto krok 0.
- Vision kvalita na screenshotech; nečitelné strany zůstanou nejisté.
- Jednostrannost archivu: riziko zkreslení profilu Báry – štítky a oddělené klony.
- Náklady AI rostou s délkou chatu; zobrazí se předem.

Doporučení: schválit Fázi 1 nyní; Fáze 2 a 3 samostatně.