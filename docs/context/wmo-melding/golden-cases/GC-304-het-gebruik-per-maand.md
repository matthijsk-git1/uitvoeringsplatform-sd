# GC-304: De beheerder ziet per maand waar een formulier stopt

- Regel: R-087
- Bron: eigen productregel [P], geen wettelijke regel. ADR-0054, akkoord van Matthijs op 2026-12-30.
- Peildatum: 2026-12-30 (woensdag)
- Gegeven: [A] in Vlietdorp staat het tellen aan. Deze tellers staan er, per week vanaf de maandag:

| Week | Soort | Scherm of formulier | Bij | Aantal |
| --- | --- | --- | --- | --- |
| 2026-11-23 | begonnen | `besluit` | | 9 |
| 2026-11-30 | geopend | `/meldingen/:id/besluit` | | 14 |
| 2026-11-30 | begonnen | `besluit` | | 6 |
| 2026-12-07 | gestopt | `besluit` | einddatum | 1 |
| 2026-12-14 | gestopt | `besluit` | motivering | 2 |
| 2026-12-14 | tegengehouden | `besluit` | motivering te lang | 3 |
| 2026-12-14 | tegengehouden | `besluit` | niet compleet | 1 |
| 2026-12-21 | begonnen | `besluit` | | 4 |
| 2026-12-21 | opgeslagen | `besluit` | | 7 |

- Verwacht: beheerder Bram ziet eerst de maand `2026-12` en daarna `2026-11`.
  1. In december is het besluit 10 keer begonnen en 7 keer opgeslagen, dus 3 keer niet.
  2. Het stopt het vaakst bij `motivering`, en opslaan lukt het vaakst niet door `motivering te lang`.
  3. Het scherm `/meldingen/:id/besluit` is 14 keer geopend. Het scherm `/meldingen/:id/documenten` staat er ook, met 0.
  4. In november is het besluit 9 keer begonnen.
- Toelichting: de week van maandag 30 november telt bij december, want haar donderdag is 3 december.
- Opgesteld door / datum: Claude Code / 2026-12-30
