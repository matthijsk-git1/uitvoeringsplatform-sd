# GC-292: In welke stap een melding ligt, en hoelang

- Regel: R-083
- Bron: eigen productregel [P], geen wettelijke regel. ADR-0053, akkoord van Matthijs op 2026-12-30.
- Peildatum: 2027-03-31 (woensdag)
- Gegeven: [A] een melding van maandag 2027-02-01 bij een gemeente die elk besluit toetst.
- Verwacht: de stap, en het aantal dagen dat de melding daar ligt:
  1. Ontvangen op 2027-02-01 en nog aan niemand toegewezen: `toewijzen`, 58 dagen.
  2. De eerste consulent kwam op 2027-02-03: `onderzoek`, 56 dagen.
  3. Het verslag is verstrekt op 2027-03-01: `aanvraag`, 30 dagen.
  4. De aanvraag kwam op 2027-03-10: `voorbereiden`, 21 dagen.
  5. Het besluit is aangeboden op 2027-03-20: `toetsen`, 11 dagen.
  6. De toetser keurde het goed op 2027-03-24: `vaststellen`, 7 dagen.
- Toelichting:
  - Het zijn kalenderdagen, zoals bij de termijnen. De dag waarop de stap begint, telt als nul.
  - De telling loopt vanaf het begin van de stap, niet vanaf de laatste handeling. Een zaak waaraan hard wordt gewerkt, telt dus ook door.
  - Zonder toets bij de gemeente begint `vaststellen` op de dag van aanbieden.
- Opgesteld door / datum: Claude Code / 2026-12-30
