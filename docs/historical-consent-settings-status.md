# Historické souhlasy v Nastavení — 30. 11. 2026

Výchozí HEAD: a622810bc8709dfc476f3e08cb1eab43903c8665.

- FoundationPanel je propojen do SettingsView v consent-only režimu: bez nového spouštění analýz v Nastavení.
- Panel vyžaduje aktuální identitu odpovídající uid a členství v existujícím páru. Změna znovu ověřuje identitu přes getUser, posílá jen jedno změněné pole a filtruje vlastní user_id; RLS je autorita.
- Ověření dostupnosti používá RPC pro stavy a dotazy limit(0) pro obě tabulky společných reportů; chybějící schéma ukáže čekání bez consent tlačítek. Síťové/ostatní chyby nejsou vydávány za chybějící migraci. Obnova každých 30 sekund / při návratu do okna / ručně.
- Po změně se invalidují vlastní Genesis queries, včetně souhlasů a jejich historie. Historie rozlišuje pending/granted/declined/revoked u obou nových polí.
- Původní přepínače již neposílají cached snapshot ani upsert; update vyžaduje existující vlastní consent row.

## Ověření a omezení
- Celý stávající Vitest: 10 souborů, 63/63 testů, exit 0 (30. 11. 2026 13:00 UTC).
- Automatický harness: build OK, poslední kontrolovaný záznam 13:00:28 UTC; manuální build/typecheck se podle pravidel platformy nespouštěl.
- Nové UI testy, skutečný či syntetický browser flow a lokální PG17 testy 0011/0012 NEPROVEDENY. Práce zastavena při zjištění překročení rozpočtu. Bez těchto testů není celé zadání dokončené.
- Žádné cloud dotazy na osobní data, cloud DDL/migrace, zápisy, AI analýzy ani publikování.
- Pending 0011/0012 beze změn; nasazení vyžaduje samostatné schválení pro sdílenou cloud DB, až po zbývajícím ověření.
- Nástroj kreditů během tohoto požadavku nahlásil 2,60 kreditu; údaj není finální a překračuje požadovaný limit 1,5. Přesný konečný účet bude dostupný po ukončení požadavku.