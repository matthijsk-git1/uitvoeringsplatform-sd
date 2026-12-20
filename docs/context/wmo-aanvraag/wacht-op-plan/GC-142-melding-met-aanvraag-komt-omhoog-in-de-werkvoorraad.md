# GC-142: Een melding met een aanvraag komt omhoog in de werkvoorraad (concept)

- Regel: R-027; R-003; R-002
- Bron: eigen productregel [P], besluit 8; besluit 9 van briefing D (GC-125).
- Peildatum: 2027-02-09 (dinsdag)
- Gegeven: [A] gemeente Vlietdorp; drie meldingen zijn toegewezen aan `C-15`. `M-1`: het verslag is verstrekt op
  2027-02-01 en er is een aanvraag met aanvraagdatum 2027-02-08, einde beslistermijn 2027-02-22. `M-2`:
  meldingsdatum 2027-01-18 (maandag), einde onderzoekstermijn 2027-03-01 (maandag), geen verslag. `M-3`: het verslag
  is verstrekt op 2027-02-02, geen aanvraag. Fatima bekijkt de werkvoorraad.
- Verwacht:
  1. De volgorde is `M-1`, `M-2`, `M-3`.
  2. `M-1` toont de lopende termijn `beslistermijn`, uiterste datum 2027-02-22 en termijnstatus `ruim` (13 dagen
     resterend).
  3. `M-2` toont de lopende termijn `onderzoekstermijn`, uiterste datum 2027-03-01 en termijnstatus `ruim` (20 dagen
     resterend).
  4. `M-3` toont de termijnstatus `onderzoek uitgevoerd` en staat onderaan.
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - Zonder de aanvraag stond `M-1` met `onderzoek uitgevoerd` onderaan bij `M-3` (GC-125). De sortering gebruikt de
    einddatum van de lopende termijn (R-027).
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
