# GC-073: Het verslag en een document staan in de lijst, ook van vóór het scherm

- Regel: R-024; R-014 (verstrekken), R-018 (documenten)
- Bron: B-019 dictum 1 (ook voor verwerkingen van vóór het verzoek) en dictum 2 [F]; "vastgelegd" en de afleiding via
  het verslag en het document: eigen productregel [P] (WZ3 B, WZ8 A; besloten door Matthijs, 2026-12-07); ADR-0036.
- Peildatum: 2026-11-25 (woensdag)
- Gegeven: zoals GC-070. Kees heeft ingestemd met berichten via het portaal. Op 2026-11-19 (donderdag) tussen 09:00
  en 11:00 krijgt de audittrail van Vlietdorp precies deze regels van C-15, alle met doel `onderzoek`: `toevoegen` op
  document D-1 (soort `offerte`, bij M-1), `verslag bijwerken` op verslag V-1 (van M-1) en `verstrekken` op V-1. Op
  2026-11-25 om 15:00 opent Kees "Wie zag mijn gegevens?".
- Verwacht:
  1. De eerste regel die Kees krijgt: 2026-11-19, `consulent`, `vastgelegd`, 3 keer, `het onderzoek naar uw situatie`,
     melding van 2026-11-02. Daaronder de regels van GC-070.
  2. De regel noemt niet welk document het was, en niets uit het verslag.
- Toelichting:
  - De auditregels op `document` en `verslag` noemen de persoon niet. De API vindt ze via de melding van het document
    en van het verslag, en dan de betrokkenheid `cliënt` (ADR-0036, optie A). Daarom zijn ook regels van vóór het
    scherm te tonen, zonder dat de audit verandert.
  - Bij een herstel uit een back-up van vóór 2026-11-19 zijn D-1 en V-1 weg, maar hun auditregels niet; dan verschijnt
    deze regel niet meer (Z9 in `docs/dreigingsmodel/portaal.md`).
- Opgesteld door / datum: Matthijs / 2026-12-07
