# V-12: Een andere inwoner kan niet reageren op het verslag

- Regel: R-015 (reageren op het verslag), voorlopig; R-005
- Bron: alleen de cliënt reageert; niet de cliënt is `404` met een auditregel
  `reageren geweigerd`: R-015, `besluiten-briefing-d.md` punt 8 en 20 [P]. Toegang via de rol
  bij de melding, niet via de rol alleen: ADR-0020 [P]. Doel `reageren op eigen zaak`,
  grondslag B-001 art. 2.3.2 lid 1 [F]. Auditvorm: K2, K3 en Q2 in
  `besluiten-golden-cases-personen.md` [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling` en is toegewezen aan `C-15`. Verslag `V-1` versie 1 is op 2026-10-26
  (maandag) verstrekt aan `P-1`. `P-2` woont in Vlietdorp en heeft geen rol bij `M-1`. `P-2`
  reageert in het portaal op het verslag bij `M-1`: verslag `klopt`.
- Verwacht:
  - het antwoord is `404`, zonder gegevens van `M-1`, `V-1` of `P-1`;
  - bij `V-1` versie 1 staat geen reactie;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `reageren geweigerd`, objecttype `verslag`, object `V-1`, actor `P-2`, doel
    `reageren op eigen zaak`.
- Toelichting:
  - `404` en niet `403`: de weigering verraadt niet dat er bij `M-1` een verslag is
    (ADR-0020, zoals GC-066 voor het lezen).
  - Gebouwd [F]: `VerslagReageren` (`verslag-reageren.ts`) toetst de rol `cliënt` bij de
    melding. Getoetst in `application/reageren.test.ts` ("niet de cliënt: 404 met een
    auditregel reageren geweigerd, niets bewaard") en in `verstrekken.integratie.test.ts`
    (een inwoner van een andere gemeente, en de melder namens een ander).
  - Scenario: "Een andere inwoner kan niet reageren op het verslag" in
    `docs/ontwerp/concept-specificaties/reageren-op-het-verslag.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
