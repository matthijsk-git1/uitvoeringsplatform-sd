# GC-181: De teamleider ziet de lijst van de eigen teams, zonder inhoud

- Regel: R-035; R-005
- Bron: ST5 [P]; ADR-0020.
- Peildatum: 2042-02-17 (maandag)
- Gegeven: [A] gemeente Vlietdorp, met in het selectiebesluit de categorie 8.1.1 "Wmo-voorziening verstrekt":
  vijftien jaar, grondslag Wmo 2015 art. 5.3.4. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag) en hoort bij team `T-1`, met Tara als teamleider. Op 2027-02-08 (maandag) deed `P-1` aanvraag
  `A-1`. Beschikking `BES-1` is bekendgemaakt op 2027-02-15 (maandag); sindsdien is `M-1` `afgerond`. Toewijzing
  `TW-1`, tot en met 2028-02-29, ging dezelfde dag naar de aanbieder en het goedkeurende retourbericht is dezelfde dag verwerkt. Daarna is
  er bij `M-1` niets meer vastgelegd. De laatste wijziging is 2027-02-15 en de vroegste dag van vernietigen
  2042-02-15 (zaterdag). In Vlietdorp is er een tweede team `T-2` met een andere teamleider. Tara vraagt de
  vernietigingslijst op.
- Verwacht:
  1. Tara ziet `M-1` met het nummer van de zaak, de categorie `8.1.1`, de grondslag, de laatste wijziging
     2027-02-15, de vroegste dag 2042-02-15, het einde van de toekenning 2028-02-29 en de stand van de controle.
  2. Tara ziet geen naam, geen BSN en geen tekst uit de zaak.
  3. De teamleider van `T-2` ziet `M-1` niet.
  4. Voor Tara komt er één auditregel `raadplegen` bij voor `M-1`.
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - [Q] Het doel van deze auditregel legt ADR-0041 vast (R-035).
  - Gewijzigd op 2026-12-24 door Claude Code (AUD-085): de lijst toont ook tot en met wanneer de voorziening was toegekend.
- Opgesteld door / datum: Matthijs / 2026-12-21
