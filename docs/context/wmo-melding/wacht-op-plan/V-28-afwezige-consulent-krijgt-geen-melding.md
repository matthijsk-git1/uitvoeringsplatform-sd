# V-28: Een afwezige consulent krijgt geen melding, ook niet met de laagste caseload

- Regel: C-R02 (verdelen op caseload), R-009, voorlopig
- Bron: alleen consulenten in het team die op de peildatum niet afwezig zijn, doen mee: R-009, T3
  [P]. Caseload: het aantal toegewezen meldingen in het team dat niet `afgerond` is; de laagste
  wint: C-R02 (`besluiten-briefing-c.md`, punt 2) [P]. Verdeelregel en versie vastleggen: C-R04
  [P]. Auditregel met doel: R-005, ADR-0024 [F]; namen van handelingen:
  `besluiten-briefing-c.md`, punt 11 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Heuvelstad, team `T-H1` met verdeelregel `VR-H1`, versie 1, op
  caseload. Melding `M-1` van persoon `P-1` ligt bij `T-H1`, met status `nieuw` en nog geen
  consulent. `C-15` en `C-20` zijn consulent in `T-H1`. `C-15` is afwezig van 2026-11-16
  (maandag) tot en met 2026-11-20 (vrijdag); `C-20` is beschikbaar. In `T-H1` liggen verder
  alleen deze meldingen:
  - `M-2`, status `in behandeling`, toegewezen aan `C-20`;
  - `M-3`, status `nieuw`, toegewezen aan `C-20`.

  Op de peildatum voert het systeem `VR-H1`, versie 1, één keer uit voor `M-1`.
- Verwacht:
  - `M-1` is toegewezen aan `C-20`, en aan niemand anders;
  - `M-1` ligt nog bij `T-H1` en heeft nog status `nieuw`;
  - bij de toewijzing staat vastgelegd: verdeelregel `VR-H1`, versie 1;
  - in de audittrail van Heuvelstad komt precies één regel bij: handeling `toewijzen`,
    objecttype `melding`, object `M-1`, actor de systeemactor, doel `werk verdelen`.
- Toelichting:
  - Berekening: `C-15` heeft 0 meldingen en zou winnen, maar is op de peildatum afwezig en doet
    niet mee. `C-20` heeft 2 en is de enige die meedoet.
  - `C-15` heeft bewust de laagste caseload: negeert de software de afwezigheid, dan wint `C-15`
    en faalt de test.
  - GC-042 toetst dat de melding zonder consulent blijft als niemand beschikbaar is; deze case
    dat een afwezige wordt overgeslagen als er wel iemand is.
  - Wie afwezigheid vastlegt en hoe, is een [Q] in R-009; hier is het een gegeven.
  - Gebouwd [F]: `domain/verdelen.ts` en `MeldingVerdelen` (`melding-verdelen.ts`). Getoetst in
    `domain/verdelen.test.ts` ("wie afwezig is op de peildatum, doet niet mee; is niemand er, dan
    niemand beschikbaar"), met andere gegevens.
  - Scenario: "Een afwezige consulent krijgt geen melding, ook niet met de minste openstaande
    meldingen" in `docs/ontwerp/concept-specificaties/toewijzen-en-verdelen.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
