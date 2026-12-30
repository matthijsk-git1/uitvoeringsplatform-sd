# GC-263: Welk product op een dag geldt

- Regel: R-075
- Bron: eigen productregel [P], geen wettelijke regel (R-075). Akkoord van Matthijs op 2026-12-28; ADR-0052, aanvulling 2026-12-28.
- Peildatum: n.v.t.
- Gegeven: gemeente Vlietdorp legde voor de voorziening begeleiding dit vast, in deze volgorde:
  1. Vanaf het begin levert Aanbieder Vlietdorp, met code `VB01`.
  2. Vanaf 1 maart 2027 levert Aanbieder Noord, met code `NB01`.
  3. Vanaf 1 maart levert toch Aanbieder Zuid, met code `ZB01`.
  4. Vanaf 1 mei levert Aanbieder Noord, met code `NB02`.
  5. Wat op 1 mei zou ingaan, is ingetrokken.
  6. Vanaf 1 april krijgt het product van Aanbieder Zuid de laatste dag 30 juni 2027.
- Verwacht:
  1. Hulp die op 2027-02-28 ingaat, gaat naar `aanbieder-vlietdorp` met code `VB01`. Hulp vanaf 2020-01-01 ook: die vastlegging geldt vanaf het begin.
  2. Hulp vanaf 2027-03-01 gaat naar `aanbieder-zuid` met code `ZB01`: voor dezelfde ingangsdag telt wat het laatst is vastgelegd.
  3. Hulp vanaf 2027-05-01 gaat ook naar `aanbieder-zuid`: wat is ingetrokken, gaat niet in.
  4. Vanaf 2027-04-01 staat erbij dat de laatste dag `2027-06-30` is. Hulp die op die dag ingaat, kan nog; een dag later is het product gestopt.
  5. Begint een product pas op `2027-03-01` en gaat de hulp een dag eerder in, dan is het product nog niet ingegaan.
- Toelichting: bij Jeugd geldt hetzelfde, per aanbieder.
- Opgesteld door / datum: Claude Code / 2026-12-28
