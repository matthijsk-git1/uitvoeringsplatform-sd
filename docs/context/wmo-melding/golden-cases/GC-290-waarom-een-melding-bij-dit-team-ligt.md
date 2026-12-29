# GC-290: Waarom een melding bij dit team ligt

- Regel: R-082
- Bron: eigen productregel [P], geen wettelijke regel (R-082). Akkoord van Matthijs op 2026-12-29; ADR-0027, aanvulling 2026-12-29 over het team van een wijk.
- Peildatum: 2027-02-15 (maandag)
- Gegeven: gemeente Vlietdorp las de tabel met wijken in. Wijk Kreek hoort bij Team Noord, wijk Duin bij geen team. Nieuwe zaken komen binnen bij Team Zuid. Vijf meldingen:
  - A: de cliënt woont in Kreek;
  - B: de cliënt woont in Duin;
  - C: het adres van de cliënt staat niet in de tabel;
  - D: de cliënt woont in Kreek, en de teamleider van Team Noord bracht de melding naar Team Zuid;
  - E: van vóór de tabel met wijken.
- Verwacht: de teamleider ziet in de teamwerkvoorraad waarom de melding bij het team ligt:
  1. A, bij Team Noord: `wijk`.
  2. B, bij Team Zuid: `geen team bij de wijk`.
  3. C, bij Team Zuid: `wijk onbekend`.
  4. D, bij Team Zuid: `ander team`.
  5. E: niets.
- Toelichting:
  - De naam of de code van de wijk staat er niet bij. Die zegt ongeveer waar de cliënt woont, en de teamleider heeft dat niet nodig om het werk te verdelen (T4).
  - Heeft het team van de wijk geen teamleider, dan staat er ook `geen team bij de wijk`.
- Opgesteld door / datum: Claude Code / 2026-12-29
