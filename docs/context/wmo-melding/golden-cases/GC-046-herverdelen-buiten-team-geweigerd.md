# GC-046: Herverdelen naar een consulent buiten het team wordt geweigerd

- Regel: T3; C-R05 (herverdelen), voorlopig
- Bron: een consulent moet lid zijn van het team waar de melding ligt: T3 [F]. Een
  weigering is altijd `404`, met een auditregel: R-005, ADR-0024 [F]. Geen
  gedeeltelijke wijziging: eigen productregel [P]. Naam `herverdelen geweigerd` naar het
  patroon van K3; doel van een geweigerde poging: Q2 in
  `besluiten-golden-cases-personen.md` [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, teams `T-V1` en `T-V2`, teamleider `TL-1` van
  `T-V1`. Melding `M-1` van persoon `P-1` ligt bij `T-V1`, met status
  `in behandeling`, en is toegewezen aan `C-15`. `C-20` is beschikbaar en alleen lid
  van `T-V2`. Er is geen taak voor `M-1`. `TL-1` herverdeelt `M-1` naar `C-20` met
  reden `te hoge belasting`.
- Verwacht:
  - het antwoord is `404`;
  - `M-1` is nog toegewezen aan `C-15`, en aan niemand anders;
  - `M-1` ligt nog bij `T-V1` en heeft nog status `in behandeling`;
  - er is geen taak voor `M-1`;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `herverdelen geweigerd`, objecttype `melding`, object `M-1`, actor `TL-1`,
    doel `werk verdelen`;
  - er komt geen regel met handeling `herverdelen` bij.
- Toelichting:
  - Een geldige reden heft T3 niet op. Teamlidmaatschap is hier het enige wat
    ontbreekt: `C-20` zit in dezelfde gemeente en is beschikbaar.
  - Hier is `404` wél op zijn plaats: het antwoord mag niet verraden of `C-20` bestaat
    of in welk team die zit.
  - Werk naar een ander team brengen is een andere handeling (de melding verhuist
    naar `T-V2`). Die valt buiten deze ronde.
- Opgesteld door / datum: Matthijs / 2026-10-29
