# GC-223: Wie het verslag schreef, stelt de beschikking niet vast

- Regel: R-030
- Bron: eigen productregel [P], akkoord van Matthijs op 2026-12-24 (ADR-0037, aanvulling 2026-12-24; AUD-032). Geen openbare bron eist het; B-007
  art. 10:3 [F] als achtergrond.
- Peildatum: 2027-02-15 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Bij aanvraag `A-1` is het concept van Fatima (`C-15`) aangeboden en goedgekeurd. Tara (`T-1`) is besluitvormer en
  schreef mee aan het verslag, niet aan het concept.
- Verwacht:
  1. Stelt Tara vast, dan wordt dat geweigerd met HTTP 422 en de reden `eigen zaak`. Er is geen beschikking. Er is één auditregel `vaststellen en
     bekendmaken geweigerd` op `beschikking` `A-1`, met doel `besluit nemen`.
  2. Staat de gemeente uitdrukkelijk toe dat wie voorbereidde ook vaststelt, dan kan Tara het wel: de stand is `bekendgemaakt`.
- Toelichting: een andere besluitvormer kan altijd vaststellen. Wie alleen toetste, ook (GC-144).
- Opgesteld door / datum: Claude Code / 2026-12-24
