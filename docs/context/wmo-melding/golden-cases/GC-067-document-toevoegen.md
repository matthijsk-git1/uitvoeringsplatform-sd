# GC-067: Een document toevoegen met soort, herkomst en onderwerp

- Regel: D-R07 (documenten), voorlopig; R-005
- Bron: medisch advies en offertes horen bij het onderzoek (I-004, praktijk) en
  documenten horen bij onderzoeksnotities (I-006, praktijk). Soort, herkomst, onderwerp
  en standaard niet zichtbaar voor de inwoner: eigen productregel [P]. Auditregel met
  doel: R-005, ADR-0024 [F]. Auditvorm: K2, K3 en Q2 in
  `besluiten-golden-cases-personen.md` [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling` en is toegewezen aan `C-15`. Er zijn geen documenten bij `M-1`. Op
  2026-10-19 (maandag) voegt `C-15` document `DOC-1` toe aan `M-1`, met soort `offerte`,
  herkomst `externe partij` en onderwerp `traplift`.
- Verwacht:
  - `DOC-1` is gekoppeld aan `M-1`, met soort `offerte`, herkomst `externe partij` en
    onderwerp `traplift`;
  - bij `DOC-1` staat: zichtbaar voor de inwoner `nee`;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling `toevoegen`,
    objecttype `document`, object `DOC-1`, actor `C-15`, doel `onderzoek`.
- Toelichting:
  - Gekozen opties [P]: soort uit een vaste lijst (`medisch advies`, `offerte`,
    `persoonlijk plan`, `overig`); herkomst uit een vaste lijst (`inwoner`, `consulent`,
    `externe partij`); onderwerp in een korte vrije tekst. Zie
    `besluiten-briefing-d.md`, punt 7.
  - Gekozen optie bij open vraag 6 [P]: een nieuw document is standaard niet zichtbaar
    in het portaal. De consulent zet het bewust open. Zo komt geen medisch advies of
    document met gegevens van een ander per ongeluk in het portaal.
  - De herkomst bij een onderwerp in het verslag (GC-054) kan naar dit document
    verwijzen.
- Opgesteld door / datum: Matthijs / 2026-10-23
