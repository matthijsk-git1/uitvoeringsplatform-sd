# GC-186: Vernietigen: wat weggaat en wat de verklaring noemt (concept)

- Regel: R-036
- Bron: B-022 art. 5.3 [F]; B-038 art. 4.2 [F]; ST5 [P].
- Peildatum: 2042-02-18 (dinsdag)
- Gegeven: [A] gemeente Vlietdorp, met in het selectiebesluit de categorie 8.1.1 "Wmo-voorziening verstrekt":
  vijftien jaar, grondslag Wmo 2015 art. 5.3.4. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag) en hoort bij team `T-1`, met Tara als teamleider. Op 2027-02-08 (maandag) deed `P-1` aanvraag
  `A-1`. Beschikking `BES-1` is bekendgemaakt op 2027-02-15 (maandag); sindsdien is `M-1` `afgerond`. Toewijzing
  `TW-1` ging dezelfde dag naar de aanbieder en het goedkeurende retourbericht is dezelfde dag verwerkt. Daarna is
  er bij `M-1` niets meer vastgelegd. De laatste wijziging is 2027-02-15 en de vroegste dag van vernietigen
  2042-02-15 (zaterdag). Op 2042-02-17 (maandag) gaf Tara akkoord op het vernietigen van `M-1`. Bij `M-1` horen
  verslag `V-1`, document `D-1` met één versie in de objectopslag, aanvraag `A-1`, `BES-1`, `TW-1` en het bericht
  `UB-1` in de uitgaande wachtrij. `P-1` heeft ook melding `M-3`. Het beheercommando draait op 2042-02-18.
- Verwacht:
  1. `M-1`, V-1, D-1, A-1, BES-1, TW-1, UB-1 en de berichten en taken van `M-1` bestaan niet meer in de
     database.
  2. Het object van D-1 bestaat niet meer in de bucket van Vlietdorp, in geen enkele versie.
  3. Er is één verklaring van vernietiging voor `M-1`: de categorie `8.1.1`, de grondslag, de laatste wijziging
     2027-02-15, de vroegste dag 2042-02-15, het tijdstip, het systeem, de wijze, het akkoord van Tara en het aantal
     documenten (1).
  4. De verklaring bevat geen naam, geen BSN, geen adres en geen tekst uit de zaak.
  5. `P-1` ziet `M-1` niet meer in het portaal; `M-3` wel.
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - Welke velden de verklaring precies heeft, legt ADR-0041 vast.
  - V-1, D-1, A-1, BES-1, TW-1 en UB-1 zijn namen voor de lezer en staan in "Verwacht" niet tussen backticks: dat
    alles weg is, toetst `vernietigen.integratie.test.ts` per tabel tegen de database, met eigen ID's
    (aangepast 2026-12-21, toen de case een GC-nummer kreeg).
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 10, 2026-12-20)
