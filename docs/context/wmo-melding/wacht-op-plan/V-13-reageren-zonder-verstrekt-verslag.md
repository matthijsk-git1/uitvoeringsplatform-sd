# V-13: Zonder verstrekt verslag kan de inwoner niet reageren

- Regel: R-015 (reageren op het verslag), R-014, voorlopig; R-005
- Bron: reageren kan alleen op de laatste verstrekte versie; zonder verstrekte versie `404`
  met een auditregel `reageren geweigerd`: R-015 [P]. Een concept is nooit zichtbaar in het
  portaal: R-014, `besluiten-briefing-d.md` punt 13 [P]. Doel `reageren op eigen zaak`,
  grondslag B-001 art. 2.3.2 lid 1 [F].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling` en is toegewezen aan `C-15`. Van verslag `V-1` zijn alle zeven onderwerpen
  ingevuld in het concept; er is geen verstrekte versie. `P-1` reageert in het portaal op het
  verslag bij `M-1`: verslag `klopt`.
- Verwacht:
  - het antwoord is `404`, zonder gegevens van het concept;
  - er staat geen reactie bij `V-1`;
  - `P-1` kan in het portaal geen verslag bij `M-1` lezen;
  - in de audittrail van Vlietdorp komt bij het reageren precies één regel bij: handeling
    `reageren geweigerd`, objecttype `verslag`, object `V-1`, actor `P-1`, doel
    `reageren op eigen zaak`.
- Toelichting:
  - De auditregel staat op het verslag, want het concept bestaat al. Is er nog geen verslag,
    dan staat hij op de melding (`verslag-reageren.ts`).
  - Gebouwd [F]: `VerslagReageren` weigert zonder verstrekte versie. Getoetst in
    `application/reageren.test.ts` ("een onbekend antwoord 422; zonder verstrekte versie 404");
    dat het concept in het portaal niet te lezen is, toetst `verstrekken.integratie.test.ts`
    ("een concept is nooit zichtbaar in het portaal"). De auditregel bij het reageren zonder
    verstrekte versie toetst geen test.
  - Scenario: "Zonder verstrekt verslag kan de inwoner niet reageren" in
    `docs/ontwerp/concept-specificaties/reageren-op-het-verslag.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
