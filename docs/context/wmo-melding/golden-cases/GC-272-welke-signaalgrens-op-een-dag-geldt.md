# GC-272: Welke signaalgrens op een dag geldt

- Regel: R-077 en R-002
- Bron: eigen productregel [P], geen wettelijke regel (R-077). Akkoord van Matthijs op 2026-12-28; ADR-0052, aanvulling 2026-12-29, deel 2.
- Peildatum: n.v.t.
- Gegeven: voor het onderzoek van de Wmo is in gemeente Vlietdorp dit vastgelegd, in deze volgorde:
  1. Vanaf 1 maart 2027 "let op" vanaf 21 dagen.
  2. Vanaf 1 maart toch vanaf 10 dagen.
  3. Vanaf 1 april vanaf 20 dagen.
  4. Vanaf 1 mei vanaf 28 dagen.
  5. Wat op 1 mei zou ingaan, is ingetrokken.
- Verwacht:
  1. Op 2027-02-28 geldt 14 dagen, want de gemeente stelde nog niets in.
  2. Vanaf 2027-03-01 geldt 10 dagen: voor dezelfde ingangsdag telt wat het laatst is vastgelegd. Een onderzoek dat dan nog 11 dagen heeft, is `ruim`; met 10
     dagen is het `let op`, op de laatste dag `vandaag` en daarna `verstreken`.
  3. Vanaf 2027-04-01 geldt 20 dagen.
  4. Op 2027-05-01 geldt nog steeds 20 dagen: wat is ingetrokken, gaat niet in.
  5. De andere drie termijnen houden hun eigen getal: beslissen Wmo 5 dagen, beslissen Jeugd 14 en beslissen bijzondere bijstand 14.
- Toelichting: de dag is de peildatum waarmee de lijst rekent. Een lijst op een eerdere dag klopt dus met wat toen gold.
- Opgesteld door / datum: Claude Code / 2026-12-29
