# V-11: Voor het verstrekken verwijst mijn zaak niet naar een verslag en is aanvragen nog niet mogelijk

- Regel: R-014 (verstrekken en het verslag in het portaal), R-016 (aanvragen mogelijk),
  voorlopig; R-001, R-013
- Bron: een aanvraag kan pas na het onderzoek, tenzij het onderzoek niet binnen de termijn is
  uitgevoerd: B-001 art. 2.3.2 lid 9 [F]. "Uitgevoerd" is de dag van de eerste verstrekking:
  R-013 [P]. Een concept is nooit zichtbaar in het portaal en "mijn zaak" verwijst naar het
  verslag zodra er een verstrekte versie is: R-014, `besluiten-briefing-d.md` punt 13 [P].
  Weergave in "mijn zaak": R-016, `besluiten-briefing-d.md` punt 20 [P]. Doel
  `eigen zaak volgen`, grondslag B-001 art. 5.3.2 [F].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling`, meldingsdatum 2026-11-02 (maandag), einde onderzoekstermijn 2026-12-14
  (maandag), en is toegewezen aan `C-15`. Van verslag `V-1` zijn alle zeven onderwerpen
  ingevuld in het concept; er is geen verstrekte versie. `P-1` bekijkt de eigen zaak `M-1` in
  het portaal.
- Verwacht:
  - de zaak noemt geen verstrekt verslag en verwijst niet naar `V-1`;
  - aanvragen is nog niet mogelijk, zonder reden;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling `raadplegen`,
    objecttype `melding`, object `M-1`, actor `P-1`, doel `eigen zaak volgen`.
- Toelichting:
  - Het onderzoek is niet uitgevoerd (geen verstrekking) en de termijn is op de peildatum niet
    voorbij. Een ingevuld concept telt niet: alleen verstrekken maakt het onderzoek
    uitgevoerd (R-013, GC-064).
  - Is de termijn voorbij zonder verstrekt verslag, dan is aanvragen wel mogelijk, met reden
    `onderzoekstermijn voorbij` (R-016). Dat toetst deze case niet; zie de [Q] in
    `reageren-op-het-verslag.feature` onder "Niet opgenomen".
  - Gebouwd [F]: `EigenZaakInzien` (`eigen-zaak-inzien.ts`) geeft `verslagVerstrekt` en
    `aanvragenMogelijk` (`domain/reactie.ts`). Getoetst in `domain/reactie.test.ts` ("niet
    uitgevoerd en de termijn nog niet voorbij: nog niet") en in de controllertest van het
    portaal (`verslagVerstrekt` onwaar); geen test toetst de hele zaak vóór het verstrekken
    met een ingevuld concept.
  - Scenario: "Voor het verstrekken verwijst mijn zaak niet naar een verslag en is aanvragen
    nog niet mogelijk" in `docs/ontwerp/concept-specificaties/reageren-op-het-verslag.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
