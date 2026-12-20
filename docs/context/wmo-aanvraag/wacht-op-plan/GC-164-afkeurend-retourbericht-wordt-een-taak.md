# GC-164: Een afkeurend retourbericht: een taak met de retourcode (concept)

- Regel: R-032
- Bron: B-002 IV028, OP286, OP065 [F]; K3 [P].
- Peildatum: 2027-02-16 (dinsdag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Op 2027-02-08 (maandag) om 10:15 Nederlandse tijd deed `P-1` aanvraag `A-1` voor `hulp
  bij het huishouden`; het einde van de beslistermijn is 2027-02-22 (maandag). Fatima bereidde conceptbeschikking
  `BES-1` voor: toekenning van `hulp bij het huishouden` in natura, ingangsdatum 2027-03-01, einddatum 2027-08-31, 3
  uur per week, met een motivering. Tara keurde `BES-1` goed en maakte haar op 2027-02-15 (maandag) om 11:00 bekend.
  De aanbieder van Vlietdorp is `AANB-1` (synthetisch). `UB-1` is verzonden op 2027-02-15. Op 2027-02-16 komt een
  retourbericht (WMO302) binnen dat `UB-1` afkeurt met een retourcode (synthetisch: `0001`).
- Verwacht:
  1. Meteen ontstaat één open taak van de soort `retourbericht` bij `M-1`, met de aanleiding `afgekeurd` en retourcode
     `0001`, eigenaar `C-15`.
  2. `UB-1` geldt als niet verzonden; de toewijzing houdt haar toewijzingsnummer. [F] B-002 OP286, IV066
  3. In de audittrail komt precies één regel bij voor het verwerken: actor de systeemactor, doel `levering door
     aanbieder`, object `UB-1`. [P] K6
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - Welke retourcodes de nagebootste keten geeft, is synthetisch; de echte codelijst is op 2026-12-10 niet gelezen
    (stap C1).
  - De taak wacht niet op het einde van de retourtermijn.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
