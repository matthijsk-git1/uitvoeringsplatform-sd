# V-32: De inwoner geeft een e-mailadres op voor de kennisgeving

- Regel: R-021 (berichten en de kennisgeving); R-005
- Bron: binnen 48 uur een elektronische kennisgeving, tenzij de inwoner liet weten die niet te
  willen: B-007 art. 2:10 lid 1 [F]. Per e-mail op het adres dat de inwoner opgaf: R-VB1 [P]. Elke
  keuze is een rij, de laatste telt; het adres komt nooit in de audit, een log of een foutmelding:
  R-021, ADR-0031 [P]. Doel `eigen zaak volgen`: R-021 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. `P-1` is een persoon in de gemeente en heeft nog geen keuze
  voor de kennisgeving gemaakt. `P-1` geeft in het portaal op: een kennisgeving willen, op adres
  `p1@example.org`.
- Verwacht:
  - de laatste keuze van `P-1` is: kennisgeving `ja`, adres `p1@example.org`;
  - `P-1` ziet daarna die keuze terug;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `kennisgeving instellen`, objecttype `kennisgeving`, object `P-1`, actor `P-1`, doel
    `eigen zaak volgen`;
  - het adres `p1@example.org` staat in geen enkele auditregel.
- Toelichting:
  - Het object van de auditregel is de persoon, niet het adres: zo is te herleiden wie de
    keuze maakte, zonder het adres te bewaren waar het niet hoort.
  - Zonder keuze geldt de wettelijke standaard: wel een kennisgeving, maar zonder adres niet te
    versturen (R-021). Dat toetst deze case niet.
  - `example.org` is een gereserveerd domein (RFC 2606); er gaat geen mail naar een echt adres.
  - Gebouwd [F]: `toetsVoorkeur` (`domain/bericht.ts`) en `Berichten.stelIn` (`berichten.ts`).
    Getoetst in `application/berichten.test.ts` ("de voorkeur: zonder rij de wettelijke
    standaard; instellen met een auditregel, zonder het adres erin") en
    `berichten.integratie.test.ts`.
  - Scenario: "De inwoner geeft een e-mailadres op voor de kennisgeving" in
    `docs/ontwerp/concept-specificaties/berichten-en-kennisgeving.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
