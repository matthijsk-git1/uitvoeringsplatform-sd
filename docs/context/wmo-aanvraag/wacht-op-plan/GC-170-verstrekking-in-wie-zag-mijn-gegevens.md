# GC-170: De inwoner ziet de verstrekking aan de aanbieder (concept)

- Regel: R-031; R-024
- Bron: B-020 art. 15 lid 1 (de ontvangers) [F]; B-019 dictum 2 [F]; K6 [P]; ADR-0036.
- Peildatum: 2027-02-16 (dinsdag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Op 2027-02-08 (maandag) om 10:15 Nederlandse tijd deed `P-1` aanvraag `A-1` voor `hulp
  bij het huishouden`; het einde van de beslistermijn is 2027-02-22 (maandag). Fatima bereidde conceptbeschikking
  `BES-1` voor: toekenning van `hulp bij het huishouden` in natura, ingangsdatum 2027-03-01, einddatum 2027-08-31, 3
  uur per week, met een motivering. Tara keurde `BES-1` goed en maakte haar op 2027-02-15 (maandag) om 11:00 bekend.
  De aanbieder van Vlietdorp is `AANB-1` (synthetisch). `UB-1` is op 2027-02-15 verzonden. `P-1` opent op 2027-02-16
  "wie zag mijn gegevens".
- Verwacht:
  1. De lijst bevat voor 2027-02-15 een regel met `automatisch`, het doel van `levering door aanbieder` in gewone
     taal, en de naam van de aanbieder AANB-1.
  2. De regel noemt geen medewerker, geen tijd en geen berichtidentificatie.
  3. In de audittrail komt één regel bij voor het opvragen, zoals GC-070.
- Toelichting:
  - AANB-1 is een naam voor de lezer: de aanbieder komt uit de configuratie van de gemeente (R-031).
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - De aanbieder is een organisatie, geen medewerker; daarom mag de naam erbij (K6).
  - [Q] voor de privacy officer: de verstrekking in "wie zag mijn gegevens" (K6). De tekst van het doel komt in
    `DOEL_TEKST` (R-024).
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
