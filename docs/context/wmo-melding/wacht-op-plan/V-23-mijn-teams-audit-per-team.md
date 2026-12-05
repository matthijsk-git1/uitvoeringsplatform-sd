# V-23: Elk team dat de teamleider te zien krijgt, staat in de audittrail

- Regel: R-022 (teamleiderschap per team); R-005
- Bron: elke raadpleging van persoonsgegevens schrijft een auditregel met doel: R-005, ADR-0024
  [F]. De namen van medewerkers zijn persoonsgegevens; per team in het antwoord één auditregel
  `raadplegen` op het team, doel `werk verdelen`: ADR-0034 [P]. Een lege lijst is geen
  raadpleging: T6 in `besluiten-teamleider.md` [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, teams `T-V1`, `T-V2` en `T-V3`. `TL-1` is teamleider van
  `T-V1` en `T-V3`, en consulent in `T-V2`. `C-15` is consulent in `T-V1` en `T-V2`. `TL-1`
  heeft de rol `teamleider` in het token en bekijkt de eigen teams.
- Verwacht:
  - het antwoord noemt `T-V1` en `T-V3`;
  - in de audittrail van Vlietdorp komen precies twee regels bij, beide met handeling
    `raadplegen`, objecttype `team`, actor `TL-1` en doel `werk verdelen`: één met object
    `T-V1`, één met object `T-V3`;
  - er komt geen regel bij met object `T-V2`.
- Toelichting:
  - Een auditregel per team, niet per consulent: de route geeft de namen van alle consulenten
    van een team in één keer, en het team is het object dat de teamleider opvraagt.
  - Elke aanroep schrijft opnieuw; er is geen "al eerder gezien".
  - Een teamleider zonder team krijgt een lege lijst, zonder auditregel (ADR-0034); dat toetst
    deze case niet.
  - Gebouwd [F]: `MijnTeamsBekijken` (`mijn-teams-bekijken.ts`). Getoetst in
    `application/mijn-teams.test.ts` ("één auditregel raadplegen per team in het antwoord,
    objecttype team, doel werk verdelen, in Vlietdorp") en `mijn-teams.integratie.test.ts`.
  - Scenario: "Elk team dat de teamleider te zien krijgt, staat in de audittrail met doel en
    tijdstip" in `docs/ontwerp/concept-specificaties/mijn-teams.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
