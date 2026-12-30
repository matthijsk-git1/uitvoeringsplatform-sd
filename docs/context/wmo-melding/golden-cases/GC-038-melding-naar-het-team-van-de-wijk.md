# GC-038: Een melding gaat naar het team van de wijk

- Regel: R-082 (het team van de wijk), R-081 (de wijk bij het adres) en R-009 (C-R02, C-R04)
- Bron: eigen productregel [P], geen wettelijke regel. Akkoord van Matthijs op 2026-12-29; ADR-0027, aanvulling 2026-12-29 over het team van een wijk.
  Toewijzing binnen het team en toegang via toewijzing: T3, ADR-0015, ADR-0020 [F]. Auditregel met doel: R-005, ADR-0024 [F].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` (Kees de Hoop) kwam binnen bij team `T-V1`, het team dat de nieuwe zaken krijgt. Ze heeft
  status `nieuw`, meldingsdatum 2026-11-02 (maandag) en nog geen consulent. Kees woont in wijk `051801`. Die wijk hoort bij team `T-V2`: dat staat in
  vastlegging 1. `T-V2` heeft een teamleider, en verdeelregel `VR-V2`, versie 1, op aantal zaken. `C-20` is de enige consulent van `T-V2`. Op de peildatum
  verdeelt het systeem `M-1` één keer.
- Verwacht:
  - `M-1` ligt bij `T-V2` en heeft nog status `nieuw`;
  - `M-1` is toegewezen aan `C-20`, en aan niemand anders;
  - bij `M-1` staan wijkcode `051801` en vastlegging 1; bij de toewijzing staat verdeelregel `VR-V2`, versie 1;
  - er is geen taak aangemaakt voor `M-1`;
  - in de audittrail van Vlietdorp komen drie regels bij over `M-1`, van de systeemactor met doel `werk verdelen`: `wijk opzoeken`, `team van de wijk` en
    `toewijzen`.
- Toelichting:
  - Aangepast op 2026-12-29. Tot dan hoorde bij een wijk precies één consulent. Een wijk hoort nu bij een team, zodat meer collega's de wijk samen doen.
  - Eerst kiest het systeem het team, daarna verdeelt het in dat team. Dat zijn twee transacties: mislukt de tweede, dan ligt de melding al goed en probeert de
    volgende ronde het verdelen opnieuw (GC-235).
  - [P] De eerste automatische toewijzing maakt geen taak. De consulent ziet de melding in de eigen werkvoorraad. Een taak `overdracht` hoort alleen bij
    herverdelen en overdragen (GC-044, GC-047).
  - De wet zegt niets over verdelen; B-001 art. 2.3.2 lid 1 regelt alleen dat het college na een melding onderzoekt.
- Opgesteld door / datum: Matthijs / 2026-10-29; aangepast door Claude Code / 2026-12-29
