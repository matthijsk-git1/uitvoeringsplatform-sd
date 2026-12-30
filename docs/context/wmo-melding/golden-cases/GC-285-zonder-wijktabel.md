# GC-285: Zonder ingelezen tabel gebruikt het systeem het adres niet

- Regel: R-081 en R-009
- Bron: eigen productregel [P], geen wettelijke regel (R-081). Akkoord van Matthijs op 2026-12-29; ADR-0027, aanvulling 2026-12-29 over de wijk bij het adres.
- Peildatum: 2026-12-29 (dinsdag)
- Gegeven: gemeente Vlietdorp las nog nooit een tabel met wijken en adressen in. Het team verdeelt op caseload en heeft één consulent, C-15. De cliënt van M-1
  heeft een adres.
- Verwacht:
  1. M-1 krijgt geen wijkcode, met de uitkomst `geen wijktabel`. Er is geen auditregel over het adres.
  2. M-1 gaat gewoon door naar `C-15`.
- Toelichting: een gemeente die niets met wijken doet, merkt niets van deze regel. Leest ze later een tabel in, dan geldt die voor nieuwe meldingen.
- Opgesteld door / datum: Claude Code / 2026-12-29
