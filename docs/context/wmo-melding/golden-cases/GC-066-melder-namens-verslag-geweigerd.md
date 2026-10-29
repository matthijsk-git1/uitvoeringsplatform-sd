# GC-066: Wie de melding namens een ander deed, ziet het verslag niet

- Regel: D-R06 (inzage door de inwoner), voorlopig; R-005
- Bron: een melder namens ziet het verslag niet: ADR-0024, P3, zoals in de briefing [P].
  De cliënt is de persoon door of namens wie de melding is gedaan, en een
  vertegenwoordiger vertegenwoordigt een cliënt die zijn belangen niet redelijk kan
  waarderen: B-001 art. 1.1.1 lid 1, begripsbepalingen `cliënt` en `vertegenwoordiger`
  [F]. Een weigering van toegang is `404`, met een auditregel: R-005, ADR-0024
  [F].
  Auditvorm: K2, K3 en Q2 in `besluiten-golden-cases-personen.md` [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Persoon `P-2` deed melding `M-1` namens `P-1`. `P-1`
  kan zijn belangen zelf waarderen; `P-2` is geen vertegenwoordiger en heeft geen
  machtiging. Verslag `V-1` versie 1 is op 2026-10-26 (maandag) verstrekt aan `P-1`.
  `P-2` is ingelogd in het inwonerportaal. Op 2026-11-02 (maandag) vraagt `P-2` `V-1`
  op.
- Verwacht:
  - het antwoord is `404`;
  - het antwoord bevat geen gegevens van `V-1`, `M-1` of `P-1`;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `raadplegen geweigerd`, objecttype `verslag`, object `V-1`, actor `P-2`, doel
    `eigen zaak volgen`.
- Toelichting:
  - Overlapt met GC-026: daar vraagt de melder namens de inhoud van de melding op,
    inclusief het verslag (objecttype `melding`). Hier vraagt de melder namens het
    verslag zelf op (objecttype `verslag`), via de eigen route uit GC-065. Het verslag
    heeft een eigen route (`besluiten-briefing-d.md`, punt 13); daarom blijft deze case
    naast GC-026.
  - De cliënt is `P-1`, niet `P-2`: de wet noemt cliënt de persoon namens wie de melding
    is gedaan. Het verslag gaat naar de cliënt of diens vertegenwoordiger (lid 8), en
    `P-2` is geen van beide.
  - Een vertegenwoordiger als bedoeld in art. 1.1.1 lid 2 (bijvoorbeeld een curator of
    mentor) is een andere situatie, met een eigen case. Die regel valt buiten deze
    ronde.
  - Het doel `eigen zaak volgen` is het doel waarmee `P-2` het verslag opvroeg. Het
    geeft geen toegang (zoals GC-049).
- Opgesteld door / datum: Matthijs / 2026-10-22
