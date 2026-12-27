# GC-256: Op wie een aanvraag jeugdhulp wacht

- Regel: R-041
- Bron: eigen productregel [P], akkoord van Matthijs op 2026-12-26 (AUD-065). Geen wettelijke regel.
- Peildatum: geen; het gaat om de stand van nu
- Gegeven: [A] een aanvraag jeugdhulp die langs al het werk gaat, van binnenkomst tot het sluiten van het dossier.
- Verwacht:
  1. Nog aan niemand toegewezen: `teamleider`.
  2. Toegewezen, of het besluit is nog een concept: `consulent`.
  3. Het besluit wacht op vaststellen: `besluitvormer`.
  4. Het besluit is bekendgemaakt en de aanbieder heeft nog niet op de toewijzing geantwoord: `aanbieder`.
  5. De aanbieder heeft geantwoord en het dossier kan dicht: weer de `consulent`.
  6. In stap 3 en 4 komt er een open taak bij, bijvoorbeeld bezwaar van de andere ouder: de `consulent`, tot de taak af is.
- Toelichting:
  - Het systeem leidt het af uit wat er al is vastgelegd, net als bij de Wmo (GC-254).
  - De ouder staat er niet bij: na de aanvraag wacht een besluit bij Jeugd niet op de ouder. [P]
- Opgesteld door / datum: Claude Code / 2026-12-26
