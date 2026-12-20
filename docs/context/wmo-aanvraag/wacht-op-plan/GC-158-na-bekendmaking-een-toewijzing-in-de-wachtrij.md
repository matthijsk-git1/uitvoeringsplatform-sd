# GC-158: Na bekendmaking: één toewijzing, één bericht in de wachtrij (concept)

- Regel: R-031; R-005
- Bron: B-001 art. 5.2.1 lid 1 en lid 2 onder a [F]; B-007 art. 3:40 [F]; B-002 (WMO301), OP086, TR332 [F]; K1, K6
  en K9 [P].
- Peildatum: 2027-02-15 (maandag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Op 2027-02-08 (maandag) om 10:15 Nederlandse tijd deed `P-1` aanvraag `A-1` voor `hulp
  bij het huishouden`; het einde van de beslistermijn is 2027-02-22 (maandag). Fatima bereidde conceptbeschikking
  `BES-1` voor: toekenning van `hulp bij het huishouden` in natura, ingangsdatum 2027-03-01, einddatum 2027-08-31, 3
  uur per week, met een motivering. Tara keurde `BES-1` goed en maakt haar bekend op 2027-02-15 om 11:00. De
  aanbieder van Vlietdorp is `AANB-1` (synthetisch).
- Verwacht:
  1. In dezelfde transactie ontstaat toewijzing `TW-1` bij BES-1, met één toewijzingsnummer, voor `hulp bij het
     huishouden`, ingangsdatum 2027-03-01, einddatum 2027-08-31, 3 uur per week. [P] K1, K9
  2. In de uitgaande wachtrij van Vlietdorp staat één bericht `UB-1` van de soort `WMO301` voor AANB-1, met een
     eigen berichtidentificatie.
  3. Voor het maken van de toewijzing komt precies één regel bij: handeling `toewijzen`, objecttype `toewijzing`,
     object `TW-1`, actor de systeemactor, doel `levering door aanbieder`. [P] K1; de naam van de handeling in
     ADR-0038
  4. Zodra de verzender `UB-1` verstuurt, komt er één auditregel voor de verstrekking bij: de systeemactor, doel
     `levering door aanbieder`, object `UB-1`. Uit die regel leidt "wie zag mijn gegevens" voor P-1 de verstrekking
     aan de aanbieder af. [P] K6
- Toelichting:
  - AANB-1 is een naam voor de lezer: de aanbieder komt uit de configuratie van de gemeente (R-031).
  - BES-1 is een naam voor de lezer: de beschikking heeft geen eigen ID, en het object in de audit is de aanvraag
    `A-1` (ADR-0037).
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - De toewijzingsdatum en -tijd in het bericht zijn het tijdstip van bekendmaken [P] (R-031).
  - In Heuvelstad gaat het net zo, met de aanbieder en het product van Heuvelstad.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
