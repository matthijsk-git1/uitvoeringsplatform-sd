# GC-189: Een herstel uit een oudere back-up brengt een vernietigde zaak niet terug (concept)

- Regel: R-036
- Bron: ST7 [P]; B-052 par. 1.4 [F]: ook kopieën niet meer beschikbaar.
- Peildatum: 2042-02-24 (maandag)
- Gegeven: [A] gemeente Vlietdorp, met in het selectiebesluit de categorie 8.1.1 "Wmo-voorziening verstrekt":
  vijftien jaar, grondslag Wmo 2015 art. 5.3.4. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag) en hoort bij team `T-1`, met Tara als teamleider. Op 2027-02-08 (maandag) deed `P-1` aanvraag
  `A-1`. Beschikking `BES-1` is bekendgemaakt op 2027-02-15 (maandag); sindsdien is `M-1` `afgerond`. Toewijzing
  `TW-1` ging dezelfde dag naar de aanbieder en het goedkeurende retourbericht is dezelfde dag verwerkt. Daarna is
  er bij `M-1` niets meer vastgelegd. De laatste wijziging is 2027-02-15 en de vroegste dag van vernietigen
  2042-02-15 (zaterdag). Op 2042-02-17 (maandag) gaf Tara akkoord op het vernietigen van `M-1`. Van 2042-02-17 is er
  een back-up van Vlietdorp, met `M-1` erin. Op 2042-02-18 (dinsdag) is `M-1` vernietigd. Op 2042-02-24 wordt de
  database teruggezet uit de back-up van 2042-02-17.
- Verwacht:
  1. Na het herstel bestaat `M-1` niet in de database.
  2. De verklaring van vernietiging van 2042-02-18 staat er nog.
  3. De auditregel `vernietigen` van 2042-02-18 staat er nog, en er is een auditregel van het herstel bij.
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - De back-up zelf bevat `M-1` nog; hoe lang een back-up blijft, is geen deel van stap 10 (R-036).
  - De test is geval 7 van `scripts/ci/test-herstel-schema.sh`, tegen een echte postgres met een back-up en een
    herstel; de dekkingstest leest daar het geval dat met `GC-189: ` begint.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 10, 2026-12-20)
