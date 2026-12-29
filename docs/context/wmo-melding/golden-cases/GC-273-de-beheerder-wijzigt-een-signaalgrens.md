# GC-273: De beheerder wijzigt vanaf hoeveel dagen een termijn op "let op" staat

- Regel: R-077
- Bron: eigen productregel [P], geen wettelijke regel (R-077). Akkoord van Matthijs op 2026-12-28; ADR-0052, aanvulling 2026-12-29, deel 2.
- Peildatum: 2027-02-15 (maandag)
- Gegeven: gemeente Vlietdorp stelde nog geen signaalgrenzen in. Er lopen drie onderzoeken van de Wmo, met een meldingsdatum van 11 januari, 21 januari en
  8 februari 2027. Zes weken later eindigt de termijn (R-001): op 22 februari, 4 maart en 22 maart. Dat is over 7, 17 en 35 dagen.
- Verwacht:
  1. Beheerder Bram wil vanaf 2027-03-01 "let op" vanaf 21 dagen. Vooraf ziet hij: met de grens van nu staat `1` onderzoek op "let op", en met de nieuwe zouden
     dat er `2` zijn, van de `3` die er lopen.
  2. Hij legt het vast. Vandaag geldt nog steeds 14 dagen, en 21 staat bij gepland.
  3. Hij trekt de wijziging in. Er staat niets meer gepland.
  4. Een ingangsdag van gisteren weigert het systeem: `dag in het verleden`. Vastleggen wat al geldt ook: `niets veranderd`. Intrekken wat er niet is ook:
     `geen geplande wijziging`. En 6 of 29 dagen ook: `dagen buiten de grenzen`. Bij beslissen Wmo zijn dat 2 en 11 dagen.
  5. Beheerder Lotte legt intussen iets vast voor dezelfde termijn. Bram heeft de oude stand nog op zijn scherm, en legt ook iets vast. Dat weigert het systeem:
     `intussen gewijzigd`. Wat Lotte vastlegde, blijft staan.
  6. In de laatste wijzigingen staat wat er gebeurde, met de naam van wie het deed: `Bram Synthetisch` of `Lotte Synthetisch`.
- Toelichting:
  - De aantallen gaan over de zaken die nu lopen, en over hoeveel dagen die vandaag nog hebben. Zo is te zien wat alleen de grens verandert.
  - Bram ziet aantallen, geen zaken.
  - Punt 5 geeft over HTTP een 409; de andere weigeringen een 422.
- Opgesteld door / datum: Claude Code / 2026-12-29
