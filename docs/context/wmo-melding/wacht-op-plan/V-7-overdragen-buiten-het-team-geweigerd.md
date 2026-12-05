# V-7: Overdragen aan een consulent buiten het team wordt geweigerd

- Regel: R-010 (herverdelen en overdragen), voorlopig
- Bron: alleen naar een consulent in het team: R-010; T3 in `docs/dreigingsmodel/verdelen.md`
  [F]. "Je mag dit niet" is `404`: `besluiten-briefing-c.md`, punt 9, en ADR-0020 [P]. Een
  weigering schrijft `overdragen geweigerd` met objecttype `team`: R-010 en ADR-0027, aanvulling
  2026-11-12 [P]. Geen halve wijziging: `besluiten-briefing-c.md`, punt 12 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, teams `T-V1` en `T-V2`, teamleider `TL-1` van `T-V1`.
  `C-20` is consulent in `T-V2` en heeft geen lidmaatschap in `T-V1`. Melding `M-1` van
  persoon `P-1` ligt bij `T-V1`, met status `in behandeling`, en is toegewezen aan `C-15`. Er is
  geen taak voor `M-1`. `TL-1` draagt het werk van `C-15` in `T-V1` over aan `C-20`, met reden
  `afwezig`.
- Verwacht:
  - het antwoord is `404`, zonder gegevens van `M-1` of `P-1`;
  - `M-1` is nog toegewezen aan `C-15`, en aan niemand anders, met status `in behandeling`;
  - er is geen taak voor `M-1` en er komt geen toewijzing in de geschiedenis bij;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `overdragen geweigerd`, objecttype `team`, object `T-V1`, actor `TL-1`, doel
    `werk verdelen`.
- Toelichting:
  - GC-046 is dezelfde weigering bij herverdelen.
  - Gebouwd [F]: `WerkOverdragen` (`werk-overdragen.ts`) toetst of `naar` een lidmaatschap met
    de rol `consulent` heeft in het team, na de reden en na `van` gelijk aan `naar`; anders
    `TeamNietGevonden`, en de route geeft `404`. Geen unit- of integratietest toetst dit pad
    voor overdragen nu; die komt bij het overnemen van deze case.
  - Scenario: "Overdragen aan een consulent buiten het team kan niet" in
    `docs/ontwerp/concept-specificaties/overdragen.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
