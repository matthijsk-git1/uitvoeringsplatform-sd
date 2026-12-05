# V-37: Instemmen bij een melding namens een ander geldt niet voor de cliënt

- Regel: R-007 (melden door een inwoner), R-014, voorlopig; R-005
- Bron: elektronisch verzenden alleen als de geadresseerde uitdrukkelijk liet weten zo bereikbaar
  te zijn: B-007 art. 2:8 [F]. De instemming geldt voor de inwoner zelf, nooit voor de cliënt namens
  wie hij meldt: R-007 [P]. Verstrekken kan alleen als de cliënt heeft ingestemd; anders `422` met
  reden `geen instemming`: R-014; ADR-0028, aanvulling 2026-11-14 [P]. Doel `onderzoek`: R-005 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. `P-1` meldt namens `P-2` en stemt daarbij uitdrukkelijk in met
  berichten via het portaal; daarbij ontstaat melding `M-1` met `P-1` als `melder namens` en `P-2`
  als `cliënt`. `P-2` heeft nooit ingestemd. `M-1` is toegewezen aan `C-15`. Van verslag `V-1` zijn
  alle zeven onderwerpen ingevuld in het concept. `C-15` verstrekt het verslag.
- Verwacht:
  - na het melden staat de instemming bij `P-1`, niet bij `P-2`;
  - het verstrekken geeft `422` met reden `geen instemming` ("verstrekken per post is nog niet
    mogelijk");
  - `V-1` heeft geen verstrekte versie, en `P-2` kan in het portaal geen verslag bij `M-1` lezen;
  - in de audittrail van Vlietdorp komt bij het verstrekken precies één regel bij: handeling
    `verstrekken geweigerd`, objecttype `verslag`, object `V-1`, actor `C-15`, doel `onderzoek`.
- Toelichting:
  - Gevolg: een melding namens een ander kan nog niet worden verstrekt zolang de cliënt zelf niet
    instemt en verstrekken per post er niet is (R-014). Dat is een bekend gat (plan vervolg, "Waar
    het op rust"); post en later instemmen zijn een [Q] in R-014. Deze case legt vast wat nu
    gebouwd is, niet hoe het gat dicht moet.
  - Gebouwd [F]: `melding-indienen.ts` legt de instemming vast voor de melder;
    `verslag-verstrekken.ts` toetst de instemming van de cliënt. Getoetst in
    `application/melden.test.ts` ("instemming met het portaal: vastgelegd voor de melder zelf")
    en `application/verstrekken.test.ts` ("zonder instemming van de cliënt met het portaal: 422,
    niets verstrekt (Awb 2:8)"), elk apart; samen bij een melding namens een ander toetst geen
    test het. De weigering staat op het verslag, want het concept bestaat al.
  - Scenario: "Instemmen bij een melding namens een ander geldt niet voor de cliënt" in
    `docs/ontwerp/concept-specificaties/melden-namens-een-ander.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
