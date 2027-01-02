# Bewijsrapport: bijzondere bijstand als derde domein

- **Datum:** 2026-12-27
- **Opdracht en plan:** [`plan-bijzondere-bijstand.md`](../ontwerp/plan-bijzondere-bijstand.md), stap I10
- **Opgesteld door:** Claude Code. Labels: [F] gemeten of in de code na te gaan, [P] voorstel, [A] aanname, [Q] open vraag.
- **Stand:** definitief. Aangevuld op 2026-12-28 met het vernietigen (punt 8 hieronder).
- **Zelf nadoen:** [de demo](../demo/werkplek-en-portaal.md#bijzondere-bijstand-voor-de-eigen-bijdrage-bij-rechtsbijstand-portaal-en-werkplek), met `pnpm lokaal` vanaf 1 januari 2027

## Het antwoord

**Ja, de hele route werkt, van aanvraag tot gesloten dossier, en na de bewaartermijn gaat het dossier weg. Geen deskundige heeft de regels nagelezen.** [F] Een inwoner
vraagt aan in het portaal, een consulent beoordeelt en rekent, een tweede medewerker stelt vast en een derde geeft de betaling vrij. Daarna volgt een
tweede besluit over terugvorderen, en gaat het dossier dicht en vanzelf weer open. Dat is als één verhaal in de browser doorlopen. Het vernietigen kwam er een dag later bij en heeft
eigen tests.

- [F] Van de 32 concept-cases hebben er 31 een geautomatiseerde test. V-I12 heeft er geen: zie "Wat niet bewezen is".
- [F] De Wmo en Jeugd veranderden bijna niet. Er is voor dit domein geen specificatie en geen golden case van een ander domein aangepast.
- **Niet nagelezen:** geen jurist en geen uitkeringsadministrateur heeft de regels bevestigd. Dat moet vóór gebruik met echte gegevens.
- [F] Tijdens het doorlopen klopten alle bedragen en datums. Er kwamen drie fouten in de schermen uit, die hersteld zijn: zie "De route in de browser".

## Wanneer de route bewezen is

De acht punten uit het plan. Zeven zijn bewezen, één deels. De tests staan in `apps/api/src/inkomen/`, tenzij er iets anders staat.

| # | Punt | Stand | Bewijs |
| --- | --- | --- | --- |
| 1 | Elke regel heeft een bron, en deskundigen lazen ze na | deels | De bronnen staan in [`regels.md`](../context/inkomen/regels.md). Het nalezen moet nog; de vragen staan in [`open-vragen.md`](../context/inkomen/open-vragen.md) |
| 2 | De inwoner kan het bedrag zelf narekenen | ja | `domain/inkomensbesluit.test.ts` en `BijstandsaanvraagScherm.test.tsx` van het portaal (V-I3). Niet getoetst met inwoners |
| 3 | Een oude berekening blijft gelijk na een andere norm | ja | V-I7: `domain/berekening.test.ts` en `inkomenswerk.integratie.test.ts`. Het commando `narekenen` meldt het als een oude rekenregel iets anders geeft |
| 4 | Drie verschillende mensen, ook buiten de API om | ja | V-I11: `application/betaalroute.test.ts` en `migratie-0100.integratie.test.ts` in `apps/api/src/database/` |
| 5 | Het tweede besluit laat het eerste staan | ja | V-I8 en V-I18: `inkomenswerk.integratie.test.ts`, met drie besluiten op één aanvraag tegen een echte database |
| 6 | Een time-out of een herstel geeft geen tweede betaling | ja | V-I9, V-I10, V-I20 en V-I21: `betaler.integratie.test.ts`. Er wordt geteld aan de kant van het nagebootste systeem |
| 7 | Een Wmo-medewerker ziet niets | ja | V-I14: `application/werkroute.test.ts`, `inkomen-portaal.integratie.test.ts` en een scenario in `bijzondere-bijstand-behandelen.feature` |
| 8 | Het dossier is na de termijn te vernietigen, en eerder niet | ja | V-I15, V-I31 en V-I32: `domain/bewaring.test.ts`, `application/vernietigen.test.ts`, `vernietigen.integratie.test.ts` en `bijzondere-bijstand-vernietigen.feature`. De hersteloefening in het cluster vernietigt een dossier met een betaling en een document, en het blijft weg na een oudere back-up. Na een terugvordering blijft het dossier voorlopig staan (A2) |

De kleinste proeven van [ADR-0047](../adr/0047-besluitenreeks-en-twee-data-bij-een-feit.md), [ADR-0048](../adr/0048-normen-als-gegevens-regels-als-code.md) en
[ADR-0049](../adr/0049-betaalopdracht-en-herstel.md) zijn uitgevoerd. [F]

## De route in de browser

[F] Doorlopen op 2026-12-27 met Chromium en Playwright, tegen de echte API, de BFF's, het betaalproces en postgres. Keycloak, de objectopslag en het
financiële systeem waren nagebootst, en de klok stond op 2027, omdat de rekenregels pas dan gelden.

| Dag op de klok | Wat er gebeurde | Uitkomst |
| --- | --- | --- |
| 8 februari | Kees vraagt aan, met een inkomen op de norm (V-I1) | beslissen uiterlijk 5 april |
| 8 februari | Beoordelen en rekenen, bij een eigen bijdrage van € 196,00 | Kees draagt niets zelf: € 196,00 |
| 1 maart | Vaststellen en bekendmaken; daarna vrijgeven en betalen | uiterlijk betaald op 12 april |
| 10 mei | De Raad verlaagt de eigen bijdrage naar € 148,00 en betaalt € 48,00 terug (naar V-I8) | hoogstens € 48,00 terug te vorderen |
| 10 mei | Een tweede besluit: terugvorderen. Het eerste blijft staan | Kees ziet beide |
| 10 mei | Dossier sluiten (V-I15) | categorie 8.1, tien jaar, niet vóór 10 mei 2037 |
| 10 mei | De teamleider geeft het gesloten dossier aan een ander; die legt vast dat de toevoeging is ingetrokken | het dossier is vanzelf weer open |

Wat er niet klopte, en nu wel:

- Na het vaststellen bood het overzicht nog aan om stukken te vragen. De API weigerde dat al.
- Bij de beoordeling en de berekening stonden na het vaststellen nog knoppen en een formulier. Ook dat weigerde de API al; nu is het alleen te lezen.
- Wie een dossier overnam en het nog niet had opgepakt, kon een heel formulier invullen en kreeg pas daarna een weigering. Dat staat nu vooraf boven elk tabblad.

Geen van drieën was een fout in een bedrag, een datum of een recht.

## Uitslagen

[F] Gedraaid op 2026-12-27 in een cloudcontainer zonder Docker, op alle stappen samen.

| Wat | Uitslag |
| --- | --- |
| Specificaties via de API, Wmo, Jeugd en bijzondere bijstand samen | 243 van 243, waarvan 12 van bijzondere bijstand |
| Specificaties via de browser | 150 van 150, waarvan 4 van bijzondere bijstand |
| Integratietests tegen een echte postgres | 1171 van 1176 |
| Toegankelijkheid van de werkplek (axe, WCAG A en AA) | geen overtredingen |
| `pnpm controle` | groen |

De vijf integratietests die niet slaagden, vragen een echte Keycloak of Mailpit (inloggen na een blokkade, de beheergebeurtenissen en één mail). Die waren er hier niet; in CI
wel. Zes scenario's over vernietigen bij de Wmo faalden eerst, doordat de lokale objectopslag nog verklaringen van een eerdere proef had, die de verse database niet kende.
Het commando weigert dan (ADR-0041). Met een lege opslag slaagden alle 243 in één run.

**Worden de tests ook rood?** [F] Vijf keer is er met opzet een fout in een kopie van de code gezet. Alle vijf werden gevonden door de unittests van Inkomen:

| Fout | Tests die rood werden | Onder meer |
| --- | --- | --- |
| Wie een nummer kent, mag de aanvraag zien | 25 | V-I14 |
| De draagkracht naar boven afronden | 3 | V-I6 |
| Terugvorderen tot het verschil, ook als er minder terugkwam | 8 | V-I8, V-I18, V-I26 |
| Sluiten kijkt niet of er betaald is | 11 | V-I15, V-I29 |
| Het betaalproces biedt aan zonder eerst na te vragen | 11 | V-I9, V-I10, V-I20 |

## Wat het derde domein aan de andere twee veranderde

[F] Geteld over de commits van dit domein, zonder tests en zonder de nieuwe stijl, die er los van staat:

| Deel | Erbij | Eraf | Wat |
| --- | --- | --- | --- |
| Code van de Wmo in de API | 9 | 0 | teksten van doelen |
| Code van Jeugd in de API | 9 | 60 | beslistermijn en leeftijd zijn verhuisd naar gedeelde code |
| Eigen code van Inkomen in de API | 14.859 | 1.804 | regels, use cases, opslag en routes |
| Eigen schermen in de werkplek | 8.554 | 681 | van werkvoorraad tot aansluiting |
| Eigen schermen in het portaal | 988 | 92 | aanvragen, stukken sturen, het besluit lezen |

- Bij Jeugd was dat nog 476 regels erbij en 1.560 eraf in de code van de Wmo. Wat toen is losgemaakt, was nu zo te gebruiken: personen, toegang, audit, kennisgeving, documenten en de kalender.
- De prijs is dezelfde als bij Jeugd: de zaak, de beoordeling en het besluit zijn eigen code. Er zijn nu drie vormen van besluit (ADR-0047).

## De hypothesen uit het rapport over Jeugd

Van de hypothesen in het [bewijsrapport van Jeugd](2026-12-22-bewijsrapport-jeugd.md) raakt deze route er drie:

| Hypothese | Uitkomst |
| --- | --- |
| Een bedrag heeft een versie van de regels, de invoer en de peildatum nodig | Klopt. Zonder alle drie is V-I7 niet na te rekenen |
| Betalen lijkt op het verzendproces, maar een fout kost geld | Klopt. De opzet is gelijk. Nieuw zijn navragen in plaats van opnieuw sturen, een beslissing van een mens, en stilliggen na een herstel |
| Personen, audit, toegang, berichten en kennisgeving zijn opnieuw te gebruiken | Klopt, zie de telling hierboven |

Niet onderzocht: een uitkering die doorloopt, controle achteraf met een steekproef, en twee partners die samen aanvragen.

## Wat niet bewezen is

- **Een aanvraag buiten het portaal om** (V-I12). Een brief van een advocaat kan nergens in het systeem worden ingevoerd. De route begint bij een alleenstaande die zelf via het portaal aanvraagt (IB2).
- **Een echte betaling.** Het financiële systeem is nagebootst. Of een echt systeem een kenmerk onthoudt en een lijst met opdrachten geeft, is een aanname ([A], ADR-0049).
- **De juridische keuzes.** Wat met [P] in de regels staat, is een voorstel. Het herstellen van een te hoge terugvordering (J19) zit niet in de route.
- **Bewijs van een betaling buiten het systeem** (F8, V-I29). Een uitkeringsadministrateur verklaart dat ze is gedaan; het financiële systeem bevestigt dat niet.
- **Rekenen op een echte klok.** Bewezen sinds 2027-01-02. Tot 1 januari 2027 kon een specificatie niet rekenen, omdat de rekenregels toen nog niet golden. Nu loopt `bijzondere-bijstand-toekennen.feature` bij elke volle run door de hele route, via de API en via de browser: van de aanvraag tot de betaling, een terugvordering, en het sluiten van het dossier. Wat er niet in zit: de verzenddag van een brief verbeteren (V-I33). Dat toetsen de integratietests en de componenttests.
- **De echte omgeving.** Sinds 2027-01-02 loopt de route in CI met de echte Keycloak en de echte objectopslag. In een omgeving buiten CI en de eigen computer is zij niet doorlopen.
- **De keuzes bij het vernietigen.** Een archivaris, een jurist en een privacyfunctionaris hebben de zes keuzes in [ADR-0041](../adr/0041-vernietigen-proces-rollen-en-wat-blijft.md) nog niet bevestigd.
- **Gebruik door mensen.** Geen consulent, uitkeringsadministrateur of inwoner heeft hiermee gewerkt.
