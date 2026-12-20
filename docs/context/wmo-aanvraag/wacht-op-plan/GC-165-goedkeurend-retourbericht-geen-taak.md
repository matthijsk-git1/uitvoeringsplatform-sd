# GC-165: Een goedkeurend retourbericht: geen taak (concept)

- Regel: R-032
- Bron: B-002 IV028 (zonder retourcodes: volledig goedgekeurd) [F]; K6 [P].
- Peildatum: 2027-02-19 (vrijdag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Op 2027-02-08 (maandag) om 10:15 Nederlandse tijd deed `P-1` aanvraag `A-1` voor `hulp
  bij het huishouden`; het einde van de beslistermijn is 2027-02-22 (maandag). Fatima bereidde conceptbeschikking
  `BES-1` voor: toekenning van `hulp bij het huishouden` in natura, ingangsdatum 2027-03-01, einddatum 2027-08-31, 3
  uur per week, met een motivering. Tara keurde `BES-1` goed en maakte haar op 2027-02-15 (maandag) om 11:00 bekend.
  De aanbieder van Vlietdorp is `AANB-1` (synthetisch). `UB-1` is verzonden op 2027-02-15. Op 2027-02-16 komt een
  retourbericht zonder retourcodes binnen.
- Verwacht:
  1. Er ontstaat geen taak, ook niet op 2027-02-19, de dag na de retourtermijn.
  2. In de audittrail komt precies één regel bij voor het verwerken: actor de systeemactor, doel `levering door
     aanbieder`, object `UB-1`.
  3. Bij `M-1` staat dat de toewijzing door de aanbieder is ontvangen.
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - Het retourbericht bevat bij goedkeuring geen cliënt (OP065); de auditregel gaat over het bericht en de toewijzing
    die het raakt.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
