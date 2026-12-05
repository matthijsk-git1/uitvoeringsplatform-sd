# V-24: Een teamleider ziet alleen teams van de eigen gemeente

- Regel: R-022 (teamleiderschap per team); R-005
- Bron: een team hoort bij één gemeente; er is nooit een team over gemeenten heen: R-022, T1 in
  `besluiten-teamleider.md` [P]. Elke gemeente heeft een eigen database en er is geen pad naar de
  database van een andere gemeente: ADR-0003, ADR-0012 [P]. Audit per getoond team: ADR-0034 [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Heuvelstad, team `T-H1` (naam "Team West"); `TL-2` (naam "Hanna") is
  teamleider van `T-H1`, `C-30` (naam "Iris") is consulent in `T-H1`. Gemeente Vlietdorp, team
  `T-V1`; daar is een medewerker met hetzelfde interne ID `TL-2` teamleider van `T-V1`. `TL-2`
  logt in bij Heuvelstad, met de rol `teamleider`, en bekijkt de eigen teams.
- Verwacht:
  - het antwoord noemt precies één team: `T-H1` met de consulent `C-30` ("Iris");
  - `T-V1` staat niet in het antwoord;
  - in de audittrail van Heuvelstad komt precies één regel bij: handeling `raadplegen`,
    objecttype `team`, object `T-H1`, actor `TL-2`, doel `werk verdelen`;
  - in de audittrail van Vlietdorp komt geen regel bij.
- Toelichting:
  - De gemeente komt uit het token, nooit uit het verzoek; de use case werkt in één transactie
    in de database van die gemeente (security-regels, ADR-0012). Een gelijk intern ID in een
    andere gemeente maakt daar niets zichtbaar.
  - Gebouwd [F]: `MijnTeamsBekijken` (`mijn-teams-bekijken.ts`). Getoetst in
    `application/mijn-teams.test.ts` ("hanna in Heuvelstad krijgt alleen het team van
    Heuvelstad, in één transactie in Heuvelstad") en `mijn-teams.integratie.test.ts` ("hanna in
    Heuvelstad krijgt niets van Vlietdorp, ook niet waar haar interne ID daar teamleider is").
  - Scenario: "Een teamleider ziet alleen teams van de eigen gemeente" in
    `docs/ontwerp/concept-specificaties/mijn-teams.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
