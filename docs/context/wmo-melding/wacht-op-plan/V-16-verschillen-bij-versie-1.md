# V-16: Bij de eerste versie is er niets te vergelijken

- Regel: R-017 (correctie van het verslag), voorlopig; R-005
- Bron: de verschillen bestaan per versie vanaf 2; versie 1 of een onbekende versie is `404`
  met een auditregel `raadplegen geweigerd`: R-017, productkeuze [P] (#273, akkoord van
  Matthijs op 2026-12-04). Elke weigering met een auditregel: R-005, ADR-0020 [P]. Doel
  `onderzoek`: R-005 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling` en is toegewezen aan `C-15`. Verslag `V-1` versie 1 is op 2026-10-26
  (maandag) verstrekt aan `P-1`; er is geen andere versie. `C-15` vraagt op wat er veranderde
  in versie 1.
- Verwacht:
  - het antwoord is `404`, zonder gegevens van `V-1`;
  - `V-1` versie 1 is ongewijzigd;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `raadplegen geweigerd`, objecttype `verslag`, object `V-1`, actor `C-15`, doel
    `onderzoek`.
- Toelichting:
  - `C-15` heeft toegang tot de melding; daarom staat de weigering op het verslag en niet op
    de melding. Zonder toegang staat ze op de melding (V-17).
  - Hetzelfde geldt voor een versie die er niet is (versie 3 bij twee versies).
  - Gebouwd [F]: `VersieVerschillenInzien` (`versie-verschillen.ts`). Getoetst in de unittests
    van de verschillen ("versie 1 heeft geen vorige", "een versie die er niet is", "een
    verslag met één versie") en in `correctie.integratie.test.ts` (versie 1 `404`).
  - Scenario: "Bij de eerste versie is er niets te vergelijken" in
    `docs/ontwerp/concept-specificaties/verslag-versies.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
