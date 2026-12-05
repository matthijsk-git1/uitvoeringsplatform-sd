# V-8: Een teamleider kan het werk in een ander team niet overdragen

- Regel: R-010 (herverdelen en overdragen), voorlopig; R-022
- Bron: alleen de teamleider van het team waar het werk ligt, draagt over: R-010 [P]. Teamleider
  van een team ben je met de rol in het token én een lidmaatschap als teamleider in dát team:
  R-022, T5 in `besluiten-teamleider.md` [P]. "Je mag dit niet" is `404`:
  `besluiten-briefing-c.md`, punt 9, en ADR-0020 [P]. Een weigering schrijft
  `overdragen geweigerd` met objecttype `team`: R-010 en ADR-0027, aanvulling 2026-11-12 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, teams `T-V1` en `T-V2`. `TL-1` heeft de rol `teamleider` in
  het token en is teamleider van `T-V1`, niet van `T-V2`. `C-15` en `C-20` zijn consulent in
  `T-V2`. Melding `M-5` van persoon `P-5` ligt bij `T-V2`, met status `in behandeling`, en is
  toegewezen aan `C-20`. Er is geen taak voor `M-5`. `TL-1` draagt het werk van `C-20` in
  `T-V2` over aan `C-15`, met reden `afwezig`.
- Verwacht:
  - het antwoord is `404`, zonder gegevens van `M-5` of `P-5`;
  - `M-5` is nog toegewezen aan `C-20`, en aan niemand anders, met status `in behandeling`;
  - er is geen taak voor `M-5` en er komt geen toewijzing in de geschiedenis bij;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `overdragen geweigerd`, objecttype `team`, object `T-V2`, actor `TL-1`, doel
    `werk verdelen`.
- Toelichting:
  - `C-15` is ook consulent in `T-V2`, zodat de weigering alleen uit het team van `TL-1` kan
    komen en niet uit het lidmaatschap van de nieuwe consulent.
  - Gebouwd [F]: `WerkOverdragen` (`werk-overdragen.ts`) toetst eerst of de actor teamleider is
    van het team (`isTeamleiderVanTeam`), vóór de reden en de consulenten. Getoetst in
    `application/herverdelen.test.ts` ("overdragen door een teamleider van een ander team: 404
    met een auditregel op het team"); die unittest kan bij het overnemen het nummer van deze
    case krijgen.
  - Een teamleider van een andere gemeente krijgt ook `404` (`herverdelen.integratie.test.ts`);
    deze case toetst dat niet.
  - Scenario: "Een teamleider kan het werk in een ander team niet overdragen" in
    `docs/ontwerp/concept-specificaties/overdragen.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
