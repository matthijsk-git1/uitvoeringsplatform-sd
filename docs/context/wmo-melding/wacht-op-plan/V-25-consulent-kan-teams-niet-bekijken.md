# V-25: Een consulent kan de teams niet bekijken

- Regel: R-022 (teamleiderschap per team); R-005
- Bron: de route vereist de rol `teamleider` in het token met het doel `werk verdelen`: R-005,
  ADR-0034 [P]. Zonder die rol `403` zonder auditregel, zoals de teamwerkvoorraad: T6 in
  `besluiten-teamleider.md` [P]; GC-018 voor de teamwerkvoorraad.
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, teams `T-V1` en `T-V2`. `C-15` heeft alleen de rol
  `consulent` in het token en is consulent in `T-V1` en `T-V2`. `TL-1` is teamleider van `T-V1`.
  `C-15` vraagt de eigen teams op.
- Verwacht:
  - het antwoord is `403`, zonder teams of namen;
  - in de audittrail van Vlietdorp komt geen regel bij.
- Toelichting:
  - `C-15` is lid van beide teams, zodat de weigering uit de rol komt en niet uit het
    lidmaatschap.
  - `403` verraadt hier niets over een melding of een persoon (T6).
  - Gebouwd [F]: `MijnTeamsBekijken` (`mijn-teams-bekijken.ts`, `GeenTeamleider`). Getoetst in
    `mijn-teams.integratie.test.ts` ("een consulent (fatima, lid van Noord en Zuid): 403, geen
    auditregel").
  - Scenario: "Een consulent kan de teams niet bekijken" in
    `docs/ontwerp/concept-specificaties/mijn-teams.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
