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
  _Aanvulling (2026-11-13): een verzoek met de verkeerde vorm is geen weigering op een melding. Dat is
  400 zonder auditregel; zie de aanvulling van 2026-11-13 hieronder._
  _Aanvulling (2026-11-13): ook een tweede verzoek dat tegelijk met het eerste binnenkomt, moet zo
  geweigerd worden, met een auditregel; nu geeft het 500 zonder auditregel. Hoe: ADR-0033 (voorgesteld)._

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

## Aanvulling (2026-11-13, Matthijs): een vormfout geeft 400 zonder auditregel

Aanleiding: dreigingsmodel verdelen, R3 en actie W2. Het besluit zegt "elke weigering op een melding is 404
met een auditregel". Maar een verzoek met de verkeerde vorm krijgt al 400 zonder auditregel, vóór de use case.
De vraag was of die 400 toch een auditregel moet krijgen.

Besluit van de eigenaar (2026-11-13):

- [F] Een vormfout aan de grens is 400 **zonder** auditregel. Een vormfout is wat Zod in de controller
  weigert: een onbekend veld, een te lang veld, een verkeerd type, een ID of peildatum van de verkeerde vorm.
  Ook kapotte JSON en een te grote body vallen eronder (400 en 413, vóór de controller).
- [F] Bij een vormfout zoekt de API geen melding, team of persoon op. Het antwoord hangt niet af van of de
  melding bestaat, of van wat je mag. Er lekt dus niets: 400 zegt niets over de melding.
- [F] Een auditregel per kapot verzoek zou iedereen met een token de audit laten volschrijven (dreiging D,
  onbereikbaar maken). Daarom niet.
- [F] Een fout in de inhoud blijft 422 met een auditregel (besluiten-briefing-c.md punt 9). Voorbeelden: een
  reden die niet in de lijst staat, `naar` buiten het team, een leeg onderwerp. Dat toetst de use case, na
  de toegang; zonder toegang is het 404 met een auditregel.
- [A] Wie probeert met kapotte verzoeken, staat niet in de audit. Een teller of log zonder persoonsgegevens
  hoort bij R3 (dreigingsmodel verdelen; ook R3 en M7 in `docs/dreigingsmodel/werkvoorraad.md`). Dat bouwen we
  nu niet.
- Geen wijziging in de code.

Waar de API nu 400 geeft zonder auditregel [F] (stand 2026-11-13, `apps/api/src/`):

- **Vorm van de body (Zod, `.strict()` of `z.strictObject`, met een maximale lengte):**
  - `wmo-melding/adapters/http/werkvoorraad.controller.ts` r48-52 (`leesBody`): herverdelen (r189) en
    overdragen (r211).
  - `wmo-melding/adapters/http/verslag.controller.ts`: het concept bijwerken (r63-64), een correctie verwerken
    (r104-105) en niet overnemen (r125-126).
  - `wmo-melding/adapters/http/documenten.controller.ts` r269-270: een document toevoegen, ook bij inhoud die
    geen base64 is.
  - `wmo-melding/adapters/http/contactmoment.controller.ts` r38-39: een contactmoment vastleggen.
  - `wmo-melding/adapters/http/portaal.controller.ts`: melden (`leesMelding`, r105-107), reageren (r224-225),
    correctie vragen (r244-245), het persoonlijk plan (r320-321) en de kennisgeving instellen (r374-375).
- **Vorm van een ID in de URL (`^[A-Za-z0-9-]{1,64}$`):**
  - `werkvoorraad.controller.ts` r80-84 (`leesMeldingId`): melding inzien (r148), oppakken (r165),
    herverdelen (r188) en het team bij overdragen (r210). Dezelfde functie in `verslag.controller.ts` (r47,
    r62, r80, r102-103, r123-124), `documenten.controller.ts` (r268, r285, r302-303, r320-321) en
    `contactmoment.controller.ts` (r57, registreren als melding).
  - `portaal.controller.ts` met een eigen `meldingIdSchema` (r82): één melding (r189-190), het verslag
    (r203-204), reageren (r222-223), correctie vragen (r242-243), één correctieverzoek (r261-263), de
    documenten (r278-279), één document (r296-298), het persoonlijk plan (r318-319) en één bericht (r347-348).
- **Vorm van de query `peildatum`:** `werkvoorraad.controller.ts` r86-95 (`leesPeildatum`, ook een datum die
  niet bestaat, zoals 30 februari): de werkvoorraad (r119), de teamwerkvoorraad (r133) en melding inzien
  (r150).
- **Kapotte JSON of een te grote body, vóór de controller:** de parser van NestJS (400 of 413), en op de twee
  routes met een grote body `grote-json.ts` (r58-66; 413 en 400).

Op routes met `@ToegangInUseCase()` komt een vormfout vóór de toets op rol en toewijzing: ook een
medewerker zonder de juiste rol krijgt dan 400, geen 404. Op routes met `@Rollen(...)` weigert de guard een
verkeerde rol eerst (403). Kapotte JSON weigert de parser zelfs vóór de tokencontrole. In geen van die
gevallen is een melding opgezocht. [F]

Getest [F]:

- `wmo-melding/adapters/http/werkvoorraad.controller.test.ts` (nieuw): herverdelen en overdragen met de echte
  use cases in het geheugen. Een onbekend veld, een te lang veld, geen object en een ID van de verkeerde vorm:
  400 en geen auditregel. Een fout in de inhoud: 422 en één auditregel `herverdelen geweigerd` of
  `overdragen geweigerd`.
- `wmo-melding/herverdelen.integratie.test.ts`: de 400 bij herverdelen en overdragen schrijft geen auditregel
  (aangevuld); de 422 met een auditregel stond er al.
- `wmo-melding/verslag.integratie.test.ts` ("een invoerfout: 422, ... een auditregel; een onbekend veld:
  400"): toetste al beide kanten, want na de 422 en de 400 staat er precies één regel op de melding.
- `wmo-melding/application/herverdelen.test.ts` (GC-045): 422 met precies één auditregel.
- 400 zonder te toetsen op de audit: `werkvoorraad.integratie.test.ts` (ID, peildatum),
  `teamwerkvoorraad.integratie.test.ts` (peildatum), `documenten.integratie.test.ts` (base64) en
  `portaal.controller.test.ts` (body en ID, met nep-use-cases).
