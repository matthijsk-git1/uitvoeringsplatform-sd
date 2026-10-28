# Uitvoerronde fase 1: bestaande controles en branchbescherming

- **Datum:** 2026-10-28, uitgevoerd tussen 00:30 en 01:00 UTC
- **Plan:** stap 1.1, 1.2 en 1.4 van het herstel- en bewijsplan (voorstel, PR #141). Stap 1.3 en 1.5 zijn
  van Matthijs en staan nog open.
- **Uitgevoerd door:** Claude Code, in een cloudcontainer
- **Onderzochte commit:** `e5919531dbd9ecfa7135d8a5104d0a4a56139d3d`. Dat is `main` na PR #140; tijdens de
  ronde is `main` niet verschoven. De audit onderzocht nog `54a21c8`. Tussen beide zit alleen PR #140:
  `apps/api/src/regel-ids.test.ts` en een regel in `.claude/rules/domein.md`.
- **CI-run op dezelfde SHA:** [40607448173](https://github.com/matthijsk-git1/uitvoeringsplatform-sd/actions/runs/40607448173),
  push naar `main`, conclusie `success`.

## Werkwijze

- **Worktree:** de ronde draaide in een losse worktree van precies die SHA, buiten de repository. Er is niets
  aan de code veranderd.
- **Exitcodes (eis 1):** elke stap draaide via een klein hulpscript. Dat zet `set -o pipefail`, schrijft de
  uitvoer naar een log zonder pipe, en bewaart de exitcode van het commando zelf. Er is geen `|| true`
  gebruikt. De logs staan buiten de repository; hieronder staan alleen de uitkomsten.
- **Omgeving:**
  - **Node:** 24.22.1. De container had 22.22.0. `.nvmrc` vraagt 24, dus 24.22.1 komt van nodejs.org, gecontroleerd
    met `SHASUMS256.txt`. Welke 24.x CI gebruikte, is niet nagelezen.
  - **pnpm:** 12.11.2.
  - **Docker:** 29.9.2. De daemon stond niet aan en is voor deze sessie gestart.
  - **kind, flux, cosign en kubectl:** geïnstalleerd met `scripts/ci/cluster-tools.sh`, met vaste checksums.
  - **`/etc/hosts`:** `127.0.0.1 keycloak.localhost`, zoals de job `cluster` dat ook zet.
- **Afwijking van CI:** Docker Hub gaf `429 Too Many Requests` voor anonieme pulls via de gedeelde proxy. Daarom
  draaide de daemon vanaf stap 3 met de mirror `mirror.gcr.io`. Alle images in de compose-bestanden staan op
  een digest; de opgehaalde inhoud is dus dezelfde als in CI.

## Uitkomst per CI-job (eis 2)

De CI-uitkomst komt uit run 40607448173. De duur in CI loopt van de start tot het einde van de job; de lokale duur
is die van het commando.

| CI-job | Lokaal commando | Lokale exitcode | Lokale duur | CI op dezelfde SHA | Verschil |
| --- | --- | --- | --- | --- | --- |
| `controles` | `pnpm install --frozen-lockfile`, daarna `pnpm controle` | 0 en 0 | 8 s en 44 s | `success` (job 1 min 49 s) | Geen. Lokaal 832 unittests geslaagd (API 666, BFF 119, portaal 28, werkplek 19); `pnpm audit` zonder hoog of kritiek |
| `omgeving` | `pnpm controle:omgeving` | Poging 1: 1. Poging 2: 0 | 2 s; 174 s | `success` (job 3 min 55 s) | Poging 1 stopte bij het ophalen van de images (Docker Hub 429). Er draaide geen test; dat is geen herhaling tot het groen is. Poging 2, met de mirror: 80 regels "ok", 0 regels "FOUT"; CI ook 80 "ok" en 0 "FOUT" |
| `geheimen` | Niet lokaal | — | — | `success` (8 s) | gitleaks staat niet in de container en de job gebruikt `gitleaks-action`. Een losse gitleaks-binary van een andere versie meet iets anders, dus dat is niet geprobeerd |
| `sast` | `bash scripts/ci/sast.sh` | 1 | 17 s | `success` (52 s) | **Blokkade.** Het Semgrep-image komt niet binnen: Docker Hub geeft 429, de mirror heeft het platformmanifest niet. Semgrep heeft niet gescand; de exitcode zegt niets over de code |
| `kwetsbaarheden` | `bash scripts/ci/kwetsbaarheden.sh` | 1 | 6 s | `success` (32 s) | **Blokkade.** Trivy start, maar kan in zijn container het certificaat van de proxy niet verifiëren (`x509: certificate signed by unknown authority`). De database is niet geladen en er is niets gescand |
| `images` | `bash scripts/ci/images.sh` | 1 | 8 s | `success` (1 min 30 s) | **Blokkade.** Een diagnosebuild met volledige uitvoer laat zien dat corepack in de build pnpm niet van het npm-register kan halen (`self-signed certificate in certificate chain`). Dezelfde oorzaak: binnen een container wordt de proxy niet vertrouwd |
| `cluster` | `bash scripts/ci/cluster.sh` | Niet uitgevoerd | — | `success` (10 min 12 s) | Niet gestart: hij bouwt de images met hetzelfde `images.sh` en loopt dus op dezelfde blokkade vast |

## Scenario's die alleen via de API draaien (eis 3)

De aantallen komen uit de samenvatting van Serenity/JS in de uitvoer, niet uit de lijst.

| Run | Teamwerkvoorraad | Werkvoorraad | Totaal | Uitkomst |
| --- | --- | --- | --- | --- |
| Lokaal, via de API | 18 | 5 | 23 | 23 geslaagd |
| Lokaal, via de browser | 6 | 5 | 11 | 11 geslaagd |
| CI 40607448173, via de API | 18 | 5 | 23 | 23 geslaagd |
| CI 40607448173, via de browser | 6 | 5 | 11 | 11 geslaagd |

- **Overgeslagen in de browserrun:** 12 scenario's, allemaal uit de teamwerkvoorraad. De reden staat in
  `tests/scenarios.ts`: in week 3 was er geen scherm voor de teamleider (besluiten-teamleider T7).
- **Klopt met de lijst:** `ALLEEN_VIA_DE_API` noemt er ook 12, en 23 − 12 = 11.
- **Geen scenario kwijt:** er ontbreekt geen scenario in beide runs, en `controleer-scenarios.ts` meldt "23
  scenario's uitgevoerd, 0 uitgesteld".

## Stap 1.2: de CI-log van `omgeving` nagelezen

- In de log van de job `omgeving` van run 40607448173 staan 80 regels "ok" en geen enkele "FOUT". Lokaal is dat
  even veel.
- **De kennisgever draaide echt (T-07):** "kennisgever rondt een ronde af in vlietdorp" en "… in heuvelstad",
  "stopt netjes bij SIGTERM" en "geen e-mailadres in de log". Het stille overslaan uit T-07 is dus op deze SHA
  niet gebeurd. De zwakte zelf bestaat nog: als `main.js` ontbreekt, slaat het script de controle over zonder
  fout.
- **Integratietests:** API 16 bestanden en 184 tests; BFF 1 bestand en 15 tests. Lokaal en in CI zijn de aantallen
  gelijk.

## Stap 1.4: steekproef op de werking van de branchbescherming

- **Steekproef:** de laatste 20 gemergde PR's, van #121 tot en met #140, ook vier van Dependabot en twee
  bewerkingen in de webeditor. Per PR heb ik de check runs op de head-commit gelezen, alleen lezend via de
  GitHub-API.
- **Uitkomst [F]:** elke PR heeft precies de zeven checks `controles`, `geheimen`, `kwetsbaarheden`, `sast`,
  `images`, `cluster` en `omgeving`, alle met conclusie `success`. Geen PR is gemerged met een rode of
  ontbrekende check.
- **Opvallend [F]:** bij #135 meldt de API voor `geheimen` de status `in_progress` met conclusie `success` en een
  eindtijd. Dat is waarschijnlijk een momentopname van de API [A]; het verandert de uitkomst niet.
- **Aanwijzing dat de branch bij moet zijn met `main` [A]:** #116 werd om 17:27 gemerged. De checks van #115
  begonnen daarna (17:27:59) en #115 werd om 17:47 gemerged. Dat past bij een ruleset die eist dat de branch
  bij is. Het bewijst het niet.
- **Wat dit niet aantoont:**
  - Dat een rode check een merge écht tegenhoudt. In de steekproef zit geen rode PR.
  - Of er een bypass bestaat.
  - Of een goedkeuring verplicht is.
  
  Dat kan alleen de vastlegging van de ruleset in stap 1.3 (Matthijs) laten zien. Zie hieronder voor zijn
  bevestiging van later op dezelfde dag.

## Stap 1.3: bevestiging van Matthijs (2026-10-28, na deze ronde)

Bron: bevestiging van Matthijs op 2026-10-28. Dit is niet zelf uitgelezen; een export van de ruleset is er niet.

- **Bevestigd:**
  - de branchbescherming staat aan voor `main`;
  - alle zeven CI-jobs zijn verplicht voordat er gemerged kan worden;
  - die verplichting geldt ook voor zijn beheerdersaccount: er is geen bypass;
  - een PR-branch moet bijgewerkt zijn met `main` voordat er gemerged kan worden. Dat is een aanvullende
    bevestiging van dezelfde dag. `review-week-4.md:114-115` (2026-10-20) registreerde het al, en de volgorde
    van #116 en #115 hierboven past erbij.

Daarmee zijn alle drie de instellingen bevestigd door Matthijs. Ze zijn niet zelf uitgelezen en niet in de
praktijk getest.

Wat ik zelf uitlas, staat erboven en verandert niet: `protected: true`, en 20 PR's met de zeven groene checks.
Samen met de bevestiging is de vraag "kan er gemerged worden zonder de zeven groene jobs?" beantwoord met nee,
ook voor de beheerder.

## Blokkades en wat ze oplossen

1. **Proxycertificaat in containers.** Dit blokkeert `sast`, `kwetsbaarheden`, `images` en `cluster`. Processen
   in een container vertrouwen de TLS-proxy van deze cloudomgeving niet. Een oplossing in de repository zou de
   Dockerfile en de compose-bestanden van Semgrep en Trivy aanpassen, alleen voor deze omgeving. Dat is niet
   gedaan: het verandert wat er gemeten wordt, en het valt buiten deze ronde. Lokaal op een eigen machine en in
   CI speelt dit niet.
2. **Docker Hub 429** voor anonieme pulls via de gedeelde proxy. Opgevangen met een mirror (zie de werkwijze).
   Voor het Semgrep-image hielp dat niet.
3. **Node 22 in de container.** Deze ronde gebruikte Node 24.22.1. Om dat blijvend te regelen, kan de installatie
   van Node 24 in het setupscript van de cloudomgeving.

## Conclusie

- **Lokaal op dezelfde SHA aangetoond:** `controles` en `omgeving`, met dezelfde uitkomst als CI: dezelfde
  aantallen "ok", tests en scenario's, en geen fouten.
- **Lokaal niet uitvoerbaar:** `geheimen`, `sast`, `kwetsbaarheden`, `images` en `cluster`. Ze zijn groen in
  CI op deze SHA, maar door de blokkades hierboven lokaal niet onafhankelijk bevestigd.
- **Branchbescherming:** in de steekproef heeft elke gemergde PR de zeven groene checks (zelf uitgelezen). Dat
  ze verplicht zijn, ook voor het beheerdersaccount, en dat een PR-branch bij moet zijn met `main`, berust op de
  bevestiging van Matthijs op 2026-10-28. Over deze instellingen staat geen punt meer open.
- **Nieuwe bevindingen voor de audit:** geen. T-07 staat nog: de zwakte bestaat, alleen deed hij zich op deze SHA
  niet voor.
