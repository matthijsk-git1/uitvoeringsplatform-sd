# GC-277: Het inrichtingsbestand laat een controle van de gemeente staan

- Regel: R-078 en R-050
- Bron: eigen productregel [P], geen wettelijke regel (R-078). Akkoord van Matthijs op 2026-12-29; ADR-0052, aanvulling 2026-12-29, deel 3.
- Peildatum: 2027-02-15 (maandag)
- Gegeven: in het inrichtingsbestand van gemeente Polderveen staat: de toets `nooit`, de voorbereider mag niet vaststellen, en melden voor een ander mag niet. De leverancier
  voert het bestand uit.
- Verwacht:
  1. Is de gemeente nieuw, dan legt het commando alle drie de controles vast, vanaf `2027-02-15`: `toets` uit, `andere-vaststeller` aan en `alleen-voor-jezelf` aan.
  2. Zette de beheerder de toets daarna aan, dan verandert het bestand niets. Het verslag noemt het verschil: nu `true`, in het bestand `false`.
  3. Voert de leverancier het bestand uit als noodgeval, dan staat de toets vanaf `2027-02-15` weer uit.
- Toelichting:
  - Ook een controle die aan staat, legt het commando bij een nieuwe gemeente vast. Zo kan een later bestand haar niet ongemerkt uitzetten.
  - Een noodgeval vraagt een eigen vlag, zoals bij de verdeelregel (GC-271).
- Opgesteld door / datum: Claude Code / 2026-12-29
