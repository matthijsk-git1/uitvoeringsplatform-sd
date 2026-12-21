# GC-177: Een document, het verslag en een bericht nemen de categorie van de zaak over (concept)

- Regel: R-034; R-018
- Bron: B-052 par. 1.5 [F]; B-038 art. 2.5 [F].
- Peildatum: 2027-03-01 (maandag)
- Gegeven: [A] gemeente Vlietdorp, met in het selectiebesluit de categorie 8.1.1 "Wmo-voorziening verstrekt":
  vijftien jaar, grondslag Wmo 2015 art. 5.3.4. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag) en hoort bij team `T-1`, met Tara als teamleider. Op 2027-02-08 (maandag) deed `P-1` aanvraag
  `A-1`. Beschikking `BES-1` is bekendgemaakt op 2027-02-15 (maandag); sindsdien is `M-1` `afgerond`. Toewijzing
  `TW-1` ging dezelfde dag naar de aanbieder en het goedkeurende retourbericht is dezelfde dag verwerkt. Daarna is
  er bij `M-1` niets meer vastgelegd. Bij `M-1` horen document `D-1`, toegevoegd op 2027-01-20 (woensdag), verslag
  `V-1` met twee versies, en het bericht `beschikking`.
- Verwacht:
  1. `D-1`, beide versies van het verslag V-1 en het bericht hebben de categorie `8.1.1` en de grondslag van `M-1`.
  2. Hun vroegste dag van vernietigen is 2042-02-15, de dag van de zaak; niet vijftien jaar na 2027-01-20.
  3. De werkplek toont bij de documenten de categorie, de grondslag en de vroegste dag.
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - De Object Lock van `D-1` loopt vijftien jaar vanaf het opslaan en is dus eerder voorbij dan de bewaartermijn; de
    lock is een ondergrens, niet de termijn (ADR-0030, aan te vullen in ADR-0040).
  - Alleen een document toont zijn bewaring in een antwoord; een versie van het verslag en een bericht gaan mee met
    de zaak. Daarom staat V-1 in "Verwacht" niet tussen backticks (aangepast 2026-12-21, toen de case een GC-nummer
    kreeg).
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 10, 2026-12-20)
