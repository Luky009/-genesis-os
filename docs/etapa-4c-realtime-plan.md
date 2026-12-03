# Genesis Chat — realtime doručení textových zpráv (plán, bez změn)

HEAD: 3d80cfd. Rozsah: jen živé doručení existujících sdílených textových zpráv. Schéma zpráv, AI, přílohy, hlas ani publikování se nemění.

## Důležité omezení prostředí (nutné rozhodnutí)
Lovable Cloud má **jednu databázi pro preview i publikovanou aplikaci**. Migraci proto nelze aplikovat „jen do preview". Protože aplikace není publikovaná, fakticky ji uvidí jen preview — ale jde o změnu té jediné databáze. Aplikace migrace je **samostatný krok vyžadující vaše výslovné schválení**; tento plán ji neprovádí.

## Zvolený přístup: „zvonek" (broadcast bez obsahu), ne postgres_changes na entries
Důvody: `postgres_changes` posílá celé řádky a DELETE události nejdou filtrovat ani nerespektují RLS → riziko úniku. Zvonek posílá pouze prázdný signál „ve vašem prostoru je nová zpráva"; klient si data znovu načte běžným dotazem, kde **RLS zůstává jedinou autoritou**. `entries` se do publikace `supabase_realtime` **nepřidává** (bod 2 zadání tím odpadá jako bezpečnější varianta).

### 1) Migrace 0009_chat_realtime_doorbell.sql (idempotentní, aditivní)
- `CREATE OR REPLACE FUNCTION public.genesis_chat_ring()` — SECURITY DEFINER, `SET search_path=''`; při INSERT/UPDATE/DELETE řádku s `kind='message' AND shared AND couple_id IS NOT NULL` (pro DELETE/UPDATE i starý řádek) zavolá `realtime.send('{}'::jsonb, 'message', 'pair:'||couple_id, true)`. Žádný text, ID ani autor v payloadu.
- `DROP TRIGGER IF EXISTS` + `CREATE TRIGGER genesis_chat_ring AFTER INSERT OR UPDATE OR DELETE ON public.entries FOR EACH ROW`.
- `REVOKE EXECUTE` funkce od public/anon/authenticated.
- Politika SELECT na `realtime.messages` (DROP POLICY IF EXISTS + CREATE): `TO authenticated USING (realtime.topic() LIKE 'pair:%' AND public.genesis_member(substring(realtime.topic() from 6)::uuid, auth.uid()))` — poslouchat smí jen člen páru (private channel).
- Soukromé zprávy (shared=false) zvonek nespouštějí vůbec.

### 2) Klient — src/components/genesis/provider.tsx
- `useEffect` závislý na `[client, pair, user?.id]`: pokud `pair` existuje, `supabase.channel('pair:'+pair, {config:{private:true}}).on('broadcast',{event:'message'}, ring)`.
- `ring` = invalidace `['genesis', userId]` s debounce ~300 ms (dávka událostí → jeden refetch).
- Stav `SUBSCRIBED`: první → refetch jen pokud data starší ~10 s a neprobíhá fetch; každé další (reconnect) → invalidace, protože zmeškané signály se nepřehrávají.
- Cleanup: `supabase.removeChannel(channel)` + zrušení debounce; při odhlášení se kanál zavře spolu s `client.clear()`.
- Duplicity: signál nenese data, render jde z jednoho výsledku dotazu podle `id` → duplicitní události způsobí nanejvýš jeden refetch navíc, nikdy zdvojenou zprávu.
- Před `subscribe` `supabase.realtime.setAuth()` (token uživatele pro private channel).

## Testy (izolovaně, dva syntetičtí uživatelé + outsider)
- `tests/db/chat_realtime.sql` (lokální PostgreSQL se stubem `realtime.send`/`realtime.topic`, abortuje na konci): sdílená zpráva A → přesně 1 signál na `pair:X` s prázdným payloadem; soukromá zpráva → 0 signálů; DELETE/UPDATE → signál bez obsahu; politika: B (člen) čte topic, C (outsider) ne; authenticated nemůže volat funkci přímo.
- Vitest: logika debounce/reconnect jako čistá funkce (`src/lib/genesis/chat-realtime.ts`) — 1 refetch na dávku, refetch po reconnectu, žádný po čerstvém prvním SUBSCRIBED.
- Build + celý test suite.
- Omezení: skutečný Supabase Realtime lokálně nespustíme; end-to-end dva prohlížeče až po schválené aplikaci migrace.

## Soubory
- `drizzle/migrations/0009_chat_realtime_doorbell.sql` (nový, aplikace jen po schválení)
- `src/components/genesis/provider.tsx`
- `src/lib/genesis/chat-realtime.ts` (nový, čistá logika)
- `src/test/chat-realtime.test.ts` (nový)
- `tests/db/chat_realtime.sql`, `tests/db/local/auth_stub.sql` (stub realtime)
- `AGENTS.md` (1 pravidlo), `docs/` krátký záznam

## Odhad kreditů
- Kód + testy + lokální DB: ~2,5–3,5 kr.
- Samostatný krok (po schválení): aplikace migrace + ověření dvěma syntetickými účty v preview ~1 kr. Celkem v rámci 5.

## Zbytková rizika
- Jediná databáze = migrace se týká i budoucí publikované verze.
- Ztracený signál bez reconnectu → zpráva dorazí až při dalším refetchi (fokus okna/navigace).
- Refetch načítá celý balík dat providera (vyšší provoz při rychlé konverzaci); omezeno debounce.
- Zdroj signálu ověřuje existence členství; po odchodu z páru politika okamžitě přestane povolovat poslech.

## Stav implementace (27. 11. 2026)
- Čekající migrace: `drizzle/pending/0009_chat_realtime_doorbell.sql` — NEAPLIKOVÁNA do Lovable Cloud (mimo journal Drizzle; při schválení předat nástroji beze změny).
- Klient: odběr v `provider.tsx`, logika v `src/lib/genesis/chat-realtime.ts`.
- Testy: Vitest 8 souborů / 43 testů PASS; lokální PostgreSQL 17.12 (`tests/db/local/run.sh`): Foundation, Intelligence, Heart+Archive, Chat realtime PASS, fixture řádky odrolovány.
- Neověřeno: skutečný Supabase Realtime a dva prohlížeče (až po aplikaci migrace).