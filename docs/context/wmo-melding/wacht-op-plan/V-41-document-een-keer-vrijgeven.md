# GC-115: Een document wordt maar één keer vrijgegeven

- Regel: R-018 (documenten bij een melding), voorlopig; R-005
- Bron: de consulent geeft een document één keer vrij; daarna `409`; intrekken bestaat nog niet:
  R-018 [P]. Elke weigering met een auditregel: R-018, R-005 [P]. Doel `onderzoek`: R-005 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling` en is toegewezen aan `C-15`. Bij `M-1` hoort `DOC-1`, soort `offerte`, op
  2026-11-10 (dinsdag) vrijgegeven door `C-15`. `C-15` geeft `DOC-1` nog eens vrij.
- Verwacht:
  - het antwoord is `409`;
  - `DOC-1` is nog vrijgegeven, met het tijdstip van 2026-11-10;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling `vrijgeven geweigerd`,
    objecttype `document`, object `DOC-1`, actor `C-15`, doel `onderzoek`.
- Toelichting:
  - `409` en geen `404`: `C-15` heeft toegang; de handeling kan alleen niet meer (zoals S4 in
    `besluiten-statusmodel.md` bij oppakken).
  - Vrijgeven intrekken is een [Q] in R-018; deze case zegt daar niets over.
  - Twee vrijgaven tegelijk geven ook één vrijgave en één `409` (ADR-0033); dat toetst deze case
    niet.
  - Gebouwd [F]: `documenten-consulent.ts`. Getoetst in `application/documenten.test.ts`
    ("vrijgeven: één keer, met een auditregel; daarna 409") en `documenten.integratie.test.ts`.
  - Scenario: "Een document wordt maar één keer vrijgegeven" in
    `tests/specificaties/documenten.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
