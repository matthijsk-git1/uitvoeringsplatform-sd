# GC-278: Wanneer een wijziging een controle losser maakt

- Regel: R-079; R-078
- Bron: eigen productregel [P], geen wettelijke regel (R-079). Akkoord van Matthijs op 2026-12-29; ADR-0052, aanvulling 2026-12-29, deel 4.
- Peildatum: 2027-02-15 (maandag)
- Gegeven: de controle `toets` staat vandaag aan. Gepland staat: uit vanaf 2027-03-01, en weer aan vanaf 2027-04-01.
- Verwacht:
  1. Uitzetten vanaf 2027-05-01 vraagt goedkeuring: de toets staat die dag anders aan.
  2. Uitzetten vanaf 2027-03-15 verandert niets: de toets staat die dag al uit.
  3. De "aan" van 2027-04-01 intrekken vraagt goedkeuring: de toets blijft dan uit.
  4. De "uit" van 2027-03-01 intrekken vraagt geen goedkeuring: de toets staat dan op meer dagen aan.
  5. Aanzetten vanaf 2027-03-10 vraagt geen goedkeuring.
- Toelichting:
  - Het gaat om wat er per dag geldt, niet om het woord "uit" of "intrekken".
- Opgesteld door / datum: Claude Code / 2026-12-29
