# GC-298: Hoelang elke stap duurde bij een zaak die klaar is

- Regel: R-086
- Bron: eigen productregel [P], geen wettelijke regel. ADR-0053, akkoord van Matthijs op 2026-12-30.
- Gegeven: [A] een melding van maandag 2027-02-01, bij een gemeente die elke beschikking toetst:
  - de eerste consulent kwam op 2027-02-03;
  - het verslag is verstrekt op 2027-03-01 en de aanvraag kwam op 2027-03-10;
  - het besluit is aangeboden op 2027-03-20, goedgekeurd door de toetser op 2027-03-24 en vastgesteld op 2027-03-26;
  - de brief ging weg op 2027-03-29.
- Verwacht: de zaak is klaar op 2027-03-29, en duurde per stap:
  1. `toewijzen`: 2 dagen.
  2. `onderzoek`: 26 dagen.
  3. `aanvraag`: 9 dagen. Die tijd was de zaak bij de inwoner.
  4. `voorbereiden`: 10 dagen.
  5. `toetsen`: 4 dagen.
  6. `vaststellen`: 2 dagen.
  7. `versturen`: 3 dagen.
  8. Samen 56 dagen, de hele doorlooptijd.
- Toelichting:
  - Elke stap loopt tot de dag waarop de volgende begint. Zo zijn de stappen van één zaak samen precies de hele doorlooptijd.
  - Een besluit in het portaal is meteen bekend. Dan was er geen stap `versturen`.
- Opgesteld door / datum: Claude Code / 2026-12-30
