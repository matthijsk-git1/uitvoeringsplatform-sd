# GC-119: Het persoonlijk plan van de inwoner staat bij de documenten van de consulent

- Regel: R-020 (persoonlijk plan), R-018, voorlopig; R-005
- Bron: de cliënt mag een persoonlijk plan indienen en het college betrekt het bij het onderzoek:
  B-001 art. 2.3.2 lid 2 en 5 [F], de grondslag van het doel `persoonlijk plan indienen`. Het plan
  wordt een document met soort `persoonlijk plan` en herkomst `inwoner`, met één auditregel
  `toevoegen`; de consulent ziet het in de lijst van documenten; het valt buiten het vrijgeven van
  R-018: R-020, `besluiten-briefing-d.md` punt 9; ADR-0030 [P]. "Mijn zaak" toont wanneer de eigen
  plannen binnenkwamen: R-020 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling`, meldingsdatum 2026-11-02 (maandag), en is toegewezen aan `C-15`. Bij `M-1`
  horen geen documenten. Op 2026-11-16 dient `P-1` in het portaal een persoonlijk plan in bij
  `M-1`, als PDF; daarbij ontstaat document `DOC-4`. Daarna bekijkt `C-15` de documenten bij
  `M-1`.
- Verwacht:
  - `DOC-4` heeft soort `persoonlijk plan`, herkomst `inwoner` en zichtbaar voor de inwoner
    `nee`;
  - de lijst van `C-15` noemt `DOC-4`;
  - "mijn zaak" van `P-1` noemt één ontvangen plan, op 2026-11-16;
  - in de audittrail van Vlietdorp komen precies twee regels bij met object `DOC-4`: eerst
    handeling `toevoegen`, objecttype `document`, actor `P-1`, doel
    `persoonlijk plan indienen`; dan handeling `raadplegen`, objecttype `document`, actor `C-15`,
    doel `onderzoek`.
- Toelichting:
  - "Zichtbaar voor de inwoner `nee`" gaat over het vrijgeven van R-018; de inwoner ziet het
    eigen plan wel als ontvangen in "mijn zaak" (R-020).
  - GC-037 toetst dat een plan na de zevende dag wordt aangenomen; deze case dat de consulent
    het ziet.
  - Gebouwd [F]: `persoonlijk-plan.ts` en `documenten-consulent.ts`. Getoetst in
    `documenten.integratie.test.ts` ("Kees dient een plan in: 201; het staat bij de melding, en de
    consulent ziet het in de lijst"); de auditregel van de consulent bij de lijst toetst die test
    niet voor het plan.
  - Scenario: "Het persoonlijk plan van de inwoner staat bij de documenten van de consulent" in
    `tests/specificaties/documenten.feature`. De tweede [Q] daar (of de portaal-driver het plan
    kan indienen) gaat over de bouw, niet over het gedrag; geen case.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
