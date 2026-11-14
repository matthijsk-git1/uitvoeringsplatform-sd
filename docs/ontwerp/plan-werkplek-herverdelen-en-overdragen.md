# Plan: herverdelen en overdragen (T2, T3) in de werkplek, en de route met de leden van een team

- Datum: 2026-11-14
- **Status: besloten** (Matthijs, 2026-11-14: akkoord, beslispunten A tot en met E zoals voorgesteld). ADR-0034 is
  besloten (2026-11-14); de bouw van H1 is gestart.
- Onderzochte commit: `c4eb32d` (`main`)
- Hoort bij `plan-van-aanpak-werkplek-acht-schermen.md` (spoor "Herverdelen", na T1).

## Waarom

De routes voor herverdelen en overdragen bestaan, maar een scherm kan er niets mee: de teamleider moet een
collega kiezen, en geen route geeft de leden van een team. Zonder dit plan blijft in Vlietdorp een melding uit
het portaal bij het team liggen, en loopt de demo alleen in Heuvelstad.

## Wat er al ligt

Alles [F], nagelezen in de genoemde bestanden.

- **Herverdelen** (`POST /meldingen/:id/herverdelen`, `melding-herverdelen.ts`): `naar`, `reden`,
  `toelichting`. Alleen de teamleider van het team waar de melding ligt (R-022), alleen naar een consulent in
  dat team (T3). Reden uit `afwezig`, `uit dienst`, `te hoge belasting`, `anders`; bij `anders` een toelichting
  van hoogstens 500 tekens (R-010). Elke weigering op toegang 404, een invoerfout 422, beide met een auditregel
  `herverdelen geweigerd`. Werkt ook voor een melding zonder toewijzing (unittest `herverdelen.test.ts`).
- **Overdragen** (`POST /teams/:team/overdragen`, `werk-overdragen.ts`): `van`, `naar`, `reden`, `toelichting`;
  alles van `van` in het team wat niet `afgerond` is, alles of niets. Zonder rol teamleider 403 zonder
  auditregel; anders weigeringen met `overdragen geweigerd` op het team (ADR-0027, aanvulling 2026-11-12).
- **Het antwoord** noemt alleen ID's: de melding en de nieuwe consulent, of het team, de consulent en de
  overgedragen meldingen (dreigingsmodel `verdelen.md`, I1).
- **Medewerkers** heten in de database alleen met het interne ID uit het token (`teamlid.medewerker`, T2:
  "nooit de gebruikersnaam"). Namen staan alleen in Keycloak (`firstName`, `lastName` in de realms). Er is
  geen tabel met medewerkers en geen route die leden van een team geeft.
- **De teamwerkvoorraad** geeft per melding `team` en `toegewezenAan` als intern ID (T4); de lo-fi heeft
  daarbij de [Q] "Wordt dat een naam? Dat is een persoonsgegeven van de medewerker."
- **Dreigingsmodel `verdelen.md`, actie W3:** "wie de geschiedenis van toewijzingen leest, met welk doel en
  welke audit" komt bij een scherm voor de teamleider. Dit plan leest die geschiedenis niet.
- **Demo:** in `scripts/lokaal.sh` heeft het standaardteam van Vlietdorp alleen Tara als teamleider, en geen
  consulent. Herverdelen naar wie dan ook weigert daar dus (T3). De melding van Sam komt in dat team.
- **`herverdelen.feature`:** zes scenario's, alle in `ALLEEN_VIA_DE_API` met `TEAMLEIDER_ZONDER_SCHERM`. De
  kopregel zegt "Eerst alleen via de API".

## Beslispunt A: waar komt de naam van een collega vandaan?

Een scherm dat alleen interne ID's toont, laat de teamleider niet kiezen. Er moet een naam bij.

| Optie | Hoe | Voor | Tegen |
| --- | --- | --- | --- |
| A1 | Een tabel `medewerker` (ID, weergavenaam) in de gemeentedatabase; de app-rol leest alleen; gevuld door de testgegevens, `lokaal.sh` en de beheerrol | Zoals teams en lidmaatschappen (T2, ADR-0020): per gemeente gescheiden, geen nieuwe koppeling | Een kopie van wat in Keycloak staat; zonder beheerfunctie alleen via testgegevens bij te werken (net als teams) |
| A2 | De API schrijft de naam uit het token (`name`) bij elk verzoek van een medewerker in die tabel | Altijd de naam uit de identiteitsbron, geen beheer | Een schrijfactie bij elk verzoek; de app-rol krijgt INSERT en UPDATE; wie nog nooit inlogde, heeft geen naam |
| A3 | De API vraagt de namen bij Keycloak op (admin-API) | Geen kopie | Een nieuwe sleutel met beheerrechten in de API, een nieuwe verbinding over een vertrouwensgrens; veel meer dan dit nodig heeft |

**Voorstel: A1** [P]. Het past bij hoe teams nu werken (T2: in de gemeentedatabase, niet in Keycloak), en een
beheerfunctie komt er voor teams en namen tegelijk. Een naam is een persoonsgegeven van de medewerker: elke
raadpleging schrijft een auditregel (zie de route), en alleen de weergavenaam, geen gebruikersnaam of e-mail.

## Beslispunt B: hoe vraagt het scherm de leden op?

| Optie | Route | Voor | Tegen |
| --- | --- | --- | --- |
| B1 | `GET /mijn-teams`: de teams waarvan je teamleider bent, met per team de consulenten | Geen team-ID in de URL, zoals de teamwerkvoorraad (T5); geen pad om naar een ander team te vragen, dus geen 404 die iets verraadt | Eén antwoord met alle teams; bij veel teams groter |
| B2 | `GET /teams/:team/consulenten` | Klein antwoord per team | Een team-ID in de URL; een weigering moet dan 404 met een auditregel zijn, en een team-ID raden wordt een orakel |

**Voorstel: B1** [P].

## De route `GET /mijn-teams` (bij A1 en B1)

- **Wie:** de rol `teamleider` in het token en het doel `werk verdelen` (R-005); zonder rol 403 zonder
  auditregel, zoals de teamwerkvoorraad (T6). Alleen teams met een lidmaatschap als `teamleider` (R-022). Geen
  team: 200 met een lege lijst, geen auditregel (T6).
- **Geeft:** per team `id` en `naam`; per team de leden met de rol `consulent` in dat team, elk met `id` en
  `naam` (de weergavenaam, of leeg als er geen is). Het `id` is nodig voor `naar` en `van` bij herverdelen en
  overdragen. Geen teamleiders, geen afwezigheid, geen aantallen. Een vaste veldenlijst met een test die faalt
  als er een veld bij komt, zoals bij de teamwerkvoorraad (T4).
- **Audit:** één regel `raadplegen` per team in het antwoord, objecttype `team`, doel `werk verdelen`. Namen van
  medewerkers zijn persoonsgegevens; de harde regel geldt dus ook hier.
- **Gemeente:** uit het token, alleen de eigen database (ADR-0012).
- **BFF:** de werkplek zet hem door; de BFF van het portaal niet (alleen `/api/ik` en `/api/portaal/*`).
- **Negatieve tests:**
  - zonder token, met een verlopen of gemanipuleerd token: 401;
  - een inwoner en een consulent zonder de rol teamleider: 403, geen auditregel;
  - een teamleider zonder team: leeg, geen auditregel;
  - Tara (teamleider van Noord, consulent in Zuid) krijgt Noord en niet Zuid;
  - Hanna in Heuvelstad krijgt niets van Vlietdorp;
  - wie alleen teamleider is in een team, staat niet bij de consulenten;
  - een veld erbij laat de test falen;
  - een auditregel per team, met doel en tijdstip.
- **Dreigingsmodel:** `verdelen.md` krijgt een rij voor deze route (I: wie ziet welke collega's; S: rol en
  team), en de tabel `medewerker` bij T1 (alleen lezen door de app-rol).

## Wat we bouwen in de werkplek

**T2: herverdelen, op de teamwerkvoorraad.** Per regel een knop "Herverdelen" (of "Toewijzen" als de melding
aan niemand is toegewezen). Die opent onder de regel een formulier: de consulent (een keuzelijst met de
consulenten van het team van die melding, op naam), de reden, en de toelichting. Bevestigen is één aanroep.

- Geen eigen pagina per melding: die zou de regel opnieuw moeten ophalen, en de teamleider opent geen melding (T4).
- **Het scherm toetst de regel niet zelf** [P]: geen verplichte velden in de browser. De API zegt wat ontbreekt
  (422), het scherm toont dat. Zo staat de regel op één plek (R-010) en schrijft ook een poging zonder reden
  een auditregel.
- Na het herverdelen laadt de lijst opnieuw en zegt het scherm naar wie de melding ging.
- **Namen in de teamwerkvoorraad** (de kolom "Toegewezen aan"): het scherm kan de ID's vertalen met de namen
  uit `/mijn-teams`. Dat is beslispunt C.

**T3: werk overdragen, op `/team/overdragen`.** Met "Werk overdragen" in de kop bij de rol teamleider. Kies het
team (alleen als je er meer hebt), van wie, naar wie (beide uit de consulenten van dat team), de reden en de
toelichting. Bevestigen is één aanroep. Daarna het aantal overgedragen meldingen en hun nummers.

- Eerst laten zien hoeveel meldingen er overgaan, kan niet: geen route geeft dat, en de teamwerkvoorraad
  tellen is rekenwerk in de frontend. De bevestiging zegt "alles wat niet is afgerond" (R-010).

## De scenario's naar de browser

| Scenario | Browser? |
| --- | --- |
| Een teamleider herverdeelt een melding met een reden | ja |
| Herverdelen zonder reden kan niet | ja, als het scherm de regel niet zelf toetst (hierboven) |
| Met de reden "anders" is een toelichting nodig | ja, idem |
| Herverdelen naar een consulent buiten het team kan niet | **nee**: de keuzelijst biedt alleen consulenten van het team |
| Een teamleider kan een melding van een ander team niet herverdelen | **nee**: de teamwerkvoorraad toont geen melding van een ander team |
| Een consulent kan een melding niet herverdelen | **nee**: de werkplek biedt een consulent geen herverdelen |

De drie die achterblijven, krijgen in `ALLEEN_VIA_DE_API` de reden "het scherm biedt deze poging niet aan; de
weigering van de API toetst alleen de API-run". Die reden keurt Matthijs goed. Daarna bestaat
`TEAMLEIDER_ZONDER_SCHERM` niet meer, en past Matthijs de kopregel van `herverdelen.feature` aan.

## Stappen

| Stap | Wat | Afgerond als |
| --- | --- | --- |
| H0 | ADR-0034 (de tabel `medewerker` en `GET /mijn-teams`), PR #231 | Besloten door Matthijs, 2026-11-14 |
| H1 | Migratie (tabel `medewerker`, app-rol alleen lezen), de route met de negatieve tests, de testgegevens en `lokaal.sh` (namen, en Fatima en Daan als consulent in het standaardteam van Vlietdorp), de herstelscripts (LES-0010), het dreigingsmodel. Geen scherm, dus geen schermafdruk | Integratietests groen in `omgeving`; `cluster:oefen-herstel` groen in `cluster` |
| H2 | T2 op de teamwerkvoorraad, de driver `herverdeel`, drie scenario's naar de browser | Scenario's groen in de browserrun; schermafdruk |
| H3 | T3 op `/team/overdragen`, de link in de kop | Componenttests, axe, schermafdruk |

## Zelf zien in Vlietdorp (na H2)

1. Portaal, Vlietdorp, als `sam`: melden.
2. Werkplek, Vlietdorp, als `tara`: de teamwerkvoorraad toont de melding, niet toegewezen. "Toewijzen" aan
   Fatima, met een reden.
3. Werkplek als `fatima`: de melding staat in de werkvoorraad, met een open taak `overdracht`. Verder als in de
   demo van Heuvelstad.

## Beslispunten (besloten door Matthijs, 2026-11-14: alle vijf zoals voorgesteld)

| # | Vraag | Voorstel en besluit |
| --- | --- | --- |
| A | Waar komt de naam van een collega vandaan? | A1: een tabel `medewerker` in de gemeentedatabase, alleen-lezen voor de app |
| B | Hoe vraagt het scherm de leden op? | B1: `GET /mijn-teams`, zonder team-ID in de URL |
| C | Toont de teamwerkvoorraad ook de naam van de toegewezen consulent (de [Q] van de lo-fi)? | Ja, uit `/mijn-teams`, zonder extra veld in de teamwerkvoorraad. Een naam is nodig om te kunnen herverdelen; dezelfde naam in de lijst is geen nieuw doel. Nee is ook goed: dan "toegewezen" en de naam alleen in het formulier |
| D | Het scherm toetst de reden niet zelf, zodat ook een poging zonder reden in de audit komt | Ja |
| E | Demo: Fatima en Daan als consulent in het standaardteam van Vlietdorp, in `lokaal.sh` | Ja; anders kan Tara de melding van Sam aan niemand geven |

## Open punten

- [Q] Afwezigheid in de keuzelijst ("afwezig tot …")? Een afwezige mag (ADR-0027), maar het tonen is een nieuw
  gegeven over de medewerker. Nu niet.
- [Q] Actie W3 van `verdelen.md` (de geschiedenis van toewijzingen lezen): niet in dit plan.

## Aanvulling 2026-11-14: H2 zet twee scenario's naar de browser, niet drie

De besloten tekst hierboven blijft staan. Wat er in H2 (PR #248) anders liep:

- [F] Twee scenario's lopen via de browser: "Herverdelen zonder reden kan niet" en 'Met de reden "anders" is een
  toelichting nodig'.
- [F] "Een teamleider herverdeelt een melding met een reden" staat nog in `ALLEEN_VIA_DE_API`, met de reden
  `TAAK_NOG_NIET_IN_DE_BROWSER` (`tests/scenarios.ts`). Het herverdelen zelf kan via het scherm, maar de stap daarna
  ("heeft Daan een open taak voor de overdracht") leest de taak met "van mij": `takenBij` gooit nog een fout in de
  browserdriver, en de zaak toont niet van wie een taak is. Dat komt met stap 4 van `plan-werkplek-zaak-en-verslag.md`
  (V4). Daarna gaat het scenario naar de browser: één regel in `tests/scenarios.ts`.
- [F] Het geslaagde pad tegen de echte API zit wel in de axe-run (`tests/toegankelijkheid/werkplek/45-teamwerkvoorraad.ts`,
  "toewijzen: toegewezen").
- [P] H2 is dus afgerond met twee scenario's; het derde volgt na V4. Wacht op akkoord van Matthijs: het
  afrondcriterium van H2 in de tabel Stappen is besloten, en blijft tot dan zoals het er staat.

**2026-11-14, avond.** [F] Sinds V4 (PR #251, commit `3d1f811`) loopt ook "Een teamleider herverdeelt een melding
met een reden" via de browser (`tests/scenarios.ts`): drie scenario's van `herverdelen.feature` via de browser. Dat is
het besloten criterium van H2 in de tabel Stappen. Besloten (Matthijs, 2026-11-14): H2 is afgerond, met drie
scenario's via de browser. De [P] hierboven (twee scenario's) is daarmee ingehaald.
