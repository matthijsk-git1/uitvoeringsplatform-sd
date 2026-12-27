# GC-254: Op wie een melding wacht

- Regel: R-004
- Bron: eigen productregel [P], akkoord van Matthijs op 2026-12-26 (AUD-065). Geen wettelijke regel.
- Peildatum: geen; het gaat om de stand van nu
- Gegeven: [A] een melding die langs al het werk gaat, van binnenkomst tot de post.
- Verwacht:
  1. Nog aan niemand toegewezen: `teamleider`.
  2. Toegewezen en nog niet opgepakt, of het onderzoek loopt: `consulent`.
  3. Het verslag is verstrekt en er is geen aanvraag: `inwoner`.
  4. Er is een aanvraag en nog geen aangeboden besluit: weer de `consulent`.
  5. Het besluit ligt bij de toets: `toetser`.
  6. Het besluit wacht op vaststellen: `besluitvormer`.
  7. In stap 3, 5 en 6 komt er een open taak bij, bijvoorbeeld een correctieverzoek: de `consulent`, tot de taak af is.
- Toelichting:
  - Het systeem leidt het af uit wat er al is vastgelegd. Niemand houdt het bij.
  - Een open taak gaat voor, want die kan alleen de consulent doen.
  - Het zegt wie aan zet is, niet wat er in de zaak staat. Daarom mag de teamleider het zien.
- Opgesteld door / datum: Claude Code / 2026-12-26
