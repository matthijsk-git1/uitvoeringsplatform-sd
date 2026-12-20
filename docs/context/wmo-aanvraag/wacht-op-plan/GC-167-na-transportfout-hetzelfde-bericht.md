# GC-167: Na een transportfout: hetzelfde bericht met dezelfde identificatie (concept)

- Regel: R-033
- Bron: B-002 TR056, OP286 [F]; K4 [P].
- Peildatum: 2027-02-15 (maandag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Op 2027-02-08 (maandag) om 10:15 Nederlandse tijd deed `P-1` aanvraag `A-1` voor `hulp
  bij het huishouden`; het einde van de beslistermijn is 2027-02-22 (maandag). Fatima bereidde conceptbeschikking
  `BES-1` voor: toekenning van `hulp bij het huishouden` in natura, ingangsdatum 2027-03-01, einddatum 2027-08-31, 3
  uur per week, met een motivering. Tara keurde `BES-1` goed en maakte haar op 2027-02-15 (maandag) om 11:00 bekend.
  De aanbieder van Vlietdorp is `AANB-1` (synthetisch). De nagebootste keten geeft bij de eerste poging een
  technische fout en neemt de tweede poging aan.
- Verwacht:
  1. De tweede poging biedt hetzelfde bericht `UB-1` aan, met dezelfde berichtidentificatie en hetzelfde
     toewijzingsnummer.
  2. Er is na afloop één bericht in de wachtrij en één verstrekking in de audittrail, niet twee.
  3. Er ontstaat geen taak door de transportfout zelf.
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - Elke poging wordt vastgelegd bij het bericht, zoals bij de kennisgever (ADR-0031); de verstrekking telt pas als
    het bericht is aangenomen [P].
  - Hoe vaak en hoe lang de verzender opnieuw probeert, komt in ADR-0038.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
