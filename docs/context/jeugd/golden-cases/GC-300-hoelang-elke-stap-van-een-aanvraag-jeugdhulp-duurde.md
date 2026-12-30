# GC-300: Hoelang elke stap van een aanvraag jeugdhulp duurde

- Regel: R-084
- Bron: eigen productregel [P], geen wettelijke regel. ADR-0053, akkoord van Matthijs op 2026-12-30.
- Gegeven: [A] een aanvraag jeugdhulp van maandag 2027-02-08:
  - de eerste consulent kwam op 2027-02-10;
  - het besluit is aangeboden op 2027-03-08, teruggestuurd op 2027-03-11 en opnieuw aangeboden op 2027-03-15;
  - het is vastgesteld op 2027-03-17 en de brief ging weg op 2027-03-18;
  - de aanbieder keurde de toewijzing goed op 2027-03-25.
- Verwacht: het besluit is klaar op 2027-03-18, en duurde per stap:
  1. `toewijzen`: 2 dagen.
  2. `voorbereiden`: 30 dagen, 26 en na het terugsturen 4.
  3. `vaststellen`: 5 dagen, 3 en daarna 2.
  4. `versturen`: 1 dag.
  5. Samen 38 dagen, de hele doorlooptijd.
  6. `antwoord`: 7 dagen. Die tellen niet mee in de hele doorlooptijd, want het besluit was al bekend.
- Toelichting: rondes tellen bij elkaar op, zoals bij de Wmo (R-086 van wmo-melding, GC-299).
- Opgesteld door / datum: Claude Code / 2026-12-30
