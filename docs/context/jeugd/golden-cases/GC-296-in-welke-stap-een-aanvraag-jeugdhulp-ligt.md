# GC-296: In welke stap een aanvraag jeugdhulp ligt, en hoelang

- Regel: R-084
- Bron: eigen productregel [P], geen wettelijke regel. ADR-0053, akkoord van Matthijs op 2026-12-30.
- Peildatum: 2027-03-31 (woensdag)
- Gegeven: [A] een aanvraag jeugdhulp van maandag 2027-02-08.
- Verwacht: de stap, en het aantal dagen dat de aanvraag daar ligt:
  1. Ontvangen op 2027-02-08 en nog aan niemand toegewezen: `toewijzen`, 51 dagen.
  2. De eerste consulent kwam op 2027-02-10: `voorbereiden`, 49 dagen.
  3. Het besluit is aangeboden op 2027-03-08: `vaststellen`, 23 dagen.
  4. Het is vastgesteld op 2027-03-15, gaat per post en de brief is nog niet weg: `versturen`, 16 dagen.
  5. De brief is weg, en de toewijzing ging op 2027-03-17 naar de aanbieder. Die antwoordde nog niet: `antwoord`, 14 dagen.
  6. De aanbieder keurt haar goed: de aanvraag ligt in geen stap meer.
- Toelichting:
  - Het zijn kalenderdagen. De dag waarop de stap begint, telt als nul.
  - Bij 6 moet de consulent het dossier nog sluiten (R-046). Dat is geen stap.
- Opgesteld door / datum: Claude Code / 2026-12-30
