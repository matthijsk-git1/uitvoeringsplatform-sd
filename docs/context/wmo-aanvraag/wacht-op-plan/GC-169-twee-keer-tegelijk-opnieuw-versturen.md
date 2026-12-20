# GC-169: Twee keer tegelijk opnieuw versturen: één bericht (concept)

- Regel: R-033
- Bron: K4 [P]; ADR-0033, LES-0015.
- Peildatum: 2027-02-17 (woensdag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Op 2027-02-08 (maandag) om 10:15 Nederlandse tijd deed `P-1` aanvraag `A-1` voor `hulp
  bij het huishouden`; het einde van de beslistermijn is 2027-02-22 (maandag). Fatima bereidde conceptbeschikking
  `BES-1` voor: toekenning van `hulp bij het huishouden` in natura, ingangsdatum 2027-03-01, einddatum 2027-08-31, 3
  uur per week, met een motivering. Tara keurde `BES-1` goed en maakte haar op 2027-02-15 (maandag) om 11:00 bekend.
  De aanbieder van Vlietdorp is `AANB-1` (synthetisch). `UB-1` is afgekeurd. Twee verzoeken om opnieuw versturen
  voor `TW-1` komen tegelijk binnen.
- Verwacht:
  1. Er ontstaat precies één nieuw bericht `UB-2`.
  2. Het andere verzoek krijgt HTTP 409, met een auditregel `opnieuw versturen geweigerd`.
  3. `TW-1` heeft nog steeds één toewijzingsnummer.
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - Te toetsen met twee echte transacties en `pg_blocking_pids`, niet met `pg_sleep` (LES-0015).
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
