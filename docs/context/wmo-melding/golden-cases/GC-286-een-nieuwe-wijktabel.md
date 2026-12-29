# GC-286: Een nieuwe tabel met wijken vervangt de vorige

- Regel: R-081
- Bron: eigen productregel [P], geen wettelijke regel (R-081). Akkoord van Matthijs op 2026-12-29; ADR-0027, aanvulling 2026-12-29 over de wijk bij het adres.
- Peildatum: 2027-10-01 (vrijdag)
- Gegeven: in gemeente Vlietdorp staat de tabel van 2026-08-01, met wijk 051801 (Noord) en wijk 051802 (Oost). De leverancier leest de tabel van 2027-08-01 in.
  Daarin heet wijk 051801 "Noord en Haven", is wijk 051803 (Zuid) nieuw en komt wijk 051802 niet meer voor.
- Verwacht:
  1. De tabel van `2027-08-01` geldt als geheel. Een adres dat in wijk 051802 lag, ligt nu in `051803`.
  2. Het verslag noemt de nieuwe wijk, de andere naam `Noord en Haven`, en dat wijk `051802` vervalt.
  3. Wijk 051802 blijft bekend als vervallen, want er kunnen meldingen met die code zijn.
  4. Leest de leverancier daarna de tabel van `2026-08-01` nog een keer in, dan weigert het systeem dat en verandert er niets.
- Toelichting: een melding die haar wijk al had, houdt die.
- Opgesteld door / datum: Claude Code / 2026-12-29
