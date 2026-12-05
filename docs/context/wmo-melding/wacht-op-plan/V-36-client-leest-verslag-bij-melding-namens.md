# V-36: De cliënt leest het verslag bij een melding die een ander namens hem deed

- Regel: R-014 (verstrekken en het verslag in het portaal), R-007, voorlopig; R-005
- Bron: het college verstrekt de cliënt de schriftelijke weergave: B-001 art. 2.3.2 lid 8 [F]; de
  cliënt is ook degene namens wie de melding is gedaan: art. 1.1.1 [F]. Elektronisch alleen na
  instemming van de geadresseerde: B-007 art. 2:8 [F]. In het portaal ziet alleen de cliënt het
  verslag, de laatste verstrekte versie; wie de melding namens een ander deed, krijgt `404`: R-014,
  R-007 [P]. Doel `eigen zaak volgen`, grondslag B-001 art. 5.3.2 [F].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` is door `P-2` namens `P-1` gedaan; `P-1` is
  `cliënt`, `P-2` `melder namens`. `P-1` heeft ingestemd met berichten via het portaal (bij een
  eigen eerdere melding); `P-2` niet. `M-1` is toegewezen aan `C-15`. Verslag `V-1` versie 1 is op
  2026-11-16 verstrekt aan `P-1`. Eerst opent `P-2` het verslag bij `M-1` in het portaal, daarna
  `P-1`.
- Verwacht:
  - `P-2` krijgt `404`, zonder gegevens van `V-1`, `M-1` of `P-1`;
  - `P-1` leest versie 1 met de zeven onderwerpen en de dag van verstrekken, 2026-11-16;
  - in de audittrail van Vlietdorp komen precies twee regels bij, beide met objecttype
    `verslag`, object `V-1` en doel `eigen zaak volgen`: één met handeling
    `raadplegen geweigerd` en actor `P-2`, één met handeling `raadplegen` en actor `P-1`.
- Toelichting:
  - GC-066 toetst de weigering van de melder namens; GC-065 het lezen door de cliënt bij een
    melding voor zichzelf. Deze case zet beide naast elkaar bij één melding namens een ander.
  - Verstrekken kan hier omdat de cliënt zelf instemde (R-014). Bij een cliënt die niet instemde,
    kan het nog niet: zie V-37.
  - Gebouwd [F]: `eigen-verslag-inzien.ts`. Getoetst in `verstrekken.integratie.test.ts`
    ("Marieke deed de melding namens Kees en ziet het verslag niet: 404 met een auditregel op het
    verslag", waarin ook Kees het verslag leest).
  - Scenario: "Wie namens een ander meldde, leest het verslag niet; de cliënt wel" in
    `docs/ontwerp/concept-specificaties/melden-namens-een-ander.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
