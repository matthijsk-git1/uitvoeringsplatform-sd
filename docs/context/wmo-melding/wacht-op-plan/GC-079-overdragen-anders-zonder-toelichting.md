# GC-079: Overdragen met reden "anders" zonder toelichting wordt geweigerd

- Regel: R-010 (herverdelen en overdragen), voorlopig
- Bron: bij reden `anders` is een toelichting verplicht: C-R05 (`besluiten-briefing-c.md`,
  punt 4) en R-010, eigen productregel [P]. Een invoerfout is `422`, met een auditregel:
  `besluiten-briefing-c.md`, punt 9, en R-010 [P]. Objecttype `team` bij overdragen: R-010 en
  ADR-0027, aanvulling 2026-11-12 [P]. Doel `werk verdelen`: `besluiten-briefing-c.md`,
  punt 11 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, team `T-V1`, teamleider `TL-1` van `T-V1`. `C-20` is
  consulent in `T-V1`. Melding `M-1` van persoon `P-1` ligt bij `T-V1`, met status
  `in behandeling`, en is toegewezen aan `C-15`. Er is geen taak voor `M-1`. `TL-1` draagt het
  werk van `C-15` in `T-V1` over aan `C-20`, met reden `anders` en zonder toelichting.
- Verwacht:
  - het antwoord is `422` met reden `toelichting ontbreekt`, zonder gegevens van `M-1` of
    `P-1`;
  - `M-1` is nog toegewezen aan `C-15`, en aan niemand anders, met status `in behandeling`;
  - er is geen taak voor `M-1` en er komt geen toewijzing in de geschiedenis bij;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `overdragen geweigerd`, objecttype `team`, object `T-V1`, actor `TL-1`, doel
    `werk verdelen`.
- Toelichting:
  - GC-044 noemt "reden `anders` met en zonder toelichting" als vervolgcase bij herverdelen.
    Een toelichting van alleen spaties telt als geen toelichting.
  - Gebouwd [F]: `toetsReden` (`domain/herverdelen.ts`), gedeeld door herverdelen en
    overdragen. Getoetst in `domain/herverdelen.test.ts` ("anders vraagt een toelichting") en
    voor herverdelen in `werkvoorraad.controller.test.ts`; voor overdragen in
    `werk-overdragen.voorbeeldcasussen.test.ts`, met het GC-nummer vooraan.
  - Scenario: "Met de reden "anders" is bij overdragen een toelichting nodig" in
    `tests/specificaties/overdragen.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
