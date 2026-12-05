# V-21: Aanvragen is mogelijk als de onderzoekstermijn voorbij is zonder verstrekt verslag

- Regel: R-016 (aanvragen mogelijk), voorlopig; R-001, R-013
- Bron: een aanvraag kan pas na het onderzoek, tenzij het onderzoek niet binnen de termijn van
  lid 1 is uitgevoerd: B-001 art. 2.3.2 lid 9 [F]. De termijn van zes weken: B-001 art. 2.3.2
  lid 1, R-001 [F]. "Uitgevoerd" is de dag van de eerste verstrekking: R-013 [P]. Weergave in
  "mijn zaak", met de reden: R-016, `besluiten-briefing-d.md` punt 20 [P].
- Peildatum: 2026-12-15 (dinsdag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling`, meldingsdatum 2026-11-02 (maandag), einde onderzoekstermijn 2026-12-14
  (maandag), en is toegewezen aan `C-15`. Er is geen verstrekte versie van het verslag. `P-1`
  bekijkt de eigen zaak `M-1` in het portaal.
- Verwacht:
  - aanvragen is mogelijk, met reden `onderzoekstermijn voorbij`;
  - de zaak noemt geen verstrekt verslag;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling `raadplegen`,
    objecttype `melding`, object `M-1`, actor `P-1`, doel `eigen zaak volgen`.
- Toelichting:
  - Op 2026-12-14 zelf is de termijn nog niet voorbij; de dag erna wel (R-001, GC-063 en
    GC-064 voor de grens bij het verstrekken).
  - Er ontstaat geen aanvraag; die hoort bij briefing E (R-016).
  - Het portaal toont de reden nu niet (`ZaakScherm.tsx` noemt alleen art. 2.3.2 lid 9); de
    API geeft hem wel. Deze case toetst wat de API geeft.
  - Gebouwd [F]: `aanvragenMogelijk` (`domain/reactie.ts`) en `EigenZaakInzien`
    (`eigen-zaak-inzien.ts`). Getoetst in `domain/reactie.test.ts` ("niet uitgevoerd en de
    termijn voorbij: wel"), met andere datums.
  - Niet in een scenario: "mijn zaak" rekent met de echte klok, en een melding uit het portaal
    heeft de meldingsdatum van vandaag (ADR-0015). Zie de [Q] onder "Niet opgenomen" in
    `docs/ontwerp/concept-specificaties/reageren-op-het-verslag.feature`; deze case kan
    zonder dat besluit bij de unittests.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
