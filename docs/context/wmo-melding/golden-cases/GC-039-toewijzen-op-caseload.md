# GC-039: Toewijzen op caseload in Heuvelstad

- Regel: C-R02 (verdelen op caseload), C-R04 (verdeelregel vastleggen); voorlopig
- Bron: C-R02 en C-R04 zijn eigen productregel [P]. Teamvoorwaarde: T3 [F].
  Auditregel met doel: R-005, ADR-0024 [F]. Namen van handelingen: K3 in `besluiten-golden-cases-personen.md`, aangevuld
  (`besluiten-briefing-c.md`, punt 11) [P]. Dat gemeenten op caseload willen
  verdelen is praktijkwens (I-022, lager vertrouwen), geen bron voor de rekenregel.
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Heuvelstad, team `T-H1`. Melding `M-1` van persoon `P-1` ligt
  bij `T-H1`, met status `nieuw` en nog geen consulent. `C-15` en `C-20` zijn lid van
  `T-H1` en allebei beschikbaar. In `T-H1` liggen verder alleen deze meldingen:
  - `M-2`, status `nieuw`, toegewezen aan `C-15`;
  - `M-3`, status `in behandeling`, toegewezen aan `C-15`;
  - `M-4`, status `in behandeling`, toegewezen aan `C-20`;
  - `M-5`, status `afgerond`, toegewezen aan `C-20`.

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
  - Gekozen optie bij open vraag 1 [P]: caseload is het aantal meldingen in het eigen
    team dat aan de consulent is toegewezen en niet `afgerond` is, geteld vlak vóór
    deze toewijzing. Alleen beschikbare teamleden doen mee. De laagste caseload wint.
  - Berekening: `C-15` heeft `M-2` en `M-3` = 2. `C-20` heeft `M-4` = 1; `M-5` telt
    niet mee, want die is `afgerond`. `M-1` telt nog niet mee, want die is nog niet
    toegewezen. 1 < 2, dus `C-20`.
  - Bewust niet meegewogen [P]: deeltijd, zwaarte van de melding en werk in andere
    teams. Zie `besluiten-briefing-c.md`, punt 2.
  - Gelijke caseload staat in GC-040.
- Opgesteld door / datum: Matthijs / 2026-10-29
