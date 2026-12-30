# GC-287: Welk team een wijk op een dag heeft

- Regel: R-082
- Bron: eigen productregel [P], geen wettelijke regel (R-082). Akkoord van Matthijs op 2026-12-29; ADR-0027, aanvulling 2026-12-29 over het team van een wijk.
- Peildatum: n.v.t.
- Gegeven: voor wijk `051801` in gemeente Vlietdorp is dit vastgelegd, in deze volgorde:
  1. Vanaf 4 januari 2027 hoort de wijk bij team Noord.
  2. Vanaf 1 maart bij team Oost.
  3. Vanaf 1 maart toch bij team Zuid.
  4. Vanaf 1 april bij geen team.
  5. Vanaf 1 mei bij team Noord.
  6. Wat op 1 mei zou ingaan, is ingetrokken.

  Vastlegging 7 gaat over een andere wijk.
- Verwacht:
  1. Op 2027-01-03 heeft de wijk nog geen team.
  2. Van 2027-01-04 tot en met 2027-02-28 is dat `noord`.
  3. Vanaf 2027-03-01 is dat `zuid`: voor dezelfde ingangsdag telt wat het laatst is vastgelegd. Een melding van 2027-03-15 krijgt vastlegging 3 mee.
  4. Vanaf 2027-04-01 heeft de wijk geen team. Op 2027-05-01 ook niet: wat is ingetrokken, gaat niet in.
- Toelichting: de dag is die in Nederlandse tijd waarop het systeem het team kiest, niet de meldingsdatum. De wijkcodes zijn verzonnen.
- Opgesteld door / datum: Claude Code / 2026-12-29
