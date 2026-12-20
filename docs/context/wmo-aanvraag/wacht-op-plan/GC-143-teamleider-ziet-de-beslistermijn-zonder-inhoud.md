# GC-143: De teamleider ziet de beslistermijn in de teamwerkvoorraad, zonder inhoud (concept)

- Regel: R-027; R-005
- Bron: eigen productregel [P], besluit 8; T4 (GC-016).
- Peildatum: 2027-02-17 (woensdag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Op 2027-02-08 (maandag) om 10:15 Nederlandse tijd deed `P-1` aanvraag `A-1` voor `hulp
  bij het huishouden`; het einde van de beslistermijn is 2027-02-22 (maandag). Tara, teamleider van het team van
  `M-1`, bekijkt de teamwerkvoorraad.
- Verwacht:
  1. `M-1` staat in de teamwerkvoorraad met de lopende termijn `beslistermijn`, uiterste datum 2027-02-22 en
     termijnstatus `let op` (5 dagen resterend).
  2. De regel bevat de vaste velden van GC-016 en niet de gevraagde voorziening, de hulpvraag, het verslag of de naam
     van de cliënt.
  3. In de audittrail komt precies één regel bij voor `M-1`: handeling `raadplegen`, doel `termijnen bewaken`, actor
     Tara.
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - De grondslag van `termijnen bewaken` noemt al art. 2.3.5 lid 2 (`doel.ts`).
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
