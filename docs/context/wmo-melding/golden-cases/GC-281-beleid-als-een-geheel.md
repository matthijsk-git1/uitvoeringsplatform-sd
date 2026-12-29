# GC-281: Het beleid voor bijzondere bijstand wijzigt als één geheel

- Regel: R-080; R-065 en R-066 van inkomen
- Bron: eigen productregel [P], geen wettelijke regel (R-080). Akkoord van Matthijs op 2026-12-29; ADR-0052, aanvulling 2026-12-29, deel 5.
- Peildatum: 2027-02-15 (maandag)
- Gegeven: in gemeente Heuvelstad geldt tot en met 2027-12-31: vrijgesteld 100%, draagkracht 35%, periode 12 maanden, het drempelbedrag toepassen, geen eigen drempelbedrag, en een
  aanvraagtermijn van 3 maanden. Het landelijke drempelbedrag is € 181,00, tot en met 2027-06-30. Bram stelt het hele beleid voor.
- Verwacht:
  1. Draagkracht 25%, de rest gelijk, vanaf 2027-03-01 tot en met 2027-08-31: dat kan. Vanaf 2027-09-01 geldt het oude beleid weer.
  2. Vanaf 2027-02-01 kan niet: `dag in het verleden`.
  3. Een eigen drempelbedrag van € 181,01 vanaf 2027-03-01 kan niet: `eigen drempelbedrag te hoog`. Een van € 181,00 wel.
  4. Precies hetzelfde beleid met dezelfde bron vanaf 2027-03-01 tot en met 2027-12-31: `niets veranderd`.
  5. Zonder aanvraagtermijn vanaf 2027-03-01: voor een aanvraag van 2027-02-28 telt de termijn van 3 maanden nog, voor een aanvraag van 2027-03-01 is er geen.
- Toelichting:
  - Het landelijke bedrag na 2027-06-30 is nog niet bekend. Komt er later een lager bedrag, dan rekent het systeem niet met een eigen bedrag dat erboven ligt (R-066 van inkomen).
- Opgesteld door / datum: Claude Code / 2026-12-29
