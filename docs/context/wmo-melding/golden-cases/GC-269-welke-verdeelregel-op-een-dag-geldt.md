# GC-269: Welke verdeelregel op een dag geldt

- Regel: R-076 en R-009
- Bron: eigen productregel [P], geen wettelijke regel (R-076). Akkoord van Matthijs op 2026-12-28; ADR-0052, aanvulling 2026-12-29.
- Peildatum: n.v.t.
- Gegeven: voor Team Noord in gemeente Vlietdorp is dit vastgelegd, in deze volgorde:
  1. Vanaf het begin verdeelt het team op aantal zaken.
  2. Vanaf 1 maart 2027 op aantal zaken, opnieuw vastgelegd.
  3. Vanaf 1 maart toch niet automatisch.
  4. Vanaf 1 april op aantal zaken.
  5. Vanaf 1 mei niet automatisch.
  6. Wat op 1 mei zou ingaan, is ingetrokken.
- Verwacht:
  1. Op 2027-02-28 geldt versie 1, soort `caseload`.
  2. Vanaf 2027-03-01 geldt versie 3, soort `geen`: voor dezelfde ingangsdag telt wat het laatst is vastgelegd. Een melding die op 2027-03-15
     binnenkomt, blijft zonder consulent bij het team.
  3. Vanaf 2027-04-01 geldt versie 4, soort `caseload`. De eerste ronde op die dag wijst de melding van maart alsnog toe, en legt daarbij versie 4 vast.
  4. Op 2027-05-01 geldt nog steeds versie 4: wat is ingetrokken, gaat niet in.
- Toelichting:
  - De dag is die in Nederlandse tijd waarop het systeem verdeelt, niet de meldingsdatum.
  - Wat al een consulent heeft, houdt die, welke regel er ook ingaat.
- Opgesteld door / datum: Claude Code / 2026-12-29 (versie 1 aangepast op dezelfde dag: op wijk bestaat niet meer, R-082)
