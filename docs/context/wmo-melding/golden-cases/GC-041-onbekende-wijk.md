# GC-041: Zonder team voor de wijk blijft een melding bij het team voor nieuwe zaken

- Regel: R-082 (het team van de wijk) en R-009 (C-R02)
- Bron: eigen productregel [P], geen wettelijke regel. Akkoord van Matthijs op 2026-12-29; ADR-0027, aanvulling 2026-12-29 over het team van een wijk. Een
  melding ligt bij precies één team: T3 [F]. Auditregel met doel: R-005, ADR-0024 [F].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Drie meldingen kwamen binnen bij team `T-V1`, het team dat de nieuwe zaken krijgt. Verdeelregel `VR-V1`, versie 1, verdeelt
  daar op aantal zaken, en `C-15` is er de enige consulent.
  - `M-1`: het adres staat niet in de tabel met wijken.
  - `M-2`: de cliënt woont in wijk `051802`. Bij die wijk hoort geen team.
  - `M-3`: de cliënt woont in wijk `051803`. Die hoort bij team `T-V3`, maar dat team heeft geen teamleider meer.

  Op de peildatum verdeelt het systeem elke melding één keer.
- Verwacht:
  - elke melding ligt nog bij `T-V1` en is toegewezen aan `C-15`, met verdeelregel `VR-V1`, versie 1;
  - `M-1` heeft geen wijkcode, met de uitkomst `adres niet in de tabel`; bij `M-2` staat `051802` en bij `M-3` staat `051803`;
  - bij geen van de drie staat een vastlegging van het team van de wijk;
  - er komt geen signaal bij;
  - in de audittrail van Vlietdorp komen per melding twee regels bij: `wijk opzoeken` en `toewijzen`, met doel `werk verdelen`.
- Toelichting:
  - Aangepast op 2026-12-29. Tot dan bleef een melding met een onbekende wijk zonder consulent liggen, met een signaal voor de teamleider. Nu is er altijd een
    team dat haar krijgt, en verdeelt dat team haar gewoon.
  - Waarom terug naar het team voor nieuwe zaken: een melding mag niet blijven liggen omdat een adres niet in de tabel staat, bijvoorbeeld bij nieuwbouw. De
    termijn loopt door (R-001).
  - `M-3`: zonder teamleider ziet niemand de meldingen in dat team (R-022). Het beheer weigert zo'n koppeling al; dit is het vangnet.
- Opgesteld door / datum: Matthijs / 2026-10-29; aangepast door Claude Code / 2026-12-29
