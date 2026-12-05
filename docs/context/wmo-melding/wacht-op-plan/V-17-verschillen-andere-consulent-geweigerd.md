# V-17: Een andere consulent ziet niet wat er veranderde

- Regel: R-017 (correctie van het verslag), voorlopig; R-005
- Bron: alleen de consulent aan wie de melding is toegewezen ziet de verschillen; geen toegang is
  `404` met een auditregel `raadplegen geweigerd`: R-017, productkeuze [P] (#273, akkoord van
  Matthijs op 2026-12-04). Toegang loopt alleen via de toewijzing: T3, ADR-0015, ADR-0020 [F].
  Doel `onderzoek`: R-005 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] de eindtoestand van GC-059. Gemeente Vlietdorp, melding `M-1` van persoon
  `P-1`, toegewezen aan `C-15`, status `in behandeling`. Verslag `V-1` heeft versie 1 (2026-10-26)
  en versie 2 (2026-10-30). `C-20` is consulent in Vlietdorp, en `M-1` is niet aan `C-20`
  toegewezen. `C-20` vraagt op wat er veranderde in versie 2 van het verslag bij `M-1`.
- Verwacht:
  - het antwoord is `404`, zonder gegevens van `M-1`, `V-1` of `P-1`;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `raadplegen geweigerd`, objecttype `melding`, object `M-1`, actor `C-20`, doel
    `onderzoek`.
- Toelichting:
  - Zoals GC-049 voor de melding zelf. De weigering staat op de melding, want zonder toegang
    hoort `C-20` niet te weten dat er een verslag is.
  - Een teamleider zonder toewijzing krijgt hetzelfde (T4: teamleiderschap geeft geen toegang
    tot de inhoud).
  - Gebouwd [F]: `VersieVerschillenInzien` (`versie-verschillen.ts`, `magBehandelen`). Getoetst
    in de unittests van de verschillen ("een consulent zonder toewijzing", "alleen
    teamleider") en in `correctie.integratie.test.ts` (Daan zonder toewijzing `404`, met
    `raadplegen geweigerd` op de melding).
  - Scenario: "Een andere consulent ziet niet wat er veranderde" in
    `docs/ontwerp/concept-specificaties/verslag-versies.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
