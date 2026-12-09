# GC-113: Na het vrijgeven haalt de inwoner het document op

- Regel: R-018 (documenten bij een melding), voorlopig; R-005
- Bron: de consulent geeft een document één keer vrij, met een auditregel `vrijgeven`; in het
  portaal haalt de cliënt een vrijgegeven document op, altijd als bijlage, met een auditregel
  `raadplegen` op het document pas nadat de inhoud er is: R-018, `besluiten-briefing-d.md` punt 7;
  ADR-0030 [P]. Doel `onderzoek` voor de consulent en `eigen zaak volgen` voor de inwoner: R-005,
  R-018 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling` en is toegewezen aan `C-15`. Bij `M-1` hoort `DOC-1`, soort `offerte`, herkomst
  `externe partij`, een PDF, zichtbaar voor de inwoner `nee`. `C-15` geeft `DOC-1` vrij. Daarna
  haalt `P-1` `DOC-1` op in het portaal.
- Verwacht:
  - `DOC-1` is vrijgegeven, met het tijdstip van vrijgeven;
  - `P-1` krijgt de inhoud van `DOC-1` als bijlage, byte voor byte gelijk aan wat `C-15`
    toevoegde;
  - in de audittrail van Vlietdorp komen precies twee regels bij, beide met objecttype
    `document` en object `DOC-1`: eerst handeling `vrijgeven`, actor `C-15`, doel `onderzoek`;
    dan handeling `raadplegen`, actor `P-1`, doel `eigen zaak volgen`.
- Toelichting:
  - Als bijlage en nooit in de pagina: een bestand van buiten wordt niet in het portaal getoond
    (dreigingsmodel documenten).
  - De auditregel van het ophalen komt pas als de inhoud uit de objectopslag is gelezen; lukt
    dat niet, dan is er niets geraadpleegd.
  - Gebouwd [F]: `documenten-consulent.ts` (vrijgeven) en `documenten-inwoner.ts` (ophalen).
    Getoetst in `application/documenten.test.ts` ("vrijgeven: één keer, met een auditregel"),
    `application/documenten-inwoner.test.ts` ("een vrijgegeven document ophalen: de inhoud, dan de
    auditregel") en `documenten.integratie.test.ts` ("Kees ziet alleen het vrijgegeven document en
    haalt het op, als bijlage").
  - Scenario: "Na het vrijgeven haalt de inwoner het document op" in
    `tests/specificaties/documenten.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
