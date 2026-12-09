# GC-117: Een andere consulent ziet de documenten bij een melding van een collega niet

- Regel: R-018 (documenten bij een melding), voorlopig; R-005
- Bron: alleen de consulent aan wie de melding is toegewezen werkt met de documenten; geen toegang
  is `404` met een auditregel: R-018 [P]. Toegang loopt alleen via de toewijzing: T3, ADR-0015,
  ADR-0020 [F]. Doel `onderzoek`: R-005 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling` en is toegewezen aan `C-15`. Bij `M-1` hoort `DOC-1`, soort `offerte`. `C-20` is
  consulent in Vlietdorp, in hetzelfde team, en `M-1` is niet aan `C-20` toegewezen. `C-20` vraagt
  de documenten bij `M-1` op.
- Verwacht:
  - het antwoord is `404`, zonder gegevens van `M-1`, `DOC-1` of `P-1`;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `raadplegen geweigerd`, objecttype `melding`, object `M-1`, actor `C-20`, doel
    `onderzoek`;
  - er komt geen regel bij met object `DOC-1`.
- Toelichting:
  - Zoals GC-049 voor de melding zelf. Lid zijn van hetzelfde team geeft geen toegang.
  - De weigering staat op de melding: zonder toegang hoort `C-20` niet te weten welke
    documenten er zijn.
  - Gebouwd [F]: `documenten-consulent.ts`. Getoetst in `application/documenten.test.ts` ("de
    lijst: per document een auditregel raadplegen; zonder toewijzing 404") en
    `documenten.integratie.test.ts` ("zonder toewijzing 404").
  - Scenario: "Een andere consulent ziet de documenten bij een melding van een collega niet" in
    `tests/specificaties/documenten.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
