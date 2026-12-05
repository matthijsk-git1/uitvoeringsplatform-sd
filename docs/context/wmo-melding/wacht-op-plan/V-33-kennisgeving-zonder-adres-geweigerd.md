# V-33: Een kennisgeving willen zonder adres wordt geweigerd

- Regel: R-021 (berichten en de kennisgeving); R-005
- Bron: een kennisgeving willen zonder geldig adres is `422`; elke keuze is een rij en de laatste
  telt: R-021, ADR-0031 [P]. Een invoerfout is `422` met een auditregel: `besluiten-briefing-d.md`,
  punt 10 [P]. Doel `eigen zaak volgen`: R-021 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. De laatste keuze van `P-1` voor de kennisgeving is: kennisgeving
  `ja`, adres `p1@example.org`. `P-1` geeft in het portaal op: een kennisgeving willen, zonder adres.
- Verwacht:
  - het antwoord is `422` ("een kennisgeving vraagt een e-mailadres");
  - de laatste keuze van `P-1` is nog: kennisgeving `ja`, adres `p1@example.org`;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `kennisgeving instellen geweigerd`, objecttype `kennisgeving`, object `P-1`, actor `P-1`, doel
    `eigen zaak volgen`.
- Toelichting:
  - Een geweigerde keuze wordt geen rij; de vorige keuze blijft de laatste. Afmelden mag wel
    zonder adres.
  - Een adres dat niet de vorm van een e-mailadres heeft, is ook `422` ("geen geldig
    e-mailadres"); de fout noemt het adres niet.
  - Gebouwd [F]: `toetsVoorkeur` (`domain/bericht.ts`) en `Berichten.stelIn` (`berichten.ts`).
    Getoetst in `application/berichten.test.ts` ("een kennisgeving willen zonder geldig adres: 422
    met een auditregel") en `berichten.integratie.test.ts` ("zonder adres aanmelden 422"). Dat de
    vorige keuze de laatste blijft, toetst geen test apart.
  - Scenario: "Een e-mail willen zonder adres kan niet" in
    `docs/ontwerp/concept-specificaties/berichten-en-kennisgeving.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
