# Stand: het vervolg in tien sporen, na golf 3

- **Datum:** 2026-12-09
- **Plan:** [`plan-vervolg-in-sporen.md`](../ontwerp/plan-vervolg-in-sporen.md), de regel "[P] Na golf 3 een stand in
  `docs/reviews/`, en dan het plan voor stap 8 en 9"
- **Onderzochte commit:** `af12d8e` (`main` na #433). Uitgangspunt van het plan: `main` na #348.
- **Opgesteld door:** Claude Code, in een cloudcontainer zonder Docker en zonder kubectl. Gelezen uit de repository en
  de pull requests; niets opnieuw gedraaid behalve de dekkingstest van de golden cases (505 tests groen).

**Kort:** [F] alle tien sporen zijn af, op wat op een besluit van Matthijs of een toets van buiten wacht na. Tussen
2026-12-05 en 2026-12-09 zijn #350 tot en met #433 gemerged (zonder Dependabot). Alle 134 scenario's uit de 18
goedgekeurde specificaties zijn uitgevoerd; niets staat meer in `UITGESTELD`, 32 lopen alleen via de API, elk met
reden. In `golden-cases/` staan 126 cases (GC-001 tot en met GC-128, zonder GC-025 en GC-069). De map met
concept-specificaties is leeg op de README na. De volgende grote stap, stap 8 en 9, wacht op de besluiten over
briefing E.

## Per spoor

| Spoor | PR's | Wat er staat |
| --- | --- | --- |
| 1. Drift en het dreigingsmodel van het cluster | #368, #373, #374, #378, #390 | [F] Drift rechtgezet; het lokale cluster met STRIDE in het dreigingsmodel; de client `ander` wordt weer opgeruimd (CLA1); de demo bijgewerkt en doorgelopen met `pnpm lokaal` |
| 2. Fouten en bedrijfsvoering van de API | #356, #361, #364, #366 | [F] 503 met auditregel bij een lock in de zaakopslag (besluit 2); `GET /gereed` en een probe voor de kennisgever (besluit 3); de Node-versie in de distroless-images; de job `cluster` ook bij drivers, stappen en DSL |
| 3. Taken in de werkplek (W7) | #354, #358, #360, #365 | [F] De taak `mogelijke dubbele persoon` bij de zaak (besluit 4); `GET /taken` en het scherm Mijn taken (besluit 5); de consulent handelt een taak `overdracht` af (besluit 6) |
| 4. Briefing E en de bronnen voor stap 8, 9 en 10 | #350, #352, #357, #362 | [F] De wetswijzigingen per 2027-01-01, de bronnen en vragen voor stap 8 (elf) en stap 9 (negen) in `docs/context/wmo-aanvraag/`, de bronnen voor stap 10 en de feestdagen van 2028 |
| 5. Concept-specificaties, daarna de acceptatielaag | #350, #351, #355, #359, #363, #406, #407, #409, #410, #415, #417, #420 tot en met #424, #426, #428, #430, #431 | [F] Acht concept-specificaties en `overdragen.feature`, door Matthijs goedgekeurd en verplaatst; per specificatie de stappen, drivers en `tests/scenarios.ts`. 54 concept-cases voorbereid als GC-075 tot en met GC-128, met een unittest per case |
| 6. Toegankelijkheid en schermenboek | #370, #375, #379, #381, #384 | [F] Meer toestanden van werkplek en portaal in de axe-run; de werkplek bij een fout en een 503 in het schermenboek; de vraag bij wegklikken uit het verslag in de browser |
| 7. Design system en het portaal | #367, #372, #377, #380, #383, #386 | [F] Componenttests per scherm van het portaal; het overzicht van de bouwstenen; Mededeling, Kop en Kaart in het portaal; een eigen tekst bij 503 bij melden; het besluit over Tabel |
| 8. Kleine productregels en de kennisgeving per 2027 | #353, #371, #376, #382, #385, #387, #388, #391, #393 | [F] De kennisgeving vanaf 2027 met de link naar het bericht en soort, betekenis en termijn (besluit 15, a en b); het bericht na registreren als melding (besluit 10, #274); de termijnstatus onderzoek uitgevoerd (besluit 9); 409 bij herverdelen als de melding intussen bij een ander ligt (besluit 11); een bericht bij elke verstrekte versie van het verslag |
| 9. Beheer van teams en medewerkers | #369, #396, #398, #399, #401, #403, #405 | [F] Plan, ADR-0035 en `dreigingsmodel/beheer.md`; de rol `beheerder`, de geschiedenis met trigger (migratie 0026), de rol `teambeheer_<gemeente>` (0027), de routes, het scherm en back-up en herstel |
| 10. Wie zag mijn gegevens (P5) | #389, #395, #397, #402, #404, #408 | [F] Voorstel, R-024 en ADR-0036; `GET /portaal/raadplegingen` (index in migratie 0028) en het scherm in het portaal; GC-070 tot en met GC-074 |

Daarnaast, buiten de sporen: #411, #418 en #427 (zuiniger met GitHub Actions: de poort voor de zware jobs, ADR-0021),
#419 (uitzondering voor libc6 in distroless), #425 (wie zag mijn gegevens in één ronde lezen in de drivers) en #429
(demomeldingen met een neutraal ID).

## De golden cases

- [F] GC-075 tot en met GC-128 staan sinds #432 op naam van Matthijs (2026-12-10) in `golden-cases/`. Ze kwamen uit
  de concepten V-1 tot en met V-45 (spoor 5) en negen concepten van spoor 8; de tabel van V- naar GC-nummer staat in
  [`wacht-op-plan/README.md`](../context/wmo-melding/wacht-op-plan/README.md).
- [F] Nog in `wacht-op-plan/`: GC-069 (wacht op privacy of archief) en de concepten V-KG1, V-KG2 en V-KG5 (wachten op
  de juridische toets van Awb art. 2:10 lid 2, vragen 2 tot en met 5 in ADR-0031). Het gedrag erachter is gebouwd en
  getoetst.
- [Q] In tien goedgekeurde specificaties staat bij scenario's die nu een golden case hebben nog "[Q] geen golden
  case". Die regels zijn alleen-lezen voor een agent; Matthijs past ze aan (lijst in de README van `wacht-op-plan/`).

## Open, en bij wie

| Wat | Bij wie | Waar |
| --- | --- | --- |
| De besluiten over briefing E: elf vragen voor stap 8, negen voor stap 9 | Matthijs | `docs/context/wmo-aanvraag/twijfels-briefing-e.md` en `twijfels-briefing-e-ketenbericht.md`; de besluiten komen in `besluiten-briefing-e.md` |
| Wie toetst de vragen 2 tot en met 5 van ADR-0031 (Awb art. 2:10 lid 2) | Matthijs | Besluit 15 in het plan; daarna V-KG1, V-KG2 en V-KG5 |
| Besluit 14: bestaat GC-025 nog? | Matthijs | R-007 in `regels.md` |
| "[Q] geen golden case" in tien specificaties | Matthijs | `tests/specificaties/` |
| GC-069, V1, VS2, CA2, CA3 en de bewaartermijnen | Privacy officer en archief | `besluiten-briefing-d.md`, `dreigingsmodel/` |
| #270 en #271 (schermlezer en een browser die niet headless draait) | Een mens | De issues |
| De uitzonderingen op de images | Geplande controles | 16 en 30 december |

[A] Veel open issues van vóór 2026-12-05 zijn door de sporen opgelost (bijvoorbeeld #272, #273 en #274), maar staan
nog open: Matthijs liet het afmelden op 2026-12-05 liggen. Dat is niet per issue nagekeken.

## Wat niet nagekeken is

- `pnpm controle`, `pnpm controle:omgeving` en `pnpm cluster:op` zijn hier niet gedraaid (geen Docker, geen kubectl).
  Op `main` zijn de jobs `controles`, `omgeving` en `cluster` de bron; deze stand vertrouwt op hun uitslag bij de
  merges.
- De demo is niet opnieuw doorgelopen na #390.

## Volgende stap

[P] Zodra `besluiten-briefing-e.md` er is: een plan voor stap 8 en 9 (aanvraag, beslistermijn, besluit met
conceptbeschikking en het toewijzingsbericht), met de regels en concept-cases eerst en de nieuwe ADR's als voorstel,
in de vorm van dit plan. Tot dan wordt er niets aan stap 8 en 9 gebouwd.

Bijgewerkt 2026-12-30 (#448 punt 4): Matthijs besloot op 2026-12-09 over briefing E (`besluiten-briefing-e.md`), en ADR-0037 tot en
met ADR-0039 zijn besloten op 2026-12-10. Stap 8 en 9 zijn daarna gebouwd; de stand staat in `2026-12-12-stand-fase-c.md`.
