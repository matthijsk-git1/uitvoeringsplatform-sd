# GC-270: De beheerder kiest hoe een team nieuwe meldingen verdeelt

- Regel: R-076
- Bron: eigen productregel [P], geen wettelijke regel (R-076). Akkoord van Matthijs op 2026-12-28; ADR-0052, aanvulling 2026-12-29.
- Peildatum: 2027-02-15 (maandag)
- Gegeven: Team Noord in gemeente Vlietdorp verdeelt niet automatisch, en dat was altijd zo. Er zitten vier consulenten in het team. Eén is op 2027-03-01
  afwezig, en één heeft nog nooit ingelogd. Er liggen drie nieuwe meldingen zonder consulent die nog niet verdeeld zijn, en één die uit een ander team kwam.
- Verwacht:
  1. Beheerder Bram wil vanaf 2027-03-01 op aantal zaken verdelen. Vooraf ziet hij: `2` consulenten doen mee, `1` is afwezig en `1` logde nog nooit in. Op de
     ingangsdag krijgen `3` meldingen een consulent, en `1` blijft bij de teamleider.
  2. Hij legt het vast. Vandaag geldt nog steeds `geen`, en `caseload` staat bij gepland.
  3. Hij trekt de wijziging in. Er staat niets meer gepland.
  4. Een ingangsdag van gisteren weigert het systeem: `dag in het verleden`. Vastleggen wat al geldt ook: `niets veranderd`. En intrekken wat er niet is
     ook: `geen geplande wijziging`.
  5. Beheerder Lotte legt intussen iets vast voor hetzelfde team. Bram heeft de oude stand nog op zijn scherm, en legt ook iets vast. Dat weigert het systeem:
     `intussen gewijzigd`. Wat Lotte vastlegde, blijft staan.
  6. In de laatste wijzigingen staat wat er gebeurde, met de naam van wie het deed: `Bram Synthetisch` of `Lotte Synthetisch`.
- Toelichting:
  - Bram ziet aantallen, geen namen en geen meldingen. Wie er afwezig is, ziet alleen de teamleider (R-009).
  - Punt 5 geeft over HTTP een 409; de andere weigeringen een 422.
- Opgesteld door / datum: Claude Code / 2026-12-29
