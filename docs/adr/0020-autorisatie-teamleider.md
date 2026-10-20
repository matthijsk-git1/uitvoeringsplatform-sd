# ADR-0020: Autorisatie voor de teamleider: teams in de gemeentedatabase, 404 bij elke weigering op een melding

- Status: besloten
- Datum: 2026-10-17
- Beslisser: Matthijs (inhoudelijke besluiten T1 t/m T7 genomen op 2026-10-17, zie
  `docs/context/wmo-melding/besluiten-teamleider.md`)

## Context

Week 3 van het PoC-plan vraagt autorisatie op toewijzing waarbij de teamleider het team ziet.
De rol `teamleider` bestaat in Keycloak (ADR-0014), maar er is geen team in het model, en een
teamleider krijgt 403 op alle meldingroutes (ADR-0015). [F]

Geen bron in het register regelt teams of werkverdeling; het teammodel is een eigen
productregel (besluiten-teamleider, T1 t/m T7) [P]. Dit ADR legt de technische gevolgen vast:
waar teams staan, hoe de autorisatie werkt, en dat elke weigering op een melding voortaan 404
met een auditregel is. Dat laatste wijzigt ADR-0015, waar een verkeerde rol 403 zonder
auditregel geeft. [F]

`security.md` eist autorisatie op rol, relatie en doel, nooit op rol alleen, en een auditregel
bij elke raadpleging [F].

## Opties

### Waar teams en lidmaatschappen staan

#### Optie A: tabellen in de gemeentedatabase
- Voor: per gemeente gescheiden zoals de meldingen (ADR-0003, ADR-0012); een intrekking werkt
  direct; geen afhankelijkheid van Keycloak-groepen, dus een andere OIDC-provider hoeft alleen
  rollen te leveren (ADR-0004). [P]
- Tegen: teams beheren vraagt later een eigen beheerfunctie; nu alleen testgegevens. [P]

#### Optie B: Keycloak-groepen als claim in het token
- Voor: geen tabellen; beheer in de Keycloak-console. [P]
- Tegen: toegang hangt aan een claim die pas met een nieuw token wijzigt; IdP-specifiek; de
  autorisatie zit deels buiten de gemeentedatabase. [P]

### Wat een weigering op een melding teruggeeft

#### Optie A: 404 met auditregel, wat de reden ook is
- Voor: één regel voor elke tak; een latere extra controle (team, doel) kan het verschil tussen
  "bestaat niet" en "mag niet" niet laten uitlekken; elke poging staat in de audittrail. [P]
- Tegen: de rolcontrole voor meldingroutes verhuist van de rollenguard naar de use case; drie
  bestaande integratietests veranderen van 403 naar 404. [F]

#### Optie B: 403 bij een verkeerde rol, 404 bij een ontbrekende relatie (huidige situatie)
- Voor: de rollenguard blijft de enige plek voor rollen. [P]
- Tegen: een verkeerde rol komt niet in de audittrail; twee codes voor één soort weigering. [F]

## Besluit

- Teams en lidmaatschappen staan in de gemeentedatabase (optie A). Een lidmaatschap heeft een
  rol in het team (`consulent` of `teamleider`); iemand kan beide hebben. De medewerker is het
  interne ID uit het token (`sub`).
- Elke melding ligt bij precies één team; de database dwingt dat af. De toewijzing aan een
  consulent blijft de enige grondslag voor toegang tot één melding (ADR-0015 blijft daarin
  gelden).
- De teamwerkvoorraad is een eigen route. Toegang vereist de rol `teamleider` in het token én
  een lidmaatschap met de rol `teamleider` in het team waar de melding ligt. Audit per getoonde
  melding met doel `teamwerkvoorraad bekijken` (sinds ADR-0024 `termijnen bewaken`, R-005). De velden liggen vast en een test bewaakt dat.
- Elke weigering op een melding (inzien, oppakken) is 404 met een auditregel in de eigen
  gemeente, ook bij een verkeerde rol (optie A). Dit vervangt op dat punt ADR-0015. Zonder
  geldig token blijft het 401; de teamwerkvoorraad zonder rol `teamleider` blijft 403.

## Gevolgen

- Positief: de teamleider ziet het werk van het team, niet de inhoud van één melding; het zicht
  volgt het werk, niet de persoon; elke poging op een melding staat in de audittrail.
- Positief: geen nieuwe dependency; alleen een migratie, een use case en een route.
- Negatief: de rolcontrole voor meldingroutes zit niet meer alleen in de rollenguard; die
  routes vragen nu een geauthenticeerde gebruiker en laten de use case beslissen. Een test
  moet bewaken dat geen meldingroute zonder controle open komt te staan. [P]
- Negatief: een auditregel per melding in de teamlijst geeft veel regels bij grote teams [A].
- Negatief: zonder beheerfunctie zijn teams alleen via testgegevens en migraties te wijzigen.
- [Q] Hoe een nieuwe melding bij binnenkomst een team krijgt; na de PoC.
- Omkeerbaarheid: hoog voor de 404-regel (zit in use cases); gemiddeld voor teams in de
  database, want een migratie naar Keycloak-groepen raakt schema, testgegevens en autorisatie.
