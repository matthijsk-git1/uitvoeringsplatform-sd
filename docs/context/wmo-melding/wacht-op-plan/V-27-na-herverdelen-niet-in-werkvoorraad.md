# GC-101: Na herverdelen staat de melding niet meer in de werkvoorraad van de vorige consulent

- Regel: R-010 (herverdelen en overdragen), voorlopig; R-003, R-005
- Bron: toegang loopt alleen via de toewijzing; lid zijn van het team geeft geen toegang: T3,
  ADR-0015, ADR-0020 [F]. De werkvoorraad toont de meldingen die aan de consulent zijn toegewezen:
  ADR-0015, R-003 [P]. Herverdelen werkt meteen: R-010, C-R05 [P]. Audit per getoonde melding:
  R-005, ADR-0015 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] de eindtoestand van GC-044. Gemeente Vlietdorp, team `T-V1`. Melding `M-1` van
  persoon `P-1` ligt bij `T-V1`, met status `in behandeling`, en is door `TL-1` herverdeeld van
  `C-15` naar `C-20`, met reden `te hoge belasting`. `C-15` blijft consulent in `T-V1`. Aan `C-15`
  is verder alleen melding `M-2` van persoon `P-2` toegewezen, met status `in behandeling`.
  `C-15` bekijkt de eigen werkvoorraad.
- Verwacht:
  - de werkvoorraad van `C-15` noemt `M-2` en niet `M-1`;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling `raadplegen`,
    objecttype `melding`, object `M-2`, actor `C-15`, doel `onderzoek`;
  - er komt geen regel bij met object `M-1`.
- Toelichting:
  - GC-049 toetst dat `C-15` `M-1` niet meer kan inzien; deze case de werkvoorraad.
  - Gebouwd [F]: `WerkvoorraadBekijken` (`werkvoorraad-bekijken.ts`) leest alleen de meldingen
    die nu aan de consulent zijn toegewezen. De werkvoorraad na een herverdeling is
    getoetst in `herverdelen.voorbeeldcasussen.test.ts`, met het GC-nummer vooraan.
  - Scenario: "Na herverdelen staat de melding niet meer in de werkvoorraad van de vorige
    consulent" in `tests/specificaties/herverdelen-aanvulling.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
