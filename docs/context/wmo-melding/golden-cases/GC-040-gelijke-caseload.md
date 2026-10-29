# GC-040: Gelijke caseload in Heuvelstad

- Regel: C-R02 (verdelen op caseload, met beslisregel bij gelijke stand), C-R04;
  voorlopig
- Bron: C-R02 en C-R04 zijn eigen productregel [P]. Teamvoorwaarde: T3 [F].
  Auditregel met doel: R-005, ADR-0024 [F]. Namen van handelingen: K3 in `besluiten-golden-cases-personen.md`, aangevuld
  (`besluiten-briefing-c.md`, punt 11) [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Heuvelstad, team `T-H1`. Melding `M-1` van persoon `P-1` ligt
  bij `T-H1`, met status `nieuw` en nog geen consulent. `C-15` en `C-20` zijn lid van
  `T-H1` en allebei beschikbaar. In `T-H1` liggen verder alleen deze meldingen:
  - `M-2`, status `nieuw`, toegewezen aan `C-15`;
  - `M-3`, status `in behandeling`, toegewezen aan `C-20`;
  - `M-4`, status `afgerond`, toegewezen aan `C-20`.

  De laatste toewijzing aan `C-15` was op 2026-11-12 (donderdag) om 10:00 (`M-2`), die
  aan `C-20` op 2026-11-09 (maandag) om 10:00 (`M-3`).

  Op de peildatum voert het systeem verdeelregel `VR-H1`, versie 1, één keer uit voor
  `M-1`.
- Verwacht:
  - `M-1` is toegewezen aan `C-20`, en aan niemand anders;
  - `M-1` ligt nog bij `T-H1` en heeft nog status `nieuw`;
  - bij de toewijzing staat vastgelegd: verdeelregel `VR-H1`, versie 1;
  - in de audittrail van Heuvelstad komt precies één regel bij: handeling
    `toewijzen`, objecttype `melding`, object `M-1`, actor de systeemactor, doel
    `werk verdelen`.
- Toelichting:
  - Berekening: `C-15` heeft `M-2` = 1. `C-20` heeft `M-3` = 1; `M-4` telt niet mee,
    want die is `afgerond`. Gelijke stand.
  - Bij gelijke stand wint wie het langst geen toewijzing kreeg; daarna het ID als
    tekst [P] (`besluiten-briefing-c.md`, punt 2). De laatste toewijzing aan `C-20`
    (2026-11-09) is ouder dan die aan `C-15` (2026-11-12), dus `C-20`.
  - `C-20` wint bewust tegen de volgorde van het ID in: kiest de software bij gelijke
    stand alleen op ID, dan wint `C-15` en faalt de test.
  - `M-4` ligt bewust bij `C-20`: telt de software `afgerond` toch mee, dan staat
    `C-20` op 2 en wint `C-15`. De test faalt dan, zoals hij moet.
- Opgesteld door / datum: Matthijs / 2026-10-29
