# Context: inkomen (bijzondere bijstand, één smalle route)

Stand 2026-12-29: **gebouwd, niet nagelezen door een jurist of uitkeringsadministrateur.** De hele route werkt met verzonnen gegevens, in de API, het portaal en de
werkplek: van aanvraag tot gesloten dossier, en het vernietigen daarna. Wat bewezen is en wat niet, staat in het
[bewijsrapport](../../reviews/2026-12-27-bewijsrapport-bijzondere-bijstand.md). Vóór gebruik met echte gegevens heeft elke vraag in `open-vragen.md` een antwoord, een plan of een geaccepteerd risico.
De landelijke bedragen staan in `infra/normen/inkomen.json`, het beleid van een nieuwe gemeente in haar inrichtingsbestand (ADR-0048). Daarna beheert de gemeente het
zelf (R-080 van wmo-melding).
De dreigingen staan in `docs/dreigingsmodel/inkomen.md`. Dit is de bronbasis die in de platformaudit ontbrak (AUD-102). Het plan met de keuzes staat in
`docs/ontwerp/plan-bijzondere-bijstand.md`.

De route: een alleenstaande inwoner, of een inwoner met een partner (R-098; de schermen daarvoor komen nog), vraagt in het portaal bijzondere bijstand aan voor de eigen bijdrage bij een toevoeging voor
rechtsbijstand. De gemeente beoordeelt, rekent, beslist en betaalt één keer, via een nagebootst financieel systeem. Later verlaagt de
Raad voor Rechtsbijstand de eigen bijdrage, en de gemeente neemt een tweede besluit. Daarna sluit het dossier. Alles onder het recht
vanaf 2027-01-01, met synthetische gegevens.

| Bestand | Wat erin staat |
| --- | --- |
| `regels.md` | De regels R-060 tot en met R-073, R-085 en R-097 tot en met R-099. R-050 tot en met R-059 zijn vrijgelaten voor het lopende werk aan Wmo en Jeugd |
| `woordenlijst.md` | De begrippen, met een naam voor in de code; een paar heten in de code anders |
| `wacht-op-plan/` | De concept-cases V-I1 tot en met V-I40, met rekenvoorbeelden; geen golden cases |
| `open-vragen.md` | De vragen per deskundige, met een voorstel, hoe zeker dat is en wat de vraag tegenhoudt |

De bronnen staan in `docs/bronnen/bronregister.md` (B-073 tot en met B-087, B-090 tot en met B-106, en aanvullingen op B-007 en B-052).

## Wat er niet in zit

Gezinnen met kinderen en wie met anderen dan een partner woont, algemene bijstand, leenbijstand, periodieke bijzondere bijstand, categoriale regelingen, boeten en maatregelen,
invordering en beslag, een voorschot (B-073 art. 52 lid 3), Suwinet en andere bronnen, loonheffing en statistiek. Komt zoiets toch voor, dan gaat de aanvraag naar een mens
(R-062).

## Hoe verder

1. Matthijs koos over de beslispunten IB1 tot en met IB8 in het plan (2026-12-24), en koos de voorstellen in `open-vragen.md` als uitgangspunt (2026-12-26).
2. Een jurist en een uitkeringsadministrateur lezen `regels.md`, de rekenvoorbeelden en de voorstellen in `open-vragen.md` na.
3. De vier ontwerpvoorstellen zijn uitgewerkt en besloten: ADR-0047 tot en met ADR-0050 (2026-12-24), met aanvullingen op
   de eerste drie (2026-12-26). ADR-0056 (2027-01-02) gaat over een aanvraag met een partner.
4. Matthijs besloot op 2026-12-26 om te bouwen. Alle stappen uit het plan zijn klaar. Op 2027-01-02 zijn de wetsartikelen nagelezen in de versie van 2027-01-01: geen regel verandert. De Participatiewet lezen we nog een keer, zodra ook art. 17, 54, 58 en 60 in de doorlopende tekst zijn bijgewerkt (B-073).
