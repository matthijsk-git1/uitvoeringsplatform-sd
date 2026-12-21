# GC-188: De auditregels van een vernietigde zaak blijven (concept)

- Regel: R-036; R-024
- Bron: ST6 [P]; de harde regel over de audittrail (LES-0009).
- Peildatum: 2042-02-18 (dinsdag)
- Gegeven: [A] gemeente Vlietdorp, met in het selectiebesluit de categorie 8.1.1 "Wmo-voorziening verstrekt":
  vijftien jaar, grondslag Wmo 2015 art. 5.3.4. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag) en hoort bij team `T-1`, met Tara als teamleider. Op 2027-02-08 (maandag) deed `P-1` aanvraag
  `A-1`. Beschikking `BES-1` is bekendgemaakt op 2027-02-15 (maandag); sindsdien is `M-1` `afgerond`. Toewijzing
  `TW-1` ging dezelfde dag naar de aanbieder en het goedkeurende retourbericht is dezelfde dag verwerkt. Daarna is
  er bij `M-1` niets meer vastgelegd. De laatste wijziging is 2027-02-15 en de vroegste dag van vernietigen
  2042-02-15 (zaterdag). Op 2042-02-17 (maandag) gaf Tara akkoord op het vernietigen van `M-1`. In de audit staan
  regels over `M-1` uit 2027 tot en met 2042. Het beheercommando vernietigt `M-1` op 2042-02-18.
- Verwacht:
  1. Elke auditregel over `M-1` van vóór de vernietiging staat er nog, ongewijzigd.
  2. Er is precies één auditregel bij: `vernietigen`, met het actortype `beheer`, voor `M-1`.
  3. Het aantal auditregels van Vlietdorp is gegroeid, niet gekrompen.
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - [Q] Of de auditregels later met een eigen termijn weggaan: archiefcollega en privacy officer (R-036).
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 10, 2026-12-20)
