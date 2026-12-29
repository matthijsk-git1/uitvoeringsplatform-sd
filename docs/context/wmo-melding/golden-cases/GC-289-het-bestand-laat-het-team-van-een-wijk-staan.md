# GC-289: Het inrichtingsbestand laat het team van een wijk staan

- Regel: R-082 en R-050
- Bron: eigen productregel [P], geen wettelijke regel (R-082). Akkoord van Matthijs op 2026-12-29; ADR-0027, aanvulling 2026-12-29 over het team van een wijk.
- Peildatum: 2027-02-15 (maandag)
- Gegeven: in gemeente Polderveen koppelde de beheerder wijk `999801` aan het team `oost`. Voor wijk `999802` is nog nooit iets vastgelegd. In het
  inrichtingsbestand horen beide wijken bij het team `standaard`. De leverancier voert het bestand uit.
- Verwacht:
  1. Aan `999801` verandert niets. Het verslag noemt het verschil: nu `oost`, in het bestand `standaard`.
  2. `999802` hoort vanaf `2027-02-15` bij `standaard`.
  3. Voert de leverancier het bestand uit als noodgeval, dan hoort ook `999801` vanaf `2027-02-15` bij `standaard`.
- Toelichting: haalde de beheerder het team bij een wijk weg, dan is dat ook een keuze van de gemeente, en laat het bestand haar staan. Een noodgeval vraagt een
  eigen vlag, zoals bij de verdeelregel (GC-271).
- Opgesteld door / datum: Claude Code / 2026-12-29
