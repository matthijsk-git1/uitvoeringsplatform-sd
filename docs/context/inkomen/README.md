# Context: inkomen (bijzondere bijstand, één smalle route)

Stand 2026-12-26: **in aanbouw, na het besluit van Matthijs van die dag.** De rekenregels (stap I1, `apps/api/src/inkomen/domain/`), de databaserol
`inkomen_<gemeente>` met een eigen deel van de audit (I2) en de rollen, teams en normen (I3) staan in de code; er is nog geen scherm en geen aanvraag.
De landelijke bedragen staan in `infra/normen/inkomen.json`, het beleid van een gemeente in haar inrichtingsbestand (ADR-0048).
De dreigingen staan in `docs/dreigingsmodel/inkomen.md`. Dit is de bronbasis die in de platformaudit ontbrak (AUD-102). Het plan met de keuzes staat in
`docs/ontwerp/plan-bijzondere-bijstand.md`.

De route: een alleenstaande inwoner vraagt in het portaal bijzondere bijstand aan voor de eigen bijdrage bij een toevoeging voor
rechtsbijstand. De gemeente beoordeelt, rekent, beslist en betaalt één keer, via een nagebootst financieel systeem. Later verlaagt de
Raad voor Rechtsbijstand de eigen bijdrage, en de gemeente neemt een tweede besluit. Daarna sluit het dossier. Alles onder het recht
vanaf 2027-01-01, met synthetische gegevens.

| Bestand | Wat erin staat |
| --- | --- |
| `regels.md` | De regels R-060 tot en met R-073. R-050 tot en met R-059 zijn vrijgelaten voor het lopende werk aan Wmo en Jeugd |
| `woordenlijst.md` | De begrippen, met de namen die de code straks kan gebruiken |
| `wacht-op-plan/` | De concept-cases V-I1 tot en met V-I33, met rekenvoorbeelden; geen golden cases |
| `open-vragen.md` | De vragen per deskundige, met een voorstel, hoe zeker dat is en wat de vraag tegenhoudt |

De bronnen staan in `docs/bronnen/bronregister.md` (B-073 tot en met B-087, B-090 tot en met B-105, en aanvullingen op B-007 en B-052).

## Wat er niet in zit

Partners en gezinnen, algemene bijstand, leenbijstand, periodieke bijzondere bijstand, categoriale regelingen, boeten en maatregelen,
invordering en beslag, een voorschot (B-073 art. 52 lid 3), Suwinet en andere bronnen, loonheffing en statistiek. Komt zoiets toch voor, dan gaat de aanvraag naar een mens
(R-062).

## Hoe verder

1. Matthijs koos over de beslispunten IB1 tot en met IB8 in het plan (2026-12-24), en koos de voorstellen in `open-vragen.md` als uitgangspunt (2026-12-26).
2. Een jurist en een uitkeringsadministrateur lezen `regels.md`, de rekenvoorbeelden en de voorstellen in `open-vragen.md` na.
3. De vier ontwerpvoorstellen zijn uitgewerkt en besloten: ADR-0047 tot en met ADR-0050 (2026-12-24), met aanvullingen op
   de eerste drie (2026-12-26).
4. Bouwen gaat in stappen; ze staan in het plan. Zodra de Participatiewet in de versie van 2027-01-01 te lezen is, lezen we de artikelen opnieuw.
