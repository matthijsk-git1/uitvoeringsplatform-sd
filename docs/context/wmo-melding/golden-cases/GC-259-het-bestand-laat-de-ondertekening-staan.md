# GC-259: Het inrichtingsbestand laat staan wat de gemeente zelf beheert

- Regel: R-074 en R-050
- Bron: eigen productregel [P], geen wettelijke regel (R-074). Akkoord van Matthijs op 2026-12-28; ADR-0052.
- Peildatum: 2027-02-15 (maandag)
- Gegeven: in gemeente Polderveen liet de beheerder voor de Wmo de afdelingsmanager Zorg tekenen. Voor Jeugd staat er wat ook in het bestand staat, en
  voor bijzondere bijstand is nog niets ingesteld. In het inrichtingsbestand staat voor de Wmo de teammanager Wmo. De leverancier voert het bestand uit.
- Verwacht:
  1. Bij de Wmo verandert er niets. Het verslag noemt het verschil: nu de `afdelingsmanager Zorg`, in het bestand de `teammanager Wmo`.
  2. Bij Jeugd is er niets te doen.
  3. Voor bijzondere bijstand komt de `teammanager Inkomen` uit het bestand erbij, vanaf `2027-02-15`.
  4. Voert de leverancier het bestand uit als noodgeval, dan tekent ook bij de Wmo vanaf vandaag de `teammanager Wmo`.
- Toelichting: een noodgeval vraagt een eigen vlag, `--ook-wat-de-gemeente-beheert`. Ook die wijziging staat in de geschiedenis en in de audit, op naam van de beheerrol van de database.
- Opgesteld door / datum: Claude Code / 2026-12-28
