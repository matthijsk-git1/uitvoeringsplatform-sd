# GC-303: Bij minder dan vijf medewerkers telt er niets

- Regel: R-087
- Bron: eigen productregel [P], geen wettelijke regel. ADR-0054, akkoord van Matthijs op 2026-12-30.
- Peildatum: 2026-12-30 (woensdag)
- Gegeven: [A] in Vlietdorp staat het tellen aan. Vijf medewerkers hebben de rol consulent en vier de rol teamleider. Een zesde consulent staat in een team en logde nog nooit in.
- Verwacht:
  1. Opent een teamleider de teamwerkvoorraad (`/team`), dan telt er niets. Ook niet voor later, als er een vijfde teamleider bij komt.
  2. Opent een consulent de taken (`/taken`), dan telt dat in de week van 2026-12-28.
  3. Gaat één van de vijf consulenten uit het team, dan stopt het tellen voor consulenten. Wie nooit inlogde, telt niet mee.
  4. Staat het tellen uit, dan telt er niets, hoeveel medewerkers er ook zijn.
- Toelichting:
  - Een consulent in twee teams telt één keer.
  - Vijf is dezelfde ondergrens als bij de terugblik (R-086). [Q] Of dat genoeg is, beoordeelt de privacyfunctionaris.
- Opgesteld door / datum: Claude Code / 2026-12-30
