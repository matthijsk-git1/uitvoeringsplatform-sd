# V-6: Overdragen aan dezelfde consulent wordt geweigerd

- Regel: R-010 (herverdelen en overdragen), voorlopig
- Bron: `van` gelijk aan `naar` (na het weghalen van spaties) is een invoerfout, en er verandert
  niets: R-010, eigen productregel [P], besluit van de eigenaar (Matthijs, 2026-11-13; T4 en W5
  in `docs/dreigingsmodel/verdelen.md`). Een invoerfout is `422`, met een auditregel:
  `besluiten-briefing-c.md`, punt 9 [P]. Objecttype `team` bij overdragen: ADR-0027, aanvulling
  2026-11-12 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, team `T-V1`, teamleider `TL-1` van `T-V1`. Aan `C-15` zijn
  in `T-V1` deze meldingen toegewezen:
  - `M-1` van `P-1`, status `in behandeling`;
  - `M-2` van `P-2`, status `nieuw`.

  Er zijn geen taken voor deze meldingen. `TL-1` draagt het werk van `C-15` in `T-V1` over aan
  ` C-15 ` (met spaties), met reden `afwezig`.
- Verwacht:
  - het antwoord is `422` met reden `nieuwe consulent is dezelfde als de vorige`, zonder
    gegevens van `M-1`, `M-2` of hun personen;
  - `M-1` en `M-2` zijn nog toegewezen aan `C-15`, met hun status;
  - er is geen taak voor `M-1` of `M-2` en er komt geen toewijzing in de geschiedenis bij;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `overdragen geweigerd`, objecttype `team`, object `T-V1`, actor `TL-1`, doel
    `werk verdelen`;
  - er komt geen regel met handeling `overdragen` bij.
- Toelichting:
  - Zonder deze toets kwam er per melding een toewijzing, een taak en een auditregel bij,
    terwijl er niets veranderde (T4).
  - Gebouwd [F]: `overdrachtAanZelfde` (`domain/herverdelen.ts`) en `WerkOverdragen`
    (`werk-overdragen.ts`). Getoetst in `application/herverdelen.test.ts` ("overdragen met van
    gelijk aan naar: 422, niets gewijzigd, alleen overdragen geweigerd (T4, W5)", met dezelfde
    gegevens als hierboven) en in `herverdelen.integratie.test.ts`. Die unittest kan bij het
    overnemen het nummer van deze case krijgen.
  - Scenario: "Overdragen aan dezelfde consulent kan niet" in
    `docs/ontwerp/concept-specificaties/overdragen.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
