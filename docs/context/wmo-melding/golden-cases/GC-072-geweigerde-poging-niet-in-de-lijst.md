# GC-072: Een geweigerde poging staat niet in de lijst

- Regel: R-024; R-005; ADR-0015 (404 met een auditregel)
- Bron: B-019 dictum 2 gaat over raadplegingen [F]; een weigering niet tonen: eigen productregel [P] (WZ4 A; besloten
  door Matthijs, 2026-12-07). [Q] Voor de privacy officer: is een geweigerde poging een verwerking die de inwoner moet
  zien?
- Peildatum: 2026-11-18 (woensdag)
- Gegeven: zoals GC-070. Daarnaast vraagt consulent C-20, aan wie M-1 niet is toegewezen, op 2026-11-17 (dinsdag) om
  10:00 M-1 op. Hij krijgt 404 en de audittrail van Vlietdorp krijgt `raadplegen geweigerd` op M-1, actor C-20, doel
  `onderzoek`. Op 2026-11-18 om 15:00 opent Kees "Wie zag mijn gegevens?".
- Verwacht:
  1. Kees krijgt geen regel met datum 2026-11-17. De rest van de lijst is als in GC-070.
  2. De regel `raadplegen geweigerd` blijft in de audittrail staan.
- Toelichting:
  - C-20 kreeg niets te zien. Bij een weigering is de rol bovendien niet af te leiden uit het doel (R-005, Q2).
  - Hetzelfde geldt voor een regel `<handeling> bezet` (ADR-0033).
- Opgesteld door / datum: Matthijs / 2026-12-07
