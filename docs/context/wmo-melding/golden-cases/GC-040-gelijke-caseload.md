# GC-040: Gelijke caseload in Heuvelstad

- Regel: C-R02 (verdelen op caseload, met beslisregel bij gelijke stand), C-R04;
  voorlopig
- Bron: C-R02 en C-R04 zijn eigen productregel [P]. Teamvoorwaarde: T3 [F].
  Auditregel met doel: R-005, ADR-0024 [F]. Namen van handelingen: K3 in `besluiten-golden-cases-personen.md`, aangevuld
  (Besluiten, punt 11) [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Heuvelstad, team `T-H1`. Melding `M-1` van persoon `P-1` ligt
  bij `T-H1`, met status `nieuw` en nog geen consulent. `C-15` en `C-20` zijn lid van
  `T-H1` en allebei beschikbaar. In `T-H1` liggen verder alleen deze meldingen:
  - `M-2`, status `nieuw`, toegewezen aan `C-15`;
  - `M-4`, status `afgerond`, toegewezen aan `C-15`;
  - `M-3`, status `in behandeling`, toegewezen aan `C-20`.

  Op de peildatum voert het systeem verdeelregel `VR-H1`, versie 1, één keer uit voor
  `M-1`.
- Verwacht:
  - `M-1` is toegewezen aan `C-15`, en aan niemand anders;
  - `M-1` ligt nog bij `T-H1` en heeft nog status `nieuw`;
  - bij de toewijzing staat vastgelegd: verdeelregel `VR-H1`, versie 1;
  - in de audittrail van Heuvelstad komt precies één regel bij: handeling
    `toewijzen`, objecttype `melding`, object `M-1`, actor de systeemactor, doel
    `werk verdelen`.
- Toelichting:
  - Berekening: `C-15` heeft `M-2` = 1; `M-4` telt niet mee, want die is `afgerond`.
    `C-20` heeft `M-3` = 1. Gelijke stand.
  - Gekozen optie bij open vraag 1 [P]: bij gelijke stand wint het laagste numerieke
    deel van het consulent-ID. 15 < 20, dus `C-15`. Vergelijk het getal, niet de
    tekst: als tekst zou `C-9` ná `C-15` komen.
  - `M-4` ligt bewust bij `C-15`: telt de software `afgerond` toch mee, dan staat
    `C-15` op 2 en wint `C-20`. De test faalt dan, zoals hij moet.
  - Nadeel [P]: bij elke gelijke stand wint dezelfde consulent. Voor de walking
    skeleton gaat voorspelbaarheid voor eerlijkheid; een eerlijker regel staat bij
    Besluiten, punt 2.
- Opgesteld door / datum:
