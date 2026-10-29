# GC-068: De inwoner ziet een niet-vrijgegeven medisch advies niet in het portaal

- Regel: D-R06 (inzage door de inwoner), D-R07 (documenten), voorlopig; R-005
- Bron: zichtbaarheid in het portaal: eigen productregel [P]. Een weigering van toegang
  is `404`, met een auditregel: R-005, ADR-0024 [F]. Besloten in `besluiten-briefing-d.md`,
  punt 7. Inzagerecht van de betrokkene: B-001
  art. 5.3.2 [F; art. 5.3.2–5.3.5 gelezen volgens het bronregister]. Auditvorm: K2, K3
  en Q2 in `besluiten-golden-cases-personen.md` [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling` en is toegewezen aan `C-15`. Bij `M-1` hoort document `DOC-2`, soort
  `medisch advies`, herkomst `externe partij`, zichtbaar voor de inwoner `nee`. `P-1` is
  ingelogd in het inwonerportaal. Op 2026-11-02 (maandag) vraagt `P-1` `DOC-2` op.
- Verwacht:
  - het antwoord is `404`;
  - het antwoord bevat geen inhoud of gegevens van `DOC-2`;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `raadplegen geweigerd`, objecttype `document`, object `DOC-2`, actor `P-1`, doel
    `eigen zaak volgen`.
- Toelichting:
  - Gekozen optie bij open vraag 6 [P]: de inwoner ziet in het portaal het verslag
    (GC-065) en documenten die de consulent heeft opengezet. Niet elk document
    automatisch.
  - Dit is geen weigering van het wettelijke inzagerecht. Een medisch advies over de
    inwoner is niet per definitie geheim; ook dit advies kan de consulent openzetten.
    Een formeel inzageverzoek (art. 5.3.2) verloopt via een eigen afhandeling, die niet
    met `404` beantwoord mag worden. Die afhandeling valt buiten deze ronde.
  - Volgens het bronregister kent art. 5.3.2–5.3.5 leeftijdsgrenzen en geen
    verstrekking aan anderen zonder toestemming, maar geen uitzondering voor een medisch
    advies over de inwoner zelf. Deze `404` is dus een portaalkeuze, geen wettelijke
    weigering. Zie `twijfels-briefing-d.md`.
- Opgesteld door / datum: Matthijs / 2026-10-23
