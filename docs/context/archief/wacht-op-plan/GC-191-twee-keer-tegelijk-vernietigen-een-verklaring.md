# GC-191: Twee keer tegelijk vernietigen geeft één verklaring (concept)

- Regel: R-036
- Bron: ADR-0033; LES-0015.
- Peildatum: 2042-02-18 (dinsdag)
- Gegeven: [A] gemeente Vlietdorp, met in het selectiebesluit de categorie 8.1.1 "Wmo-voorziening verstrekt":
  vijftien jaar, grondslag Wmo 2015 art. 5.3.4. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag) en hoort bij team `T-1`, met Tara als teamleider. Op 2027-02-08 (maandag) deed `P-1` aanvraag
  `A-1`. Beschikking `BES-1` is bekendgemaakt op 2027-02-15 (maandag); sindsdien is `M-1` `afgerond`. Toewijzing
  `TW-1` ging dezelfde dag naar de aanbieder en het goedkeurende retourbericht is dezelfde dag verwerkt. Daarna is
  er bij `M-1` niets meer vastgelegd. De laatste wijziging is 2027-02-15 en de vroegste dag van vernietigen
  2042-02-15 (zaterdag). Op 2042-02-17 (maandag) gaf Tara akkoord op het vernietigen van `M-1`. Het beheercommando
  wordt op 2042-02-18 twee keer tegelijk gestart voor Vlietdorp.
- Verwacht:
  1. `M-1` is vernietigd.
  2. Er is precies één verklaring van vernietiging voor `M-1` en precies één auditregel `vernietigen`.
  3. Geen van beide runs eindigt met een fout zonder auditregel.
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - De test gebruikt twee echte transacties en `pg_blocking_pids` (LES-0015).
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 10, 2026-12-20)
