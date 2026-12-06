# V-WZ4: Het verslag en een document staan in de lijst, ook van vóór het scherm (concept)

- Regel: R-024 (voorstel, WZ12); R-014 (verstrekken), R-018 (documenten)
- Bron: B-019 dictum 1 (ook voor verwerkingen van vóór het verzoek) en dictum 2 [F]; "vastgelegd" en de afleiding via
  het verslag en het document: eigen productregel [P] (WZ3 B, WZ8 A); ADR-0036 (voorgesteld).
- Peildatum: 2026-11-25 (woensdag)
- Gegeven: zoals V-WZ1. Kees heeft ingestemd met berichten via het portaal. Daarna, allemaal vóór het scherm bestond,
  krijgt de audittrail van Vlietdorp op 2026-11-19 (donderdag) precies deze regels van C-15, alle met doel `onderzoek`:
  `toevoegen` op document D-1 (soort `offerte`, bij M-1), `verslag bijwerken` op verslag V-1 (van M-1) en `verstrekken`
  op V-1. Op 2026-11-25 opent Kees "Wie heeft mijn gegevens bekeken?".
- Verwacht:
  1. Kees ziet "19 november 2026 · Consulent Wmo · vastgelegd, 3 keer · het onderzoek naar uw situatie · bij de melding
     van 2 november 2026", boven de regels van V-WZ1. [F] B-019 dictum 1 en 2; [P] WZ2 C, WZ3 B
  2. De lijst zegt niet welk document of wat er in het verslag staat. [P] R-024
- Toelichting:
  - Concept, opgesteld door de agent van spoor 10 voor de eigenaar. De golden case schrijft Matthijs.
  - De auditregels op `document` en `verslag` noemen de persoon niet. De API vindt ze via `document.melding` en
    `verslag.melding`, en dan de betrokkenheid `cliënt` (ADR-0036, optie A). Daarom zijn ook regels van vóór het
    scherm te tonen, zonder dat de audit verandert.
  - Bij een herstel uit een back-up van vóór 2026-11-19 zijn D-1 en V-1 weg, maar hun auditregels niet; dan verschijnt
    deze regel niet meer (Z9 in `docs/dreigingsmodel/portaal.md`).
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, spoor 10, 2026-12-06)
