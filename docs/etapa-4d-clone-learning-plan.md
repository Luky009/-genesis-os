# Etapa 4D – Clone Learning Engine, první verze (limit 1,5 kreditu)

## Cíl
Uživatel výslovně spustí dávkovou analýzu posledních sdílených zpráv společného chatu. Výsledkem je AI návrh poznatků, které si může soukromě uložit do své paměti; jeho klon perspektivy (existující self-perspective clone) je pak používá jako kontext. Žádné učení na pozadí, žádný klon druhého partnera.

## Co uživatel uvidí
- V Nastavení nový přepínač „Učení klonu ze společného chatu“ (výchozí vypnuto), u každého partnera zvlášť.
- Na stránce Intelligence karta „Naučit z chatu“: stav souhlasů obou (jen ano/ne, bez detailů), tlačítko „Analyzovat posledních 50 sdílených zpráv“.
- Návrh poznatků označený „AI návrh – simulace perspektivy, ne výpověď ani souhlas člověka“. Každý poznatek: typ (fakt / preference / interpretace / emoce / rozpor), jistota, autor zprávy, datum, odkaz na zprávy. Uložení jen výslovně, po jednom nebo vybrané.
- Uložené poznatky v Memory jako samostatný zdroj „Poznatky ze společného chatu“, oddělený od surové historie; oprava = existující verzovaná oprava, odstranění = smazání vlastního poznatku.

## Pravidla
- Učení proběhne jen pokud OBA členové mají accepted + ai + nový clone_learning. Jinak server vrátí blokaci bez volání modelu a nic nečte.
- Vstup: pouze entries kind='message', shared=true, couple_id volajícího (čteno přes RLS). Nikdy soukromé entries, memory ani intelligence_runs partnera.
- Poznatky ukládá jen volající a vidí je jen on (owner-only, visibility 'private'); druhý partner ani jeho klon k nim nemá přístup.
- Interpretace/emoce vždy certainty 'unverified', nikdy jako fakt. Rozpory se ukládají jako samostatné záznamy se stejným conflict_key vedle sebe, nic se nepřepisuje.
- Odvolání souhlasu kterýmkoli členem: další učení blokováno okamžitě; již uložené poznatky zůstávají soukromé vlastníkovi a lze je smazat (nevymazávám automaticky – viz otázka níže).
- Redakce e-mailů/telefonů a krizová pojistka stejně jako stávající Intelligence. Audit jen metadata (počet zpráv, počet poznatků).

## Technické detaily
Využití existující architektury, žádná duplicitní tabulka:
- Migrace `drizzle/migrations/0010_clone_learning.sql` (aditivní):
  - `consents.clone_learning boolean not null default false` (+ zahrnutí do consent_history a audit klíčů – úprava trigger funkcí).
  - `memory_records.source_entry_ids uuid[] not null default '{}'` pro odkazy na zprávy.
  - Ověřit a případně rozšířit CHECK u `memory_records.claim_type` o preference/emotion/contradiction a u `memory_sources.source_kind` o 'shared_chat_learning' (nejdřív přečíst constrainty; stav zatím neověřen).
  - RPC `genesis_save_chat_insights(source_uuid, insights jsonb)` SECURITY DEFINER, search_path '': znovu ověří souhlasy obou, že každé entry id je sdílená zpráva páru volajícího, typ/jistotu (interpretace/emoce vynuceně unverified), vloží memory_source + records pro auth.uid(). Execute jen authenticated.
  - Doplnit exportní seznam v Nastavení o nový sloupec; genesis_delete_data už maže memory_* vlastníka.
- `src/lib/genesis/clone-learning.ts`: čisté funkce (kontrola souhlasů obou, výběr zpráv, schéma výstupu, sanitizace, vynucení unverified).
- `src/lib/genesis/clone-learning.functions.ts`: createServerFn + requireSupabaseAuth; volá Lovable AI Gateway (stávající klient v `src/lib/genesis/ai`); nic neukládá.
- UI: karta v `src/components/genesis/intelligence.tsx`, přepínač ve views.tsx (Nastavení).
- Klon: existující runIntelligence pro clone už čte vlastní memory_records volajícího – poznatky se tím zapojí bez další logiky.

## Testy
- Vitest `src/test/clone-learning.test.ts`: blokace když jednomu chybí ai/clone_learning; jen shared zprávy; interpretace/emoce nikdy 'verified'; rozpory zachovány obě; redakce.
- Lokální PostgreSQL `tests/db/local/clone_learning.sql`: dvě syntetické identity + outsider; RPC odmítne při vypnutém souhlasu partnera; odmítne soukromou/cizí entry id; partner nevidí poznatky vlastníka; oprava vytvoří revizi, originál beze změny; dva rozporné záznamy koexistují.
- Build, celý Vitest, všechny lokální DB sady.

## Rizika
- Migrace jde do sdílené Cloud DB (preview = produkce); aplikuji ji až po vašem výslovném schválení, kód do té doby zůstane neaktivní.
- Náklady AI volání jsou per kliknutí; limit 50 zpráv drží cenu nízko.
- Model může chybně přiřadit autora – autor se bere z entries.owner_id, ne od modelu.

## Odhad
Kód + testy ~1,1 kreditu, aplikace migrace ~0,2, rezerva 0,2 → ~1,5. Pokud by hrozilo překročení, menší rozsah: bez nového přepínače (učení podmíněno jen accepted+ai obou) a bez UI výběru jednotlivých poznatků (uložit vše / nic).

## Otázka k potvrzení
Při odvolání souhlasu partnera: ponechat již uložené poznatky vlastníkovi (návrh), nebo je automaticky smazat?