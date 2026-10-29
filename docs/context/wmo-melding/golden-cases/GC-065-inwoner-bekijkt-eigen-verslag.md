# GC-065: De inwoner bekijkt het eigen verslag

- Regel: D-R06 (inzage door de inwoner), voorlopig; R-005
- Bron: doel `eigen zaak volgen`, grondslag B-001 art. 5.3.2: R-005 [F]. De inwoner
  bekijkt het eigen verslag met dit doel: briefing [P]. Alleen verstrekte versies: eigen
  productregel [P]. Auditvorm: K2, K3 en Q2 in `besluiten-golden-cases-personen.md` [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling`. `P-1` heeft de melding zelf gedaan. Verslag `V-1` versie 1 is op
  2026-10-26 (maandag) verstrekt aan `P-1`. `P-1` is ingelogd in het inwonerportaal. Op
  2026-11-02 (maandag) opent `P-1` `V-1`.
- Verwacht:
  - het antwoord bevat `V-1` versie 1, met de zeven onderwerpen en de verstrekdatum
    2026-10-26 (maandag);
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling `raadplegen`,
    objecttype `verslag`, object `V-1`, actor `P-1`, doel `eigen zaak volgen`.
- Toelichting:
  - Het verslag heeft een eigen route in het portaal; "mijn zaak" verwijst ernaar
    (`besluiten-briefing-d.md`, punt 13).
  - [P] In het portaal ziet de inwoner alleen verstrekte versies, niet een concept dat
    de consulent nog schrijft. Vervolgcase: `P-1` opent een verslag met status `concept`
    en krijgt `404`.
  - Het portaal is niet het hele inzagerecht. Vraagt de inwoner op grond van de wet
    inzage in het hele dossier, dan is dat een eigen verzoek met een eigen afhandeling
    (zie GC-068 en `twijfels-briefing-d.md`).
- Opgesteld door / datum: Matthijs / 2026-10-22
