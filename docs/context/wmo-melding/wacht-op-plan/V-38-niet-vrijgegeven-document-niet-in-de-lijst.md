# GC-112: Een document dat niet is vrijgegeven, staat niet in de lijst van het portaal

- Regel: R-018 (documenten bij een melding), voorlopig; R-005
- Bron: een nieuw document is niet zichtbaar voor de inwoner; in het portaal ziet alleen de cliënt
  de vrijgegeven documenten, met doel `eigen zaak volgen` en een auditregel `raadplegen` per
  document: R-018, `besluiten-briefing-d.md` punt 7 [P]. Een portaalkeuze, geen weigering van het
  inzagerecht van B-001 art. 5.3.2 (GC-068) [P]. Auditregel met doel: R-005, ADR-0024 [F].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling` en is toegewezen aan `C-15`. Bij `M-1` horen twee documenten:
  - `DOC-1`, soort `offerte`, herkomst `externe partij`, zichtbaar voor de inwoner `nee`;
  - `DOC-3`, soort `overig`, herkomst `consulent`, op 2026-11-10 vrijgegeven door `C-15`.

  `P-1` bekijkt de documenten bij `M-1` in het portaal.
- Verwacht:
  - de lijst noemt `DOC-3` en niet `DOC-1`;
  - bij `DOC-3` staat geen herkomst en niet wie het toevoegde;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling `raadplegen`,
    objecttype `document`, object `DOC-3`, actor `P-1`, doel `eigen zaak volgen`;
  - er komt geen regel bij met object `DOC-1`.
- Toelichting:
  - GC-067 toetst dat `DOC-1` bij het toevoegen niet zichtbaar is; GC-068 dat ophalen van een
    niet vrijgegeven document wordt geweigerd. Deze case dat het ook niet in de lijst staat.
  - Wat niet in de lijst staat, is niet geraadpleegd; daarom geen auditregel voor `DOC-1`.
  - Gebouwd [F]: `documenten-inwoner.ts`. Getoetst in `application/documenten-inwoner.test.ts`
    ("de lijst: alleen wat is vrijgegeven, zonder herkomst; per document een auditregel") en
    `documenten.integratie.test.ts` ("Kees ziet alleen het vrijgegeven document").
  - Scenario: "De consulent voegt een document toe; de inwoner ziet het pas na het vrijgeven" in
    `tests/specificaties/documenten.feature` (de [Q] bij de lijst van het portaal).
- Opgesteld door / datum: voorstel, nog niet beoordeeld
