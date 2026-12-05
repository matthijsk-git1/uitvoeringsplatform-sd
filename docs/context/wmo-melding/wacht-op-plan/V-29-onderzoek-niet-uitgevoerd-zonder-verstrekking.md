# V-29: Zolang het verslag niet is verstrekt, is het onderzoek niet uitgevoerd

- Regel: R-013 (onderzoek uitgevoerd), voorlopig; R-011, R-005
- Bron: het college voert het onderzoek uit overeenkomstig lid 2 tot en met 8, en lid 8 is het
  verstrekken van de schriftelijke weergave: B-001 art. 2.3.2 lid 1 en 8 [F]. "Uitgevoerd =
  verstrekt": R-013, `besluiten-briefing-d.md` punt 1; ADR-0028 [P]. De consulent ziet het bij de
  zaak: R-013, R-011 [P]. Doel `onderzoek`: R-005 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling`, meldingsdatum 2026-11-02 (maandag), einde onderzoekstermijn 2026-12-14
  (maandag), en is toegewezen aan `C-15`. Van verslag `V-1` zijn alle zeven onderwerpen
  ingevuld in het concept; er is geen verstrekte versie. `C-15` bekijkt `M-1`.
- Verwacht:
  - bij `M-1` staat: onderzoek niet uitgevoerd, zonder tijdstip, zonder dag en zonder oordeel
    over de termijn;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling `raadplegen`,
    objecttype `melding`, object `M-1`, actor `C-15`, doel `onderzoek`.
- Toelichting:
  - Een ingevuld concept telt niet; alleen de eerste verstrekking maakt het onderzoek
    uitgevoerd (GC-064, toelichting).
  - "Binnen de termijn" krijgt pas een waarde als het onderzoek is uitgevoerd (R-013); vóór
    die tijd staat er niets, ook geen "nee".
  - Gebouwd [F]: `onderzoekUitgevoerd` (`domain/verslag.ts`) in `MeldingInzien`
    (`melding-inzien.ts`). Getoetst in `application/voorbereiden.test.ts` (GC-052: zonder
    verslag geen uitvoering); met een ingevuld concept toetst geen test het.
  - Scenario: "Zolang het verslag niet is verstrekt, is het onderzoek niet uitgevoerd" in
    `docs/ontwerp/concept-specificaties/zaak-voorbereiden.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
