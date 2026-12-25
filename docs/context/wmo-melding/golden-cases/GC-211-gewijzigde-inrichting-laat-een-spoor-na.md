# GC-211: Een gewijzigde instelling laat een spoor na

- Regel: R-050
- Bron: eigen productregel [P], besloten door Matthijs op 2026-12-24 (ADR-0051; AUD-015); B-020 art. 5 lid 2 [F] als achtergrond.
- Peildatum: n.v.t.
- Gegeven: [A] een gemeente waar elk besluit wordt getoetst: de instelling `toets` staat op `altijd`. De beheerrol van de database zet haar op
  `nooit`, buiten de toepassing om.
- Verwacht:
  1. De geschiedenis van de inrichting heeft een regel erbij: van `altijd` naar `nooit`, met wie en wanneer.
  2. De audittrail heeft een regel `wijzigen` erbij, met het doel `inrichting beheren` en zonder de waarden.
- Toelichting:
  - De test is een geval in `scripts/ci/test-herstel-schema.sh`, met een echte database. Daar staat ook wat een herstel ermee doet.
- Opgesteld door / datum: Claude Code / 2026-12-24
