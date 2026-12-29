# GC-096: Een teamleider ziet de eigen teams met de consulenten van dát team, op naam

- Regel: R-022 (teamleiderschap per team); R-010
- Bron: teamleider van een team ben je met de rol in het token én een lidmaatschap als teamleider in
  dát team; lid zijn met een andere rol is niet genoeg: R-022, T5 in `besluiten-teamleider.md` [P].
  Een consulent van een team is een lid met de rol `consulent` in dát team: R-022, T3 [F]. De
  eigen teams met per consulent ID en weergavenaam, zonder teamleiders: ADR-0034 [P]. Eigen
  productregel; de Wmo regelt niet hoe een gemeente werk in teams organiseert [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, teams `T-V1` (naam "Team Noord") en `T-V2` (naam "Team
  Zuid"). Lidmaatschappen:
  - `TL-1` (naam "Tara"): `teamleider` in `T-V1`, `consulent` in `T-V2`;
  - `C-15` (naam "Fatima"): `consulent` in `T-V1`;
  - `C-20` (naam "Daan"): `consulent` in `T-V1`;
  - `C-25` (naam "Bram"): `consulent` in `T-V2`.

  `TL-1` heeft de rol `teamleider` in het token en bekijkt de eigen teams.
- Verwacht:
  - het antwoord noemt precies één team: `T-V1` met de naam "Team Noord";
  - bij `T-V1` staan precies de consulenten `C-20` ("Daan") en `C-15` ("Fatima"), op naam
    gesorteerd;
  - `TL-1` staat niet bij de consulenten van `T-V1`;
  - `C-25` staat nergens in het antwoord;
  - `T-V2` staat niet in het antwoord;
  - per team en per consulent alleen de vaste velden: bij een team ID, naam, hoe het vandaag
    nieuwe meldingen verdeelt, consulenten en de andere teams waar een melding heen kan, bij een consulent en bij een ander team ID en naam.
- Toelichting:
  - `T-V2` hoort niet bij de teams van `TL-1`: daar is `TL-1` alleen consulent (T5).
  - Een teamleider is geen consulent van het eigen team, tenzij hij daar ook het lidmaatschap
    `consulent` heeft (R-022, T1); dan staat hij er wel bij.
  - De andere teams kwamen erbij met AUD-017 (akkoord van Matthijs op 2026-12-24; ADR-0034 en
    ADR-0027, aanvullingen 2026-12-25): de teams van de Wmo met een teamleider, zonder hun leden.
    In dit geval zijn dat er geen, want `T-V2` heeft geen teamleider.
  - Hoe het team verdeelt, kwam erbij met R-076 (akkoord van Matthijs op 2026-12-28; ADR-0052, aanvulling 2026-12-29):
    de beheerder kiest dat, en de teamleider ziet het.
  - De route is voor de keuzelijsten bij herverdelen en overdragen en voor de naam in de
    teamwerkvoorraad (ADR-0034). Geen afwezigheid, geen aantallen.
  - Gebouwd [F]: `MijnTeamsBekijken` (`mijn-teams-bekijken.ts`), `teamsAlsTeamleider` en
    `consulentenVan` (`domain/team.ts`). Getoetst in `application/mijn-teams.test.ts` en
    `mijn-teams.integratie.test.ts` ("Zuid niet: daar is tara alleen consulent (R-022, T5)",
    "wie alleen teamleider is, staat niet bij de consulenten; tara zelf ook niet", de vaste
    velden).
  - Scenario's: "Een teamleider ziet het eigen team met de consulenten op naam", "Een team waarin
    de teamleider alleen consulent is, hoort niet bij haar teams" en "Een consulent van een ander
    team staat niet bij de consulenten" in `tests/specificaties/mijn-teams.feature`.
- Opgesteld door / datum: Matthijs / 2026-12-10
