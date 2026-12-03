# GC-036: Melding net na middernacht, nog vrijdag in UTC

- Regel: R-001
- Bron: B-007 art. 2:20; B-001 art. 2.3.2 lid 1 en 2; B-006 art. 1 lid 1; besluit B4 (Nederlandse tijd); vraag 1: optie A
- Peildatum: 2026-10-21 (woensdag)
- Gegeven: Kees de Hoop (P-1, `BSN-A`) meldt in het portaal van Vlietdorp dat hij door zijn beperking hulp nodig heeft bij het huishouden. De melding (M-1) bereikt het systeem van Vlietdorp op 2026-11-21 (zaterdag) om 00:30 Nederlandse tijd. Dat is 2026-11-20 (vrijdag) 23:30 UTC. Handeling: `melding indienen`.
- Verwacht:
  1. De meldingsdatum van M-1 is 2026-11-21 (zaterdag). [F] B-007 art. 2:20; besluit B4
  2. De wettelijke plangelegenheid voor M-1 loopt tot en met 2026-11-30 (maandag). [F] B-001 art. 2.3.2 lid 2; B-006 art. 1 lid 1 (vraag 1: optie A)
- Toelichting:
  - In november geldt wintertijd: Nederlandse tijd is UTC+1. Een systeem dat de datum uit een UTC-tijdstempel haalt, komt op 2026-11-20 (vrijdag) uit. Besluit B4 zegt: de dag in Nederlandse tijd telt.
  - Verwachting 2 maakt de fout zichtbaar: met de foute dag 0 loopt de plangelegenheid tot 2026-11-27 (vrijdag) in plaats van 2026-11-30 (maandag). De onderzoeksdatum is in beide gevallen 2027-01-04 (maandag) en vangt de fout niet.
  - Een zomertijdvariant (UTC+2) is zinvol voor later, bijvoorbeeld een melding op 2027-04-03 (zaterdag) om 01:30 Nederlandse tijd, dat is 2027-04-02 (vrijdag) 23:30 UTC.
- Opgesteld door / datum: Matthijs / 2026-10-21
