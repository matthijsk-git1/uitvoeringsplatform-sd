# GC-141: De termijnstatus van de beslistermijn op de grenzen (concept)

- Regel: R-027; R-026
- Bron: eigen productregel [P], besluit 8.
- Peildatum: 2027-02-16, 2027-02-17, 2027-02-21, 2027-02-22 en 2027-02-23
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Op 2027-02-08 (maandag) om 10:15 Nederlandse tijd deed `P-1` aanvraag `A-1` voor `hulp
  bij het huishouden`; het einde van de beslistermijn is 2027-02-22 (maandag). Fatima bekijkt de werkvoorraad op
  vijf peildatums.
- Verwacht:
  1. Peildatum 2027-02-16 (dinsdag): `ruim` (6 dagen resterend), lopende termijn `beslistermijn`, uiterste datum
     2027-02-22.
  2. Peildatum 2027-02-17 (woensdag): `let op` (5 dagen resterend).
  3. Peildatum 2027-02-21 (zondag): `let op` (1 dag resterend).
  4. Peildatum 2027-02-22 (maandag): `vandaag` (0 dagen resterend).
  5. Peildatum 2027-02-23 (dinsdag): `verstreken` (-1 dag resterend).
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - De grenzen van de beslistermijn zijn 5 dagen, niet de 14 van R-002: met 14 zou elke aanvraag vanaf dag 0 `let op`
    zijn (besluit 8).
  - Resterende dagen zijn kalenderdagen tot het einde na een verschuiving, zoals bij R-002 (GC-010).
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
