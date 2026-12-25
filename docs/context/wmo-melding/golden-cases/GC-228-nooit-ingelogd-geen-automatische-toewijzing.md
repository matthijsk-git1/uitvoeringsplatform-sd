# GC-228: Een consulent die nog nooit inlogde, krijgt niet automatisch een melding

- Regel: R-009 (C-R02, C-R03)
- Bron: eigen productregel [P], akkoord van Matthijs op 2026-12-24 (ADR-0027, aanvulling 2026-12-24; AUD-018). De Wmo regelt niet hoe een gemeente
  werk verdeelt. B-001, Wmo 2015 art. 2.3.2 lid 1 [F]: het college onderzoekt na een melding, binnen zes weken.
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Heuvelstad, team `T-H1` met de consulenten `C-15` en `C-20`; verdeelregel `VR-H1`, versie 1, op caseload.
  - `C-15` heeft geen openstaande meldingen, maar met dit account is nog nooit ingelogd.
  - `C-20` heeft één openstaande melding en logde eerder in.
  - Melding `M-1` ligt bij `T-H1`, met status nieuw en nog geen consulent.
- Verwacht:
  1. `M-1` gaat naar `C-20`, met de auditregel `toewijzen` en het doel `werk verdelen`. Er komt geen signaal.
  2. Is ook met het account van `C-20` nog nooit ingelogd, dan heeft `M-1` geen consulent. Er komt een signaal met de reden `niemand beschikbaar`
     en de auditregel `toewijzen zonder consulent`.
- Toelichting:
  - Op caseload zou `C-15` winnen. Bestaat dat account niet, bijvoorbeeld door een typefout in het ID, dan ziet niemand de melding terwijl de
    onderzoekstermijn loopt.
  - Een nieuwe collega krijgt meldingen vanaf de eerste inlog. De teamleider kan eerder zelf aan die collega toewijzen (R-010).
- Opgesteld door / datum: Claude Code / 2026-12-24
