# V-26: Herverdelen naar de consulent die de melding al heeft, wordt geweigerd

- Regel: R-010 (herverdelen en overdragen), voorlopig
- Bron: herverdelen naar de consulent die de melding al heeft (na het weghalen van spaties) is een
  invoerfout: `422` met een auditregel `herverdelen geweigerd`, en er verandert niets; een melding
  zonder toewijzing valt er niet onder: R-010, eigen productregel [P], besluit van de eigenaar
  (Matthijs, 2026-11-13; T4 en W5 in `docs/dreigingsmodel/verdelen.md`). Een invoerfout is `422`:
  `besluiten-briefing-c.md`, punt 9 [P]. Doel `werk verdelen`: `besluiten-briefing-c.md`,
  punt 11 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, team `T-V1`, teamleider `TL-1` van `T-V1`. Melding `M-1` van
  persoon `P-1` ligt bij `T-V1`, met status `in behandeling`, en is toegewezen aan `C-15`. Er is
  geen taak voor `M-1`. `TL-1` herverdeelt `M-1` naar ` C-15 ` (met spaties), met reden
  `te hoge belasting`.
- Verwacht:
  - het antwoord is `422` met reden `nieuwe consulent is dezelfde als de huidige`, zonder
    gegevens van `M-1`, `P-1` of `C-15`;
  - `M-1` is nog toegewezen aan `C-15`, ligt nog bij `T-V1` en heeft nog status
    `in behandeling`;
  - er is geen taak voor `M-1` en er komt geen toewijzing in de geschiedenis bij;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `herverdelen geweigerd`, objecttype `melding`, object `M-1`, actor `TL-1`, doel
    `werk verdelen`.
- Toelichting:
  - Zonder deze toets kwam er een toewijzing, een taak en een auditregel `herverdelen` bij,
    terwijl er niets veranderde (T4). GC-044 noemt dit als vervolgcase.
  - Gebouwd [F]: `naarHuidigeConsulent` (`domain/herverdelen.ts`) en `MeldingHerverdelen`
    (`melding-herverdelen.ts`), na het lezen van de melding onder de lock op het team. Getoetst
    in `application/herverdelen.test.ts` ("herverdelen naar de huidige consulent: 422, niets
    gewijzigd, alleen herverdelen geweigerd (T4, W5)", met dezelfde gegevens als hierboven) en
    `herverdelen.integratie.test.ts`. Die unittest kan bij het overnemen het nummer van deze
    case krijgen.
  - Scenario: "Herverdelen naar de consulent die de melding al heeft, kan niet" in
    `docs/ontwerp/concept-specificaties/herverdelen-aanvulling.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
