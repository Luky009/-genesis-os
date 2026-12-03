# Genesis Together — Living Memory
- [x] Zachovat implementaci a bezpečnostní schéma; žádné publikování
- [x] Modernizovat společný vizuál dashboardu, profilů, vzpomínek, importu a chatu
- [x] Soukromý import s metadaty a návrhem sdílení bez automatického sdílení
- [x] Datový inventář ze skutečných vlastních záznamů
- [x] Ověřit testy (6/6), automatické sestavení (build OK) a hlavní import skutečným účtem v prohlížeči

## Shared Relationship Reality + Etapa 3.0
- [x] Soukromý verzovaný import PDF/OCR/JSON a pracovní vztahový kontext bez falešného importu
- [x] Heart Week: potvrzovaná pravidla, individuální účty, dohody, výjimky, odměny, týdenní historie
- [x] Testy logiky a izolace syntetických účtů v lokální databázi
- [x] Ověření obrazovek, navigace, dokumentace a commit
- [x] Prověřit nově přiložené PDF, OCR TXT, historický JSON/Markdown a README; zachovat původní soubory
- [x] Přizpůsobit soukromý import skutečnému balíčku; syntetický průchod pěti soubory a výmaz ověřen
- [x] Skutečný import originálního archivu — 5 souborů, 51 OCR stran + 6 doplňkových parafrází; ověřené otisky, soukromí a zpětné načtení vlastníkem

## Dokončení Etapy 3.0 (audit)
- [x] Pravdivý text souhlasu AI v Nastavení
- [x] Úplný export vlastních dat
- [x] Ověřit genesis_heart_ready (bez enumerace cizích párů)
- [x] Build, testy, izolované DB testy na HEAD; dokumentace

## Etapa 4A — Genesis Infinity
- [x] Sjednotit tokeny, značku, ovládací prvky a vzhled existujících modulů bez změny logiky
- [x] Mobilní shell, přístupná navigace a přehled; lokální ikony a manifest bez offline cache
- [x] Ověřit testy, automatický build, mobilní/desktopové zobrazení a diff; bez publikování (viz docs/etapa-4a-verification.md)

## Etapa 4A — oprava kompozice
- [x] Osobní přehled, kompaktní check-in, Infinity profily a promyšlené moduly bez falešných dat
- [x] Jediné hlavní menu, kompaktní brand header a kvalitní desktop bez administrátorského sidebaru
- [x] Ověřit 360/390/430/1440 px, testy, automatický build a bezpečný diff; dokumentace (docs/infinity-composition-verification.md)

## Infinity — věrná neonová reference
- [x] Neonový symbol Infinity, světelné rámečky a kompaktní karty; bez nových funkcí
- [x] Ověřit malé mobilní okno i 390/430/1440 px, testy, build a bezpečný diff (docs/infinity-neon-verification.md)

## Etapa 4C — realtime chat
- [x] Doorbell migrace (čeká na schválení nasazení), klientský odběr, testy
- [ ] Aplikovat migraci do Cloudu — čeká na výslovné schválení vlastníka

- [x] Etapa 4D Clone Learning v1 kód+testy; [ ] aplikace migrace 0010 čeká na schválení
- [x] Historical Foundation: souhlasy + textová pipeline + testy
- [ ] Nasazení migrací 0010+0011 – čeká na schválení
- [ ] Vizuální ověření 51 stran PDF – další fáze
- [ ] Výtah kompletni_vytah – čeká na nahrání uživatelem
- [ ] 0012 společné reporty + allowlist: napsáno, NEotestováno lokálně (došly kredity)

## Zpřístupnění historických souhlasů
- [x] Nastavení, vlastní změny bez přepsání dalších polí, čekající aktualizace (63 stávajících testů PASS; automatický build OK)
- [ ] Nové UI testy a lokální PostgreSQL 17 testy 0011/0012 — práce zastavena po zjištění překročení rozpočtu; neoznačovat jako ověřené
- [ ] Nasazení 0011/0012 — čeká na samostatné schválení; tento krok cloud nemění

## Historical Foundation ověření 2026-11-30
- [x] 6 nových syntetických consent integračních testů; celý Vitest 69/69 PASS
- [ ] Offline PG17 baseline + 0011/0012 RLS/export/delete testy — blokuje vyčerpání kreditů a chybějící lokální core schema
- [ ] Přesný archivní allowlist + ochrana reportu/exportu a testy — blokuje vyčerpání kreditů
- [ ] Settings navigace a výsledný build — neověřeno po vyčerpání kreditů
- [ ] Cloud 0011/0012 — NESCHVALOVAT zatím; nejprve dokončit bezpečnostní ověření, potom samostatný souhlas

## Historical Foundation bezpečnostní revize 2026-12-03
- [x] Opravit záznam původu OCR SHA-256; PDF hash nadále neznámý a PDF pin nepřidán
- [x] Statické SQL testy archivního allowlistu, RLS, EXECUTE, identity, consent a cleanup hranic
- [ ] Opravit potvrzené mezery raw-text kontroly v pending 0012 — přímá lokální úprava `drizzle/` je v prostředí odepřena; cloudová cesta zakázána
- [ ] PostgreSQL integrační test 0012 — není lokální PG17/server ani offline core baseline; `run.sh` vyžaduje síťový schema dump