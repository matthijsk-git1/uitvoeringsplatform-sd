# Bewijsrapport: bijzondere bijstand als derde domein

- **Datum:** 2026-12-27
- **Opdracht en plan:** [`plan-bijzondere-bijstand.md`](../ontwerp/plan-bijzondere-bijstand.md), stap I10
- **Opgesteld door:** Claude Code. Labels: [F] gemeten of in de code na te gaan, [P] voorstel, [A] aanname, [Q] open vraag.
- **Stand:** voorlopig. De schermen voor betalen, het tweede besluit en sluiten (stap 7e) ontbreken nog, en daarmee ook de demo van de hele route.

## Het antwoord

**De regels en de API zijn bewezen, de hele route op het scherm nog niet.** [F] Een aanvraag loopt in de API van het portaal tot een gesloten dossier, met een berekening, een betaling aan een nagebootst financieel
systeem en een tweede besluit. Op het scherm loopt ze tot en met het eerste besluit.

- [F] Van de 29 concept-cases hebben er 28 een geautomatiseerde test. V-I12 heeft er geen: zie "Wat niet bewezen is".
- [F] De Wmo en Jeugd veranderden bijna niet. Er is voor dit domein geen specificatie en geen golden case van een ander domein aangepast.
- **Niet nagelezen:** geen jurist en geen uitkeringsadministrateur heeft de regels bevestigd. Dat moet vóór gebruik met echte gegevens.

## Wanneer de route bewezen is

De acht punten uit het plan, met wat er nu ligt. De tests staan in `apps/api/src/inkomen/`, tenzij er iets anders staat.

| # | Punt | Stand | Bewijs |
| --- | --- | --- | --- |
| 1 | Elke regel heeft een bron, en deskundigen lazen ze na | deels | De bronnen staan in [`regels.md`](../context/inkomen/regels.md). Het nalezen moet nog; de vragen staan in [`open-vragen.md`](../context/inkomen/open-vragen.md) |
| 2 | De inwoner kan het bedrag zelf narekenen | ja | `domain/inkomensbesluit.test.ts` en `BijstandsaanvraagScherm.test.tsx` van het portaal (V-I3). Niet getoetst met inwoners |
| 3 | Een oude berekening blijft gelijk na een andere norm | ja | V-I7: `domain/berekening.test.ts` en `inkomenswerk.integratie.test.ts`. Het commando `narekenen` meldt het als een oude rekenregel iets anders geeft |
| 4 | Drie verschillende mensen, ook buiten de API om | ja | V-I11: `application/betaalroute.test.ts` en `migratie-0100.integratie.test.ts` in `apps/api/src/database/` |
| 5 | Het tweede besluit laat het eerste staan | ja | V-I8 en V-I18: `inkomenswerk.integratie.test.ts`, met drie besluiten op één aanvraag tegen een echte database |
| 6 | Een time-out of een herstel geeft geen tweede betaling | ja | V-I9, V-I10, V-I20 en V-I21: `betaler.integratie.test.ts`. Er wordt geteld aan de kant van het nagebootste systeem |
| 7 | Een Wmo-medewerker ziet niets | ja | V-I14: `application/werkroute.test.ts`, `inkomen-portaal.integratie.test.ts` en een scenario in `bijzondere-bijstand-behandelen.feature` |
| 8 | Het dossier is na de termijn te vernietigen, en eerder niet | deels | V-I15: `domain/bewaring.test.ts` geeft de vroegste dag. Vernietigen zelf is niet gebouwd (ADR-0050) |

De kleinste proeven van [ADR-0047](../adr/0047-besluitenreeks-en-twee-data-bij-een-feit.md), [ADR-0048](../adr/0048-normen-als-gegevens-regels-als-code.md) en
[ADR-0049](../adr/0049-betaalopdracht-en-herstel.md) zijn uitgevoerd. [F]

## Wat het derde domein aan de andere twee veranderde

[F] Geteld over de commits van dit domein:

| Deel | Erbij | Eraf | Wat |
| --- | --- | --- | --- |
| Code van de Wmo in de API | 12 | 6 | teksten van doelen, en één query |
| Code van Jeugd in de API | 12 | 66 | beslistermijn en leeftijd zijn verhuisd naar gedeelde code |
| Eigen code van Inkomen in de API | 13.500 | 1.084 | regels, use cases, opslag en routes |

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
- **Rekenen op een echte klok.** De rekenregels gelden vanaf 1 januari 2027. De specificaties via de API en de browser eindigen daarom in een besluit zonder berekening; het rekenen zit in de andere tests.
- **Gebruik door mensen.** Geen consulent, uitkeringsadministrateur of inwoner heeft hiermee gewerkt.
