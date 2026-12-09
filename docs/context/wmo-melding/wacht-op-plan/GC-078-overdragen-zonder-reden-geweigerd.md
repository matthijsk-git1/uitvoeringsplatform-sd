# GC-078: Overdragen zonder reden wordt geweigerd

- Regel: R-010 (herverdelen en overdragen), voorlopig
- Bron: reden verplicht: C-R05 (`besluiten-briefing-c.md`, punt 4), eigen productregel [P].
  Een invoerfout is `422`, met een auditregel: `besluiten-briefing-c.md`, punt 9, en R-010 [P].
  Bij overdragen heeft die auditregel objecttype `team`, want er is nog geen melding gekozen:
  R-010 en ADR-0027, aanvulling 2026-11-12 [P]. Doel `werk verdelen`, ook bij een weigering:
  `besluiten-briefing-c.md`, punt 11; Q2 in `besluiten-golden-cases-personen.md` [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, team `T-V1`, teamleider `TL-1` van `T-V1`. `C-20` is
  consulent in `T-V1`. Melding `M-1` van persoon `P-1` ligt bij `T-V1`, met status
  `in behandeling`, en is toegewezen aan `C-15`. Er is geen taak voor `M-1`. `TL-1` draagt het
  werk van `C-15` in `T-V1` over aan `C-20`, zonder reden.
- Verwacht:
  - het antwoord is `422` met reden `reden ontbreekt`, zonder gegevens van `M-1` of `P-1`;
  - `M-1` is nog toegewezen aan `C-15`, en aan niemand anders, met status `in behandeling`;
  - er is geen taak voor `M-1` en er komt geen toewijzing in de geschiedenis bij;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `overdragen geweigerd`, objecttype `team`, object `T-V1`, actor `TL-1`, doel
    `werk verdelen`;
  - er komt geen regel met handeling `overdragen` bij.
- Toelichting:
  - GC-045 is dezelfde weigering bij herverdelen; daar staat de auditregel op de melding.
  - Gebouwd [F]: `toetsReden` (`domain/herverdelen.ts`) en `WerkOverdragen`
    (`werk-overdragen.ts`); de reden staat als vaste waarde naast de zin (ADR-0028, aanvulling
    2026-12-04). In `werkvoorraad.controller.test.ts` toetst "overdragen zonder reden" de `422`
    met de reden, en "een onbekende reden (inhoud)" de auditregel op het team bij een andere
    fout in de reden. Beide bij een ontbrekende reden: `werk-overdragen.voorbeeldcasussen.test.ts`, met het GC-nummer vooraan.
  - Scenario: "Overdragen zonder reden kan niet" in
    `tests/specificaties/overdragen.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
