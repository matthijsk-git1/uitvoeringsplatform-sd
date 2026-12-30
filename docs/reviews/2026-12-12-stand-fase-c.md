# Stand: stap 9, de toewijzing naar de aanbieder (fase C)

- **Datum:** 2026-12-12
- **Plan:** [`plan-stap-8-en-9.md`](../ontwerp/plan-stap-8-en-9.md), fase C, stap C8: "en een stand in `docs/reviews/`"
- **Opgesteld door:** Claude Code, in een cloudcontainer zonder Docker, zonder kubectl en zonder Keycloak. Lokaal
  gedraaid: lint, typecheck, de unittests, de integratietests tegen een eigen postgres, het schermenboek en een droge
  run van Cucumber. De specificaties zelf, `pnpm controle:omgeving` en het cluster draaien alleen in CI.

**Kort:** [F] fase C is gebouwd in acht stappen, C1 tot en met C8, elk een eigen pull request. Na het bekendmaken van
een beschikking maakt de systeemactor `ketenverzender` één toewijzing en zet hij één WMO301 in de uitgaande wachtrij;
een eigen proces biedt het bericht aan een nagebootste keten aan en verwerkt het retourbericht; bij een afkeur of een
uitgebleven retourbericht krijgt de consulent een taak en kan hij de toewijzing opnieuw versturen. Er gaat niets naar
buiten. De specificatie `toewijzing-naar-aanbieder.feature` (13 scenario's) wacht op de goedkeuring van Matthijs.

## Per stap

| Stap | Wat er staat |
| --- | --- |
| C1. XML en XSD | [F] `libxml2-wasm` (ADR-0039); een WMO301 maken en toetsen, een WMO302 lezen; de XSD's van iWmo 3.2 op checksum opgehaald, niet in de repository (`scripts/ci/iwmo-xsd.sh`) |
| C2. Migratie 0032 | [F] De rol `ketenverzender_<gemeente>`, de tabellen `toewijzing_aanbieder`, `uitgaand_bericht`, `verzendpoging` en `retourbericht`, de reeksen voor het toewijzingsnummer en de berichtidentificatie |
| C3. Toewijzen bij het bekendmaken | [F] In de transactie van vaststellen: de toewijzing, het bericht (getoetst tegen de XSD) en de auditregel `toewijzen` met het doel `levering door aanbieder`; "niet via het berichtenverkeer" met een reden; de gesimuleerde BRP met geslacht, voorvoegsel en huisletter |
| C4. De verzender en de nagebootste keten | [F] Het proces `ketenverzender` met hartslag en probe; de nagebootste keten met een aanwijzing per aanvraag (migratie 0033); elke poging en elk retourbericht een rij en een auditregel |
| C5. Termijn, taak en opnieuw versturen | [F] De retourtermijn van drie werkdagen (R-032); de taak `retourbericht` (migratie 0034); `POST /meldingen/:id/taken/:taak/opnieuw-versturen` (R-033); een afgeronde melding met een open taak in de teamwerkvoorraad (optie 6A) |
| C6. De schermen | [F] De kaart "Toewijzing aan de aanbieder" en het veld voor de reden in de werkplek; de knop Opnieuw versturen in Mijn taken; "Verstrekt aan <aanbieder>" in wie zag mijn gegevens |
| C7. Het cluster | [F] Een eigen Deployment met alleen een weg naar postgres; zes netwerkcontroles; de rooktest; de reeksen gaan bij een herstel nooit terug |
| C8. De acceptatielaag | [F] DSL, stappen en drivers voor de 13 scenario's; de verzender naast de specificaties in `pnpm controle:omgeving`; twee scenario's via de browser, elf alleen via de API |

## De specificaties

- [F] Na de goedkeuring staan er 168 scenario's in 20 specificaties in `tests/scenarios.ts`, alle uitgevoerd; 49
  lopen alleen via de API, elk met reden. In `IN_HET_CLUSTER` komen de twee browserscenario's van deze specificatie.
- [F] De concept-cases V-K1 tot en met V-K13 staan in `docs/context/wmo-aanvraag/wacht-op-plan/`; ze zijn nog geen
  golden case.

## Open voor Matthijs

De vragen staan bij de regel of het ADR waar ze horen; hier alleen de lijst.

- [Q] De cliënt in het bericht: de gesimuleerde BRP is uitgebreid voor "eigen naam"; partnernaam en naamgebruik zijn
  niet gebouwd (R-031).
- [Q] Een cliënt zonder BSN of buiten de BRP: het bekendmaken wordt geweigerd met 422 (R-031).
- [Q] De straatnaam is in de XSD hoogstens 24 posities (R-031).
- [Q] Een taak `retourbericht` gaat alleen dicht via opnieuw versturen; is de toewijzing intussen goedgekeurd, dan
  handelt opnieuw versturen de taak af zonder nieuw bericht [P] (R-033, ADR-0038 aanvulling C5).
- [Q] Geen knop Opnieuw versturen bij de zaak zelf, alleen in Mijn taken (ADR-0038 aanvulling C6).
- [P] De teksten op de schermen: "Verstrekt aan <aanbieder>", het label van de reden, de knop met één klik.
- [Q] Na een herstel: toewijzingen van na de back-up zijn weg terwijl de aanbieder ze kan hebben; een bericht zonder
  poging in de back-up gaat opnieuw uit (dreigingsmodel KB-E3; ADR-0038 aanvulling C7).
- [Q] Axe op de taak `retourbericht` en de kaart met de toewijzing is niet gebouwd (ADR-0038 aanvulling C8).
- [A] De nagebootste keten staat in voor Stuf-transport, het knooppunt en de aanbieder; een echte aansluiting vraagt
  een eigen besluit, een regel in het netwerkbeleid en een dreigingsmodel.

## Vervolg (2026-12-20)

- [F] De specificatie is goedgekeurd en fase C staat op main (C1 tot en met C8). Matthijs gaf op 2026-12-20 akkoord op
  een voorstel per open punt van fase B en C: wat vastligt, wat wordt opgelost, wat is uitgesteld en wat op een
  antwoord van buiten wacht, staat in de aanvulling van 2026-12-20 bij ADR-0037 en ADR-0038.
- [F] De concept-cases V-E1 tot en met V-E29 en V-K1 tot en met V-K13 zijn op 2026-12-20 goedgekeurd en staan als GC-129 tot en met
  GC-170 in `docs/context/wmo-aanvraag/golden-cases/`. (Bijgewerkt 2026-12-30, #497 punt 5.)

## Hierna

- [P] Matthijs keurt de specificatie goed en zet haar over; de concept-cases V-K1 tot en met V-K13 gaan dezelfde weg
  als de vorige batch.
