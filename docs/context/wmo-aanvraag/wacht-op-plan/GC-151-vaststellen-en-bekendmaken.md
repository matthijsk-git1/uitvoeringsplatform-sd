# GC-151: Vaststellen en bekendmaken: dagtekening, bericht, afgerond (concept)

- Regel: R-030; R-004; R-021
- Bron: B-007 art. 3:40, 3:41 lid 1, 2:8, 2:19 onder b, 2:10, 3:45 en 6:7 [F]; besluit 4, 6 en 9 [P].
- Peildatum: 2027-02-15 (maandag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Op 2027-02-08 (maandag) om 10:15 Nederlandse tijd deed `P-1` aanvraag `A-1` voor `hulp
  bij het huishouden`; het einde van de beslistermijn is 2027-02-22 (maandag). Fatima bereidde conceptbeschikking
  `BES-1` voor: toekenning van `hulp bij het huishouden` in natura, ingangsdatum 2027-03-01, einddatum 2027-08-31, 3
  uur per week, met een motivering. Tara keurde `BES-1` goed. Tara stelt vast en maakt bekend op 2027-02-15 om 11:00
  Nederlandse tijd. Handeling: `vaststellen en bekendmaken`.
- Verwacht:
  1. BES-1 ligt vast met dagtekening 2027-02-15 en stand `bekendgemaakt`; ze verandert daarna niet meer. [F] B-007
     art. 3:40
  2. Voor `P-1` ontstaat een bericht van de soort `beschikking` met de volledige tekst, toegankelijk op 2027-02-15 om
     11:00. [F] B-007 art. 2:19 onder b
  3. De status van `M-1` is `afgerond`; `M-1` staat niet meer in de werkvoorraad van `C-15` en niet in de
     teamwerkvoorraad. [P] besluit 4
  4. In de audittrail komt precies één regel bij voor de handeling: `vaststellen en bekendmaken`, objecttype
     `beschikking`, object `A-1`, actor Tara, doel `besluit nemen`.
  5. De kennisgever stuurt binnen 48 uur een kennisgeving; ze noemt dat het om een beschikking gaat, dat bezwaar kan
     binnen zes weken, en de laatste dag 2027-03-30 (dinsdag). [F] B-007 art. 2:10 lid 1 en 2, 6:7 en 6:8 lid 1; [A]
     de laatste dag
- Toelichting:
  - BES-1 is een naam voor de lezer: de beschikking heeft geen eigen ID, en het object in de audit is de aanvraag
    `A-1` (ADR-0037).
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - De laatste dag van de bezwaartermijn [A]: de termijn begint de dag na de bekendmaking (art. 6:8 lid 1) en duurt
    zes weken (art. 6:7), dus tot en met 2027-02-15 + 42 dagen = 2027-03-29 (maandag). Dat is tweede paasdag;
    volgens Atw art. 1 schuift het einde naar dinsdag 2027-03-30. [Q] voor de juridische toets of de kennisgeving
    een datum moet noemen of alleen "zes weken" (R-030).
  - Alles gebeurt in één transactie: de beschikking, het bericht, de status en (stap 9) de toewijzing.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
