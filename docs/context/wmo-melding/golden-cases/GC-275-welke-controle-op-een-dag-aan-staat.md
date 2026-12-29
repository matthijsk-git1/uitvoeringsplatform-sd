# GC-275: Welke controle op een dag aan staat

- Regel: R-078; R-029 en R-030 van wmo-aanvraag; R-007
- Bron: eigen productregel [P], geen wettelijke regel (R-078). Akkoord van Matthijs op 2026-12-29; ADR-0052, aanvulling 2026-12-29, deel 3.
- Peildatum: n.v.t.
- Gegeven: voor de controle `toets` is in gemeente Heuvelstad dit vastgelegd, in deze volgorde:
  1. Vanaf 1 maart 2027 uit.
  2. Vanaf 1 april aan.
  3. Vanaf 1 mei uit.
  4. Vanaf 1 mei toch aan.
  5. Vanaf 1 juni uit.
  6. Wat op 1 juni zou ingaan, is ingetrokken.
- Verwacht:
  1. Op 2027-02-28 staat de toets aan, want er is nog niets vastgelegd.
  2. Vanaf 2027-03-01 staat hij uit.
  3. Vanaf 2027-04-01 staat hij aan.
  4. Op 2027-05-01 staat hij nog steeds aan: voor dezelfde ingangsdag telt wat het laatst is vastgelegd.
  5. Op 2027-06-01 staat hij nog steeds aan: wat is ingetrokken, gaat niet in.
  6. De andere twee controles, `andere-vaststeller` en `alleen-voor-jezelf`, staan al die tijd aan.
- Toelichting: zonder vastlegging kiest het systeem de strengste stand. Zo gaat er nooit een controle uit doordat er iets ontbreekt.
- Opgesteld door / datum: Claude Code / 2026-12-29
