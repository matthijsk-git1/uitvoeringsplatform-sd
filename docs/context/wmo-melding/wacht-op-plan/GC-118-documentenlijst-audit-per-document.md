# GC-118: Elk document dat de consulent in de lijst ziet, staat in de audittrail

- Regel: R-018 (documenten bij een melding), voorlopig; R-005
- Bron: de lijst schrijft een regel `raadplegen` per document: R-018 [P]. Elke raadpleging van
  persoonsgegevens met doel: R-005, ADR-0024 [F]. Doel `onderzoek`: R-005 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling` en is toegewezen aan `C-15`. Bij `M-1` horen twee documenten: `DOC-1`, soort
  `offerte`, herkomst `externe partij`; `DOC-2`, soort `medisch advies`, herkomst
  `externe partij`; geen van beide is vrijgegeven. `C-15` bekijkt de documenten bij `M-1`.
- Verwacht:
  - de lijst noemt `DOC-1` en `DOC-2`, elk met soort, herkomst, onderwerp en of het is
    vrijgegeven;
  - in de audittrail van Vlietdorp komen precies twee regels bij, beide met handeling
    `raadplegen`, objecttype `document`, actor `C-15` en doel `onderzoek`: één met object
    `DOC-1`, één met object `DOC-2`.
- Toelichting:
  - Per document een regel, niet één voor de lijst: een medisch advies en een offerte zijn
    verschillende gegevens, en de audit moet laten zien welke iemand zag.
  - Ophalen schrijft daarnaast een eigen regel `raadplegen` op het document (R-018); dat toetst
    deze case niet.
  - Gebouwd [F]: `documenten-consulent.ts`. Getoetst in `application/documenten.test.ts` ("de
    lijst: per document een auditregel raadplegen") en `documenten.integratie.test.ts` ("de lijst
    en ophalen: elk een auditregel").
  - Scenario: "Elk document dat de consulent in de lijst ziet, staat in de audittrail" in
    `tests/specificaties/documenten.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
