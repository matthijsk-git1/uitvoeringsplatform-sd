# V-WZ3: Een geweigerde poging staat niet in de lijst (concept)

- Regel: R-024 (voorstel, WZ12); R-005; ADR-0015 (404 met een auditregel)
- Bron: B-019 dictum 2 gaat over raadplegingen [F]; een weigering niet tonen: eigen productregel [P] (WZ4 A), met een
  [Q] voor de privacy officer.
- Peildatum: 2026-11-18 (woensdag)
- Gegeven: zoals V-WZ1. Daarnaast vraagt consulent C-20, aan wie M-1 niet is toegewezen, op 2026-11-17 (dinsdag) M-1 op.
  Hij krijgt 404 en de audittrail van Vlietdorp krijgt `raadplegen geweigerd` op M-1 met doel `onderzoek` (ADR-0015).
  Op 2026-11-18 opent Kees "Wie heeft mijn gegevens bekeken?".
- Verwacht:
  1. Kees ziet geen regel van 17 november 2026. De rest van de lijst is als in V-WZ1. [P] WZ4 A
  2. De regel `raadplegen geweigerd` blijft in de audittrail staan. [F] ADR-0012 (append-only)
- Toelichting:
  - Concept, opgesteld door de agent van spoor 10 voor de eigenaar. De golden case schrijft Matthijs.
  - C-20 kreeg niets te zien. Bij een weigering is de rol bovendien niet af te leiden uit het doel: die krijgt het doel
    van de gevraagde use case, ook zonder de rol (R-005, Q2).
  - Hetzelfde geldt voor een regel `<handeling> bezet` (ADR-0033).
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, spoor 10, 2026-12-06)
