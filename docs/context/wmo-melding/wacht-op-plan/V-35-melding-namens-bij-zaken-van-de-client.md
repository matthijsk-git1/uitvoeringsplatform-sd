# V-35: Een melding namens een ander staat bij de zaken van de cliënt, niet bij die van de melder

- Regel: R-007 (melden door een inwoner), voorlopig; R-005
- Bron: de cliënt is ook degene door of namens wie een melding is gedaan: B-001 art. 1.1.1 [F].
  Melden namens een ander geeft twee personen, de melder met de rol `melder namens` en de ander
  met de rol `cliënt`: R-007, ADR-0024 P3 [P]. De lijst van eigen meldingen toont alleen meldingen
  waarin de inwoner `cliënt` is, met een auditregel `raadplegen` per getoonde melding, doel
  `eigen zaak volgen`: R-007, ADR-0024 P3 en P6 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. `P-2` meldde op 2026-11-16 namens `P-1`; daarbij ontstond
  melding `M-1` met status `nieuw`, met `P-2` als `melder namens` en `P-1` als `cliënt` (GC-024).
  `P-2` heeft verder geen melding waarin hij `cliënt` is. `P-1` heeft alleen `M-1`. Eerst bekijkt
  `P-1` de eigen zaken in het portaal, daarna `P-2`.
- Verwacht:
  - de lijst van `P-1` noemt `M-1`, met status `nieuw`;
  - de lijst van `P-2` is leeg;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling `raadplegen`,
    objecttype `melding`, object `M-1`, actor `P-1`, doel `eigen zaak volgen`;
  - er komt geen regel bij met actor `P-2`.
- Toelichting:
  - Een lege lijst is geen raadpleging en geen weigering: er komt geen auditregel (R-007, zoals
    T6 in `besluiten-teamleider.md`).
  - Wat de melder namens na het melden nog van de zaak mag zien (V1), is een [Q] in R-007 bij de
    privacy officer; GC-025 wacht daarop. Deze case zegt alleen dat de melding niet bij de eigen
    zaken van de melder staat, zoals nu gebouwd.
  - Gebouwd [F]: de lijst van eigen meldingen in `eigen-zaak-inzien.ts`. Getoetst in
    `application/melden.test.ts` ("de melder namens ziet de melding niet in de lijst, en er komt
    geen auditregel"); dat de melding bij de cliënt staat, toetst die test niet apart.
  - Scenario: "Een inwoner meldt namens een ander; de melding staat bij de zaken van de cliënt" in
    `docs/ontwerp/concept-specificaties/melden-namens-een-ander.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
