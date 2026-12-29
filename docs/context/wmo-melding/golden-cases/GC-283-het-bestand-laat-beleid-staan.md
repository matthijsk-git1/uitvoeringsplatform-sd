# GC-283: Het inrichtingsbestand laat het beleid van de gemeente staan

- Regel: R-080 en R-050
- Bron: eigen productregel [P], geen wettelijke regel (R-080). Akkoord van Matthijs op 2026-12-29; ADR-0052, aanvulling 2026-12-29, deel 5.
- Peildatum: 2027-02-15 (maandag)
- Gegeven: in het inrichtingsbestand van gemeente Polderveen staat een draagkrachtpercentage van 40%, vanaf 2027-01-01 tot en met 2027-12-31. De leverancier voert het bestand uit.
- Verwacht:
  1. Is de gemeente nieuw, dan legt het commando het hele beleid uit het bestand vast.
  2. Geldt er door een goedgekeurd voorstel vanaf 2027-03-01 een draagkrachtpercentage van 30%, dan verandert het bestand niets. Het verslag noemt het verschil.
  3. Voert de leverancier het bestand uit als noodgeval, dan telt voor een aanvraag van 2027-03-01 weer 40%.
- Toelichting:
  - Een noodgeval vraagt een eigen vlag, zoals bij de controles (GC-277).
- Opgesteld door / datum: Claude Code / 2026-12-29
