# GC-182: Uitzonderen zonder reden of zonder einddatum wordt geweigerd (concept)

- Regel: R-035
- Bron: ST5 [P].
- Peildatum: 2042-02-17 (maandag)
- Gegeven: [A] gemeente Vlietdorp, met in het selectiebesluit de categorie 8.1.1 "Wmo-voorziening verstrekt":
  vijftien jaar, grondslag Wmo 2015 art. 5.3.4. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag) en hoort bij team `T-1`, met Tara als teamleider. Op 2027-02-08 (maandag) deed `P-1` aanvraag
  `A-1`. Beschikking `BES-1` is bekendgemaakt op 2027-02-15 (maandag); sindsdien is `M-1` `afgerond`. Toewijzing
  `TW-1` ging dezelfde dag naar de aanbieder en het goedkeurende retourbericht is dezelfde dag verwerkt. Daarna is
  er bij `M-1` niets meer vastgelegd. De laatste wijziging is 2027-02-15 en de vroegste dag van vernietigen
  2042-02-15 (zaterdag). Tara zondert `M-1` uit: eerst zonder reden, dan met een reden en zonder einddatum, dan met
  een reden en de einddatum 2042-02-14 (vrijdag).
- Verwacht:
  1. Alle drie worden geweigerd met `422`, elk met een auditregel.
  2. `M-1` staat nog op de lijst, zonder oordeel.
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - Een einddatum moet na de peildatum liggen.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 10, 2026-12-20)
