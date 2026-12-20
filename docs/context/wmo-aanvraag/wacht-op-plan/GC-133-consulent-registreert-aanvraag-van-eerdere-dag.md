# GC-133: De consulent registreert een aanvraag van een eerdere dag (concept)

- Regel: R-025; R-026
- Bron: B-001 art. 2.3.5 lid 2 ("na ontvangst") [F]; B-007 art. 4:1 [F]; besluit 1, route D [P].
- Peildatum: 2027-02-10 (woensdag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Op 2027-02-08 (maandag) kwam per post een ondertekende aanvraag van `P-1` binnen voor
  `hulp bij het huishouden`. Fatima registreert haar op 2027-02-10 (woensdag) met de dag van ontvangst 2027-02-08 en
  de weg `post`. Handeling: `aanvraag registreren`.
- Verwacht:
  1. Er ontstaat aanvraag `A-1` met aanvraagdatum 2027-02-08, niet 2027-02-10. [F] B-001 art. 2.3.5 lid 2; [P] besluit
     1
  2. Het einde van de beslistermijn is 2027-02-22 (maandag).
  3. Omdat `P-1` al instemde met het portaal, ontstaat de ontvangstbevestiging ook als bericht; zonder instemming
     ontstaat er geen bericht en slaagt het registreren toch. [P] zoals GC-120 en GC-121
  4. In de audittrail komt precies één regel bij: handeling `aanvraag registreren`, objecttype `aanvraag`, object
     `A-1`, actor `C-15`, doel `besluit voorbereiden`. [P]
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - Het tijdstip van registreren wordt apart bewaard; de aanvraagdatum is de dag van ontvangst (R-025).
  - Een andere consulent dan `C-15` krijgt HTTP 404 met een auditregel, zoals bij de andere routes van de melding.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
