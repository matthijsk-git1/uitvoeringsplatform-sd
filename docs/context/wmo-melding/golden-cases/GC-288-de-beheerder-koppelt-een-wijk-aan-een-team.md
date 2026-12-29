# GC-288: De beheerder koppelt een wijk aan een team

- Regel: R-082
- Bron: eigen productregel [P], geen wettelijke regel (R-082). Akkoord van Matthijs op 2026-12-29; ADR-0027, aanvulling 2026-12-29 over het team van een wijk.
- Peildatum: 2027-02-15 (maandag)
- Gegeven: gemeente Vlietdorp las de tabel met wijken in, met peildatum 1 augustus 2026. Daarin staan wijk 051801 (Kreek) en wijk 051802 (Duin). Wijk 051899
  (Oude Haven) staat er niet meer in. Team Noord en Team Zuid zijn van de Wmo en hebben een teamleider; Team Zuid krijgt de nieuwe zaken. Team Leeg is ook van de
  Wmo, zonder teamleider. Team Jeugd is van Jeugd. Bij geen enkele wijk hoort nog een team.
- Verwacht:
  1. Beheerder Bram ziet de twee wijken `Duin` en `Kreek`, op naam, zonder team. Hij kan kiezen uit `Team Noord` en `Team Zuid`. Een melding zonder team voor de
     wijk gaat naar `Team Zuid`. De tabel is van `2026-08-01`.
  2. Hij koppelt `051801` vanaf 2027-02-15 aan Team Noord. Dat geldt meteen. Vanaf 2027-03-01 kiest hij Team Zuid; dat staat bij gepland.
  3. Hij trekt de geplande wijziging in. Team Noord blijft.
  4. Het systeem weigert een ingangsdag van gisteren (`dag in het verleden`), Team Noord nog een keer (`niets veranderd`), Team Leeg (`team zonder teamleider`),
     een team bij `051899` (`wijk vervallen`), en intrekken wat er niet is (`geen geplande wijziging`). Team Jeugd en een wijk die er nooit was, bestaan voor
     hem niet.
  5. Beheerder Lotte legt intussen iets vast voor dezelfde wijk. Bram heeft de oude stand nog op zijn scherm, en legt ook iets vast. Dat weigert het systeem:
     `intussen gewijzigd`. Wat Lotte vastlegde, blijft staan.
  6. In de laatste wijzigingen staat wat er gebeurde, met de naam van wie het deed: `Bram Synthetisch` of `Lotte Synthetisch`.
- Toelichting:
  - Alleen nieuwe meldingen gaan naar het andere team. Wat er al ligt, blijft liggen.
  - Punt 5 geeft over HTTP een 409; "bestaat niet" een 404 en de andere weigeringen een 422.
- Opgesteld door / datum: Claude Code / 2026-12-29
