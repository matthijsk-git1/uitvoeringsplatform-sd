# V-31: Een inwoner kan het bericht van een ander niet openen

- Regel: R-021 (berichten en de kennisgeving); R-005
- Bron: de inwoner ziet alleen de eigen berichten; een bericht van een ander is `404` met
  `raadplegen geweigerd`: R-021 [P]. Elke weigering met een auditregel: R-005, ADR-0020 [P]. Doel
  `eigen zaak volgen`: R-021 [P].
- Peildatum: 2026-11-23 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Bericht `BER-1`, soort `ontvangstbevestiging`, is van `P-1`.
  `P-2` woont in Vlietdorp, is een persoon in de gemeente en heeft niet ingestemd met berichten
  via het portaal. `P-2` opent `BER-1` in het portaal.
- Verwacht:
  - het antwoord is `404`, zonder gegevens van `BER-1`, `M-1` of `P-1`;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `raadplegen geweigerd`, objecttype `bericht`, object `BER-1`, actor `P-2`, doel
    `eigen zaak volgen`.
- Toelichting:
  - Instemming speelt hier geen rol: ook zonder instemming mag `P-2` de eigen berichten
    opvragen; het bericht van `P-1` krijgt `P-2` nooit.
  - Een inwoner van een andere gemeente krijgt ook `404`, met de weigering in de eigen
    gemeente (`berichten.integratie.test.ts`); deze case toetst dat niet.
  - Gebouwd [F]: `Berichten.inzien` (`berichten.ts`). Getoetst in
    `application/berichten.test.ts` ("een bericht van een ander: 404 met raadplegen geweigerd")
    en `berichten.integratie.test.ts` ("Marieke ziet het bericht van Kees niet: 404").
  - Scenario: "Een inwoner kan het bericht van een ander niet openen" in
    `docs/ontwerp/concept-specificaties/berichten-en-kennisgeving.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
