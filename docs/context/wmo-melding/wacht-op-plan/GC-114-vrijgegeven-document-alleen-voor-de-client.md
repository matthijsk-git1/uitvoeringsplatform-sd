# GC-114: Alleen de cliënt ziet een vrijgegeven document

- Regel: R-018 (documenten bij een melding), voorlopig; R-007, R-005
- Bron: in het portaal ziet alleen de cliënt de vrijgegeven documenten; niet de cliënt is `404`
  met `raadplegen geweigerd` op het document: R-018 [P]. Toegang via de rol bij de melding:
  ADR-0020 [P]. Doel `eigen zaak volgen`, grondslag B-001 art. 5.3.2 [F].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling` en is toegewezen aan `C-15`. Bij `M-1` hoort `DOC-1`, soort `offerte`, op
  2026-11-10 vrijgegeven. `P-2` woont in Vlietdorp en heeft geen rol bij `M-1`. `P-2` haalt `DOC-1`
  bij `M-1` op in het portaal.
- Verwacht:
  - het antwoord is `404`, zonder inhoud of gegevens van `DOC-1`;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `raadplegen geweigerd`, objecttype `document`, object `DOC-1`, actor `P-2`, doel
    `eigen zaak volgen`.
- Toelichting:
  - Vrijgeven maakt een document zichtbaar voor de cliënt, niet voor iedereen. GC-068 toetst de
    weigering bij een document dat niet is vrijgegeven; deze case bij een vrijgegeven document.
  - Hetzelfde geldt voor wie de melding namens `P-1` deed (R-007): die is geen cliënt.
  - Gebouwd [F]: `documenten-inwoner.ts`. Getoetst in `application/documenten-inwoner.test.ts`
    ("niet de cliënt: 404, ook voor een vrijgegeven document") en `documenten.integratie.test.ts`
    ("Marieke is niet de cliënt: 404, ook voor het vrijgegeven document").
  - Scenario: "Alleen de cliënt ziet een vrijgegeven document" in
    `tests/specificaties/documenten.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
