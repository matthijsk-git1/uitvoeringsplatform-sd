# Plan: de achterstand wegwerken in acht sporen

Stand 2026-12-03, op `main` na #315. Status: [F] akkoord van Matthijs op 2026-12-03, op het
plan en op de besluiten B1 tot en met B9.

Dit plan verdeelt de open issues over acht sporen. Elk spoor is werk voor één agent in een eigen sessie, met een
eigen branch en eigen pull requests. De sporen raken zo min mogelijk dezelfde bestanden, zodat ze naast elkaar
kunnen lopen.

Labels: [F] feit, [P] voorstel, [A] aanname, [Q] open vraag.

## Wat erin zit en wat niet

- [F] Er staan 35 issues open: 24 losse issues, 10 drift-checks met samen 25 punten, en het logboek (#98).
- [F] Het grootste deel komt uit de review van 2026-11-14 (`docs/reviews/2026-11-14-stand-werkplek-acht-schermen.md`)
  en uit de drift-checks sinds 2026-11-13.
- [P] In het plan: alles wat een agent kan bouwen of bijwerken met wat in de repo staat.
- Niet in het plan:
  - Stap 8 en 9 van de walking skeleton (besluit, ketenbericht). Die wachten op briefing E; zonder bron geen
    domeinregel.
  - #274 (ontvangstbevestiging na een contactmoment). Dat is een [Q] in R-021 en vraagt eerst een besluit met bron.
  - Werk voor een mens: #270 (NVDA of JAWS), #271 (een browser die niet headless draait), #277 (de hook, alleen-lezen
    voor agents) en #311 punt 2 (het besluitenlog van Matthijs).

## Spelregels voor elke agent

1. Lees eerst `CLAUDE.md`, `.claude/rules/` en dit plan. Daarna de issues van je spoor.
2. **Eerst nakijken, dan bouwen.** Een punt kan intussen al opgelost zijn. Kijk het na op `main`. Is het opgelost,
   meld dat dan met het bewijs en bouw niets.
3. Eén pull request per stap uit je spoor, in de volgorde van het spoor. Klein houden. Open een PR alleen als de
   opdracht van je sessie dat zegt; nooit mergen of goedkeuren.
4. Tests eerst. `pnpm controle` groen vóór elke push; `pnpm controle:omgeving` als het spoor dat noemt.
5. Blijf binnen de bestanden van je spoor. Moet je een bestand van een ander spoor wijzigen: stop en meld het.
6. Een [Q] die niet onder "Besluiten vooraf" staat: stop en leg hem voor. Verzin geen domeingedrag.
7. Zet na de merge een antwoord op het issue: welk punt is opgelost, in welke PR, en wat nog open is.

## Gedeelde bestanden

Hier botsen sporen het eerst. Daarom ligt vast wie wat mag.

| Bestand of nummer | Afspraak |
| --- | --- |
| Migraties | Alleen spoor 4 maakt er een: `0023` (team-ID). Geen ander spoor voegt een migratie toe |
| ADR-nummers | Geen nieuwe ADR verwacht; alleen aanvullingen. Toch een nieuwe nodig: spoor 4 krijgt 0035, spoor 5 krijgt 0036 |
| Lesnummers | Wie een les schrijft, neemt het volgende vrije nummer op het moment van de PR en meldt het |
| `CLAUDE.md` | Spoor 1 ruimt op. Een ander spoor wijzigt alleen de regel van het eigen commando |
| `tests/scenarios.ts` | Alleen spoor 6 |
| `scripts/ci/trivy/uitzonderingen-images.yaml` en `infra/images/` | Alleen spoor 7 |
| `docs/ontwerp/schermen/` (schermenboek) | Spoor 4 en 5 leggen alleen hun eigen schermen vast. Alle schermen opnieuw: alleen spoor 8, in golf 3 |
| `packages/design-system/` | Alleen spoor 8 |
| `docs/dreigingsmodel/*.md` | Een rij is één regel. Wijzig alleen de rijen van je eigen spoor; spoor 1 gaat als eerste |

## De sporen

| Spoor | Onderwerp | Issues | Golf | PR's |
| --- | --- | --- | --- | --- |
| 1 | Drift in de documentatie | #196.4, #279.3, #280.1, #289.2, #290.2, #296.4, #297.2, #302.2 | 1 | 1 |
| 2 | Autorisatie en audit in de API | #289.1, #290.1, #302.1, #279.2, #254 | 1 | 5 |
| 3 | Herstel en logging | #281, #279.1, #196.1, #196.2, #196.3 | 2 | 4 |
| 4 | Foutcontract, team-ID en documenten | #255, #263, #264, #265 | 2 | 3 |
| 5 | Het verslag in de werkplek | #256, #257, #272, #273 | 2 | 4 |
| 6 | CI, cluster en lokaal | #259, #297.1, #260, #258, #275, #276, #267, #269 | 1 | 4 |
| 7 | Images van anderen en uitzonderingen | #246, #296.1, #296.2, #296.3, #280.2 | 1 | 3 |
| 8 | Schermenboek en design system | #268, #266, #262 | 3 | 3 |

De notatie `#196.4` betekent: punt 4 van issue #196.

### Spoor 1: drift in de documentatie

Alleen documentatie, geen code. Eén PR. Gaat als eerste, zodat de andere sporen op schone documenten bouwen.

- #196.4 en #290.2: lijken al opgelost [A]; nakijken en afmelden.
- #279.3: de dubbele regel over LES-0014 in `CLAUDE.md` samenvoegen.
- #280.1: `infra/k8s/README.md`, de regel over een back-up uit een ouder schema.
- #289.2: `werkvoorraad.md` E1 noemt nog "de twee meldingroutes".
- #296.4 en #297.2: de stand van documenten en contactmoment in de review en in `concept-specificaties/README.md`.
- #302.2: `retry-after` bij de headers in ADR-0018.
- Erbij [P]: de regelnummers in `verdelen.md` (9) en `documenten.md` (2) vervangen door namen, zoals in #316.
- Klaar als: `pnpm controle` groen, en elke naam waarnaar je verwijst staat letterlijk in de code.

### Spoor 2: autorisatie en audit in de API

Bestanden: in `apps/api/src/wmo-melding/` de mappen `application/` en `domain/` en de integratietests, en de axe-run
van de werkplek in `tests/toegankelijkheid/werkplek/`.

1. #289.1: `WerkvoorraadBekijken` toetst rol en doel (`toetsDoel`), zoals `MijnTeamsBekijken`. Weigering: besluit B1.
2. #290.1: een auditregel als de BRP het BSN niet bevestigt, in een nieuwe transactie (`auditInNieuweTransactie`).
3. #302.1: `POST /contactmomenten/:id/melding` zonder token, als inwoner en als teamleider.
4. #279.2: de toets "naar is de huidige consulent" als functie in `domain/herverdelen.ts`, met R-010 en een unittest.
5. #254: toetsen dat de doelbalk hetzelfde doel noemt als de auditregel. Aanpak: besluit B2.
- `pnpm controle:omgeving` bij stap 1, 2, 3 en 5.

### Spoor 3: herstel en logging

Bestanden: `apps/api/src/database/herstel.ts`, `scripts/cluster/`, `apps/api/src/log/`, de foutafhandeling van de BFF.

1. #281: het herstel weigert een back-up van een andere gemeente, vóór er iets verandert. Met een test.
2. #279.1 en #196.1: het herstel en de tabellen van `personen` (besluit B7), en de auditregel per getoonde persoon
   (besluit B8).
3. #196.2: migratie 0018 logt via `log/log.ts`. [Q] Een migratie die al is uitgevoerd, wijzigen we niet zomaar: leg
   eerst voor hoe.
4. #196.3: de BFF krijgt hetzelfde foutfilter als de API (besluit B9), en `werkvoorraad.md` I7 volgt.
- Vereist Docker; stap 1 en 2 ook `scripts/ci/test-herstel-audit.sh` en, als het kan, `pnpm cluster:oefen-herstel`.

### Spoor 4: foutcontract, team-ID en documenten

Bestanden: de 422's van documenten, herverdelen en overdragen in de API; in de werkplek `documenteisen.ts`,
`herverdeeleisen.ts`, `overdrachtfouten.ts`, `HerverdeelFormulier.tsx`, `OverdragenScherm.tsx` en het documentenscherm;
`api-proxy.controller.ts` in de BFF.

1. #255 en #263: een vaste `reden` als veld bij deze 422's, met een aanvulling op ADR-0028. Daarna kunnen de tabellen
   en contracttests in de werkplek weg, en staan de woorden bij de redenen op één plek.
2. #264: de vorm van het team-ID (besluit B4), met migratie 0023 en een negatieve test.
3. #265: de time-out van de BFF op de grote routes (besluit B3).
- `pnpm controle:omgeving` bij elke stap. Alleen de eigen schermen opnieuw vastleggen.

### Spoor 5: het verslag in de werkplek

Bestanden: `VerslagScherm.tsx`, `VerslagCorrecties.tsx`, `verslag-verstrekken.ts`, `correctie-afhandelen.ts`.
Na #315 liggen de velden van deze antwoorden vast (`CONCEPT_VELDEN`, `VERSTREKT_VELDEN`, `VERWERKT_VELDEN`): een nieuw
veld is een bewuste wijziging van lijst en test.

1. #256: de letter als veld bij `ongeldig onderwerp`, met een aanvulling op ADR-0028.
2. #257: `bijgewerkt` als voorwaarde bij verstrekken en verwerken, 409 als het concept intussen veranderde (besluit
   B5). Raakt ADR-0028 en `verslag.md` T2 en T4.
3. #272: waarschuwen bij wegklikken met wijzigingen die niet zijn opgeslagen.
4. #273: de verschillen tussen twee versies tonen. Eerst een lo-fi voorstel in het issue, dan wachten op akkoord
   (besluit B10).
- `pnpm controle:omgeving` bij elke stap. Alleen de eigen schermen opnieuw vastleggen.

### Spoor 6: CI, cluster en lokaal

Bestanden: `scripts/ci/`, `scripts/cluster/`, `scripts/lokaal.sh`, `tests/scenarios.ts`, `package.json`.

1. Klein en los: #269 (lintwaarschuwing), #276 (de tekst in `lokaal.sh`), #267 (`engines` op de echte ondergrens).
2. #259 en #297.1: `tests/toegankelijkheid/` en `tests/drivers/database/` in `cluster-nodig.sh`, met een geval in
   `test-cluster-nodig.sh`.
3. #260: de race van de herstelpod lijkt opgelost met `herstel-sonde.mjs` [A]. Nakijken in de laatste runs van de
   job `cluster` en afmelden.
4. #258: één vol verslag opslaan achter het echte nginx in `cluster:specificaties`.
5. #275: de teamwerkvoorraad van Tara groeit in een omgeving die blijft staan. Eerst een voorstel: wat ruimt wie op.
- Stap 2 en 4 met het label `cluster` op de PR.

### Spoor 7: images van anderen en uitzonderingen

Bestanden: `infra/compose/`, `infra/k8s/base/basis/`, `infra/images/Dockerfile`, `scripts/ci/trivy/`,
`scripts/ci/images*.sh`.

1. #246: de 14 bevindingen met een fix. Per image een nieuwere versie of digest, in compose en k8s tegelijk
   (LES-0013). Zonder uitgebracht image: een uitzondering met reden en einddatum, met akkoord van Matthijs.
2. #296.1 en #296.3: de controle weigert een einddatum verder dan 30 dagen, en 14 dagen voor eigen images; kopjes en
   redenen in `uitzonderingen-images.yaml` bijwerken.
3. #296.2 en #280.2: nginx alleen ophogen, nooit terug; en de bump van Trivy nakijken zoals ADR-0022 vraagt.
- [F] Twee uitzonderingen lopen af op 2026-12-07 en 2026-12-30; dit spoor neemt die data over.
- Vereist Docker. Raakt `infra/compose/`: `pnpm controle:omgeving` verplicht (LES-0003).

### Spoor 8: schermenboek en design system

Pas in golf 3, als spoor 4 en 5 klaar zijn: dit spoor legt alle schermen opnieuw vast.

1. #268: de PNG's kleiner (besluit B6).
2. #266: het portaal volledig in het schermenboek, en een bewaking in CI dat `pnpm schermenboek` blijft werken.
3. #262: de bouwstenen bevestiging, keuzegroep en keuzelijst in `packages/design-system/`, en `Melding` wordt
   `Mededeling`.

## Volgorde

| Golf | Sporen | Waarom |
| --- | --- | --- |
| 1 | 1, 2, 6, 7 | Weinig besluiten nodig, weinig overlap. Spoor 1 als eerste mergen |
| 2 | 3, 4, 5 | Raken ADR's; starten als de besluiten hieronder genomen zijn |
| 3 | 8 | Legt alle schermen opnieuw vast, dus na spoor 4 en 5 |

- [A] De rem zit bij het nakijken en mergen, niet bij het bouwen: samen ongeveer 27 pull requests. Daarom hoogstens
  vier sporen tegelijk.
- [P] Een spoor wacht op de merge van zijn vorige PR voordat het de volgende opent. Zo blijft elke PR klein en
  botst een spoor niet met zichzelf.

## Besluiten vooraf

`CLAUDE.md` zegt: bij alles wat een ADR raakt eerst een plan, en wachten op akkoord. [F] Matthijs gaf op 2026-12-03
akkoord op de voorstellen hieronder (B1 tot en met B9). Dat geldt als het akkoord voor het spoor; de aanvulling op de
ADR staat in dezelfde PR. B10 is geen besluit: daar komt eerst een voorstel.

| # | Spoor | Vraag | Besluit (akkoord 2026-12-03) |
| --- | --- | --- | --- |
| B1 | 2 | #289.1: wat krijgt iemand zonder de rol consulent op `GET /werkvoorraad`? | 403 zonder auditregel, zoals `GeenTeamleider` (T6) |
| B2 | 2 | #254: een test, of het doel als veld in de API? | Een test in de axe-run die de laatste auditregel vergelijkt met de doelbalk |
| B3 | 4 | #265: ruimere time-out, of een idempotentiesleutel? | Nu een ruimere time-out op de twee grote routes; de sleutel blijft een [Q] in ADR-0030 |
| B4 | 4 | #264: een check in de database, of een eigen schema in de API? | Een check op `team.id` in de database (migratie 0023), en de testgegevens passen zich aan |
| B5 | 5 | #257: 409 op `bijgewerkt`, of de verstrekte onderwerpen in het antwoord? | 409 op `bijgewerkt` |
| B6 | 8 | #268: hoe worden de PNG's kleiner? | `deviceScaleFactor: 1` voor de werkplek, en alleen gewijzigde schermen vastleggen |
| B7 | 3 | #279.1: is het herstel een uitzondering op "alleen de adapter leest `persoon`"? | Ja, zoals de migraties; noemen in ADR-0025 |
| B8 | 3 | #196.1: is een persoons-ID tonen bij het herstel een raadpleging? | Ja: per getoonde persoon een auditregel (LES-0009) |
| B9 | 3 | #196.3: krijgt de BFF hetzelfde foutfilter als de API? | Ja |
| B10 | 5 | #273: hoe toont de werkplek de verschillen? | Geen besluit vooraf: eerst een lo-fi voorstel |

## Startopdracht per agent

[F] Elke sessie krijgt dezelfde opdracht (akkoord 2026-12-03), met alleen het spoornummer anders:

> Lees `docs/ontwerp/plan-achterstand-in-sporen.md` en voer spoor N uit, stap voor stap, volgens de spelregels in
> dat plan. Begin met nakijken wat op `main` nog open is. Open per stap een pull request en volg hem tot hij groen
> is. Stop en vraag bij een [Q] die niet onder "Besluiten vooraf" staat.
