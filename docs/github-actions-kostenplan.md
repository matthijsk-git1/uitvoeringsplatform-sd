# Plan: zuiniger met GitHub Actions, ook als we meer gaan bouwen

Stand 2026-12-08, gemeten op `main` en via de API van GitHub. Status: [F] akkoord van Matthijs op 2026-12-08
op de volgorde in drie pull requests (zie "Uitvoering" onderaan). De rest is [P] voorstel.

Labels: [F] feit met bron of meting, [P] voorstel, [A] aanname, [Q] open vraag.

## Kort

- [F] In de 30 dagen van 9 november tot en met 8 december draaiden er 1.152 eigen runs, samen 16.437
  factureerbare minuten. Tegen de actuele prijs van $0,006 per minuut is dat $98,62; het tegoed van GitHub Pro
  ($18 per maand) gaat daar nog af.
- [F] De kosten lopen op door twee dingen tegelijk. Er zijn meer runs (acht sporen naast elkaar sinds 3
  december), en elke run wordt zwaarder: de job `omgeving` duurde half november gemiddeld 284 seconden en op 7 en
  8 december 676. November kostte 7.236 minuten; december staat na acht dagen op 9.201.
- [F] De inrichting is al netjes: één runnertype (Linux, 2 cores), overal een time-out, concurrency met
  afbreken, actions op een commit-SHA, minimale permissions. De verspilling zit niet in slordigheid maar in drie
  patronen: `main` toetst na elke merge opnieuw wat de pull request net groen toetste (25%), een PR met alleen
  documentatie draait de zware jobs (4%), en elke job wordt naar boven afgerond op een hele minuut (19%).
- [F] Daarbovenop draait een PR de zware jobs gemiddeld 2,7 keer voordat hij gemerged is: op tussentijdse
  commits, op de laatste eigen commit, en nog eens nadat de branch is bijgewerkt met main. Dat laatste is bij
  meerdere agents (of mensen) naast elkaar de regel: 140 van de 186 PR's zijn minstens één keer bijgewerkt.
- [P] Vijf snelle maatregelen halen ongeveer een derde van de minuten weg zonder één controle te schrappen. Met
  de zware jobs één keer per PR, aan de poort (S2), is dat ongeveer de helft. Bijgesteld op 2026-12-09, bij de
  uitvoering: S2 levert 11 tot 15 procent op, niet 18; samen 43 tot 47 procent (zie S2, "Bijgesteld").
- [P] Self-hosted runners en grotere runners lonen niet: het omslagpunt ligt rond 80.000 minuten per maand,
  vijf keer het huidige volume. Grotere runners bestaan op een persoonlijk account niet.
- Eerlijk over de orde van grootte: het gaat nu om tientallen dollars per maand. Een dag werk aan de pipeline
  kost meer dan een half jaar besparing. Het plan kiest daarom maatregelen die ook de groei afvangen, en laat
  de rest liggen.

## 1. Huidige situatie

### Wat er draait

[F] Vier workflows en de updates van Dependabot. Geen herbruikbare workflows, geen composite actions, geen
matrix, geen macOS of Windows, geen cache en geen larger runner.

| Workflow | Triggers | Jobs | Runner | Time-out | Artifacts |
| --- | --- | --- | --- | --- | --- |
| `ci.yml` | `pull_request` (opened, synchronize, reopened, labeled), `push` op main, maandag 06:00 UTC, handmatig | `controles`, `geheimen`, `kwetsbaarheden`, `sast`, `images`, `wijzigingen`, `cluster`, `omgeving` | ubuntu-24.04 | 5 tot 30 min per job | `sbom` (elke run), `browser-sporen-*` (bij een fout), `gitleaks-results.sarif` (door de action) |
| `images-van-anderen.yml` | `pull_request`, dagelijks 04:23 UTC, handmatig | `nodig`, `scan`, `issue` | ubuntu-24.04 | 5 tot 15 min | `sbom-images-van-anderen` |
| `feestdagentabel.yml` (sinds 2026-12-22) | maandag 06:11 UTC, handmatig | `issue` | ubuntu-24.04 | 5 min | geen |
| `volume.yml` (sinds 2026-12-25) | maandag 05:41 UTC, handmatig | `volume` | ubuntu-24.04 | 20 min | geen |
| Dependabot Updates | door GitHub | 1 per ecosystem | ubuntu-latest | n.v.t. | geen |

- [F] Concurrency: per pull request breekt een nieuwe push de vorige run af; op main heeft elke commit een eigen
  run.
- [F] De ruleset `main` eist zeven checks (`cluster`, `controles`, `geheimen`, `images`, `omgeving`, `sast`,
  `kwetsbaarheden`) en eist dat de branch bij is met main voor de merge (`strict`). Reviews zijn niet verplicht.
- [F] `pnpm install` duurt 6 seconden; een cache voor dependencies levert niets meer op.
- [F] Artifacts: 2.050 stuks, samen 159 MB, bewaartermijn 90 dagen (de standaard). Pro heeft 1 GB inbegrepen.

### Prijzen en regels (documentatie van GitHub, opgehaald op 2026-12-08)

- [F] Linux 2 cores $0,006 per minuut; Linux arm64 2 cores $0,005; Linux 1 core (`ubuntu-slim`) $0,002; Windows
  $0,010; macOS $0,062. Er zijn geen vermenigvuldigingsfactoren meer; het tegoed is een bedrag in dollars.
  Bron: `docs.github.com/en/billing/reference/actions-runner-pricing`.
- [F] Tegoed per maand: Free $12 (2.000 Linux-minuten), Pro $18 (3.000), Team $18, Enterprise Cloud $300.
  Artifact-opslag inbegrepen: Free 500 MB, Pro 1 GB; daarboven $0,25 per GB per maand. Cache: 10 GB per repo
  inbegrepen, daarboven $0,07 per GB. Bron: `docs.github.com/en/billing/concepts/product-billing/github-actions`.
- [F] Elke job wordt naar boven afgerond op een hele minuut. Zelfde bron als de prijzen.
- [F] In een publieke repo zijn de standaardrunners gratis; self-hosted runners zijn gratis. De aangekondigde
  heffing van $0,002 per minuut op self-hosted runners is op 15 december 2025 uitgesteld, zonder nieuwe datum.
  Bronnen: `docs.github.com/en/actions/concepts/billing-and-usage` en
  `github.com/resources/insights/2026-pricing-changes-for-github-actions`.
- [F] Larger runners zijn er alleen voor organisaties op Team of Enterprise Cloud. Linux 4 cores $0,012, 8 cores
  $0,022, 16 cores $0,042. Bron: de prijspagina hierboven.
- [F] De runs van Dependabot zelf tellen niet mee. De runs van onze workflows op een PR van Dependabot wel. Bron:
  `docs.github.com/en/code-security/dependabot/working-with-dependabot/about-dependabot-on-github-actions-runners`.
- [F] Een workflow die door `paths:` niet start, laat een verplichte check op "pending" staan; een job die door
  een `if:` overslaat, telt als geslaagd. Bron: `docs.github.com/en/pull-requests/` ... `/troubleshooting-required-status-checks`.
  Daarom werken onze workflows met een job die beslist, niet met `paths:`.

### Top 5, per workflow en trigger

| # | Workflow en trigger | Runs | Minuten | Kosten | Aandeel |
| --- | --- | --- | --- | --- | --- |
| 1 | `ci` op pull request | 500 | 10.520 | $63,12 | 64,0% |
| 2 | `ci` op push naar main | 182 | 5.209 | $31,25 | 31,7% |
| 3 | `images van anderen` op pull request | 422 | 502 | $3,01 | 3,1% |
| 4 | `ci` wekelijks | 5 | 134 | $0,80 | 0,8% |
| 5 | `images van anderen` dagelijks | 24 | 72 | $0,43 | 0,4% |
|   | Totaal | 1.133, en 19 afgebroken voordat een job startte | 16.437 | $98,62 | 100% |

[F] Dependabot Updates: 74 runs, 120 minuten, niet gefactureerd.

### Top 5, per job

| # | Job | Keer gedraaid | Gemiddeld (geslaagd) | Op 7 en 8 december | Minuten | Kosten | Aandeel |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `omgeving` | 682 | 431 s | 676 s | 4.913 | $29,48 | 29,9% |
| 2 | `cluster` | 464 (201 keer overgeslagen) | 647 s | 799 s | 4.702 | $28,21 | 28,6% |
| 3 | `controles` | 682 | 158 s | 207 s | 2.016 | $12,10 | 12,3% |
| 4 | `images` | 682 | 108 s | 117 s | 1.469 | $8,81 | 8,9% |
| 5 | `sast` | 681 | 55 s | | 779 | $4,67 | 4,7% |
|   | `kwetsbaarheden` (34 s), `geheimen` (12 s), `wijzigingen` (10 s), `nodig` (9 s), `scan`, `issue` | | | | 2.558 | $15,35 | 15,6% |

- [F] Per gemergde pull request (183 in deze periode): 89,8 minuten, $0,54.
- [F] Het echte gefactureerde bedrag kon deze analyse niet lezen (de billing-API is voor de sessie afgesloten).
  De minuten komen uit begin- en eindtijd van elke job, per job naar boven afgerond. Matthijs meldt dat de laatste
  factuur duidelijk lager was dan $80; dat past bij november (7.236 minuten, $43 min $18 tegoed is ongeveer $25).
- [Q] Het exacte bedrag van de factuur van november, om de rekenwijze één keer te ijken (besluit B7).

## 2. Waar de verspilling zit

De punten uit de opdracht, elk met wat de meting zegt. De bedragen overlappen; tel ze niet op.

| Punt | Bevinding | Minuten per 30 dagen |
| --- | --- | --- |
| Dubbele runs op dezelfde inhoud | [F] Geen `push` en `pull_request` op dezelfde commit. Wel: alle 183 merges op main hebben precies dezelfde inhoud (dezelfde git-tree) als de PR-head die net groen was; `strict` dwingt dat af. De run op main toetst dus opnieuw wat al getoetst is. | 5.209, waarvan 4.042 aantoonbaar dubbel |
| Branch bijwerken met main | [F] 197 PR-runs draaiden op een merge van main in de branch: het gevolg van `strict` met veel PR's naast elkaar. 140 van de 186 PR's zijn minstens één keer bijgewerkt, 43 twee keer of vaker. 34 keer was de bijgewerkte branch alweer ingehaald door een volgende merge voordat de PR erin kon (624 minuten). | 4.337 |
| Zware jobs meer dan één keer per PR | [F] `omgeving` draaide 495 keer op een PR, voor 183 merges: 2,7 keer per PR. De run die de merge mogelijk maakte (de laatste) kostte aan zware jobs 2.367 minuten; alle runs daarvoor 4.027. Een zware job faalt zelden: in 29 van de 390 afgeronde PR-runs faalde alleen een zware job (7%). | 4.027 |
| Ontbrekende padfilters | [F] 32 PR's raakten alleen `docs/` of `*.md`; ze draaiden 70 keer de volle pipeline, en na de merge nog 35 keer op main. | 1.194 op de PR, 990 op main |
| Concurrency | [F] Aanwezig en goed. 129 runs zijn afgebroken door een nieuwe push; ze hadden gemiddeld al 12 minuten verbruikt. | 1.566 |
| Mislukte runs | [F] 57 runs faalden (50 van `ci`). Faseren (zware jobs pas na `controles`) had hoogstens 327 minuten bespaard. | 1.182 |
| Caching | [F] Niets gecachet, en dat kost weinig: install 6 s. Wel elke run opnieuw: Chromium met systeempakketten (31 tot 37 s), de images van postgres, Keycloak, SeaweedFS en Mailpit (30 s), en de build van het API-image zonder layer-cache (55 s, in `images` en nog eens in `cluster`). | zie S4 en S5 |
| Matrices | [F] Geen. | 0 |
| Dure runners | [F] Geen. Alles Linux, 2 cores. | 0 |
| Time-outs | [F] Op elke job. `omgeving` komt er dichtbij: 676 s gemiddeld bij een grens van 900 s. | 0 |
| Zware tests op elke push | [F] `omgeving` (specificaties via API en browser, axe, schermenboek) draait op elke PR-push en elke merge. `cluster` heeft al change detection (`scripts/ci/cluster-nodig.sh`) en sloeg 201 van de 478 keer over. | zie S1 |
| Draft PR's | [F] Geen filter. [A] Drafts worden weinig gebruikt: nu 1 van de 199. De geschiedenis is niet te meten. Zie S2: de draft is juist de plek om licht te draaien. | onbekend |
| Cron | [F] Wekelijks de volle `ci`, dagelijks de scan van de images van anderen. Niet te vaak. | 206 |
| Artifacts en cache | [F] 159 MB in 30 dagen bij 90 dagen bewaren, dus ongeveer 480 MB in evenwicht; binnen de 1 GB van Pro. Bij twee keer zoveel bouwen komt het op de grens. | $0 nu |
| Dependabot | [F] 27 PR's, 91 runs. 15 van de 27 zijn niet gemerged. Bij ongeveer 40 runs brak het label van Dependabot de eerste run binnen een seconde af; elke job daarvan kostte toch een minuut. | 1.273, waarvan 562 op PR's die niet gemerged zijn en 178 door de labels |
| Afronding per job | [F] De jobs draaiden samen 13.320 minuten en kosten er 16.437. `geheimen` draait 12 seconden en kost 686 minuten; `wijzigingen` 10 seconden en 609; `nodig` 9 seconden en 418. | 3.117 |

Twee bevindingen die niet over kosten gaan, maar wel uit de meting komen:

- [F] De job `scan` van `images van anderen` staat niet in de verplichte checks van de ruleset. De workflow gaat
  ervan uit dat hij verplicht is ("elke check op main is verplicht"). Een bump van Dependabot met een nieuwe
  kwetsbaarheid in postgres of Keycloak wordt nu dus niet tegengehouden. Zie Q3.
- [F] `omgeving` groeit in vier weken van 284 naar 676 seconden en loopt bij dit tempo binnen enkele weken tegen
  de time-out van 15 minuten. Zie S1.

## 3. Quick wins: elk binnen een dag

Gesorteerd op besparing per uur werk. Q3 levert driekwart van de winst. De percentages zijn van de 16.437
minuten; de bedragen gelden bij het volume van de afgelopen 30 dagen en groeien mee.

| # | Maatregel | Besparing per 30 dagen | Moeite | Risico | Raakt |
| --- | --- | --- | --- | --- | --- |
| Q1 | `wijzigingen` en `issue` op `ubuntu-slim` (1 core, $0,002) | $2,53 (2,6%) [F] | 10 minuten | Laag. Draait in een container zonder Docker; deze jobs doen alleen `git diff` en een API-aanroep. De runner is niet op een Ubuntu-versie vast te zetten. | `ci.yml`, `images-van-anderen.yml` |
| Q2 | Dependabot zonder labels (`labels: []`), zodat het label de eerste run niet afbreekt | 178 min, $1,07 (1,1%) [F] | 15 minuten | Laag. De PR's van Dependabot verliezen hun labels. [A] Dat `labels: []` ook de standaardlabels weghaalt, eerst toetsen op één PR. | `dependabot.yml` |
| Q3 | Op main overslaan wat op precies dezelfde inhoud al groen was | 4.042 min, $24,25 (24,6%) [F] | 1 dag | Midden, zie hieronder | `ci.yml`, ADR-0021 |
| Q4 | PR met alleen documentatie: `omgeving`, `images` en `cluster` overslaan | 693 min, $4,16 (4,2%) [F] | 3 uur | Laag tot midden, zie hieronder | `ci.yml` |
| Q5 | De PR-kant van `images van anderen` naar `ci.yml`, de beslissing in de job `wijzigingen` | 418 min, $2,51 (2,5%) [F] | 2 uur en een wijziging van de ruleset | Laag. Lost ook de niet-verplichte `scan` op. | beide workflows, de ruleset |
|   | Samen | 5.331 min en Q1: $34,52 (35%) | ongeveer 2 dagen | | |

Na de quick wins: ongeveer 11.100 minuten bij hetzelfde volume, 61 minuten per gemergde PR.

### Q3: main toetst niet opnieuw wat al getoetst is

- [F] De ruleset eist dat een branch bij is met main. Daardoor is de inhoud van main na een merge-commit gelijk
  aan de PR-head: bij alle 183 merges van de afgelopen 30 dagen klopte `HEAD^{tree}` met `HEAD^2^{tree}`.
- [P] De job `wijzigingen` bepaalt op main per job of hij mag overslaan: de tree van de merge is gelijk aan die
  van de tweede ouder, en die job is op die commit geslaagd (niet overgeslagen) als check van GitHub Actions.
  Anders draait hij. Een squash, een rebase, een directe push, een API-fout: draaien. Bij twijfel draaien, net
  als in `cluster-nodig.sh`.
- [P] De logica komt in een script in `scripts/ci/` met een test in `pnpm controle`, die vooral toetst wat het
  script moet weigeren (LES-0007).
- [F] Wat op main overblijft: `cluster` voor de merges waar de PR hem oversloeg (999 minuten), en `wijzigingen`.
  De regel uit ADR-0021 "op main altijd" blijft zo in stand voor precies de gevallen waarvoor hij bedoeld is.
- Risico's: een fout in het script laat main ongetoetst. Daartegenover staan de test, de wekelijkse volle run en
  het feit dat dezelfde inhoud al groen was. Een kwetsbaarheid die tussen de PR-run en de merge bekend wordt,
  ziet main niet meer direct; zie hoofdstuk 6, punt 1.
- Raakt ADR-0021 (aanvulling nodig). Elke job krijgt `needs: wijzigingen`; dat kost ongeveer 15 seconden
  wachttijd per run.

### Q4: alleen documentatie

- [P] Dezelfde job beslist: raken alle paden `docs/` of eindigen ze op `.md`, dan slaan `omgeving`, `images` en
  `cluster` over. Eén pad daarbuiten: alles draait. De lijst is een lijst van wat mag overslaan, niet van wat
  moet draaien.
- [F] `controles` blijft draaien (die leest `docs/adr/`), en alle scans blijven draaien: `geheimen`,
  `kwetsbaarheden` en `sast`. Een geheim in een document wordt dus nog steeds gevonden.
- Risico: een bestand onder `docs/` dat een zware job toch leest. [A] Dat is er nu niet buiten de golden cases;
  die blijven buiten de lijst. Uitzoeken voor de bouw.

### Q5: één plek die beslist

- [P] `ci.yml` krijgt de job `scan` voor pull requests; `images-van-anderen.yml` houdt alleen de dagelijkse run
  en de handmatige. De job `nodig` vervalt: `wijzigingen` geeft ook dat antwoord.
- [P] `scan` komt in de ruleset als verplichte check. Dat is een handeling van Matthijs in de instellingen.

## 4. Structurele maatregelen

Gesorteerd op verhouding besparing en moeite. De besparingen zijn schattingen, tenzij er [F] bij staat.

| # | Maatregel | Besparing per 30 dagen | Moeite | Risico |
| --- | --- | --- | --- | --- |
| S2 | De zware jobs één keer per PR, aan de poort: een draft draait licht, "klaar voor review" draait alles | [A] ongeveer 3.000 min (18%) | 1 dag en een spelregel voor agents | Midden, zie hieronder |
| S1 | Change detection per job, ook voor `omgeving` en `controles` | [A] 15 tot 25% van wat na de quick wins overblijft; groeit met elke app | 2 tot 3 dagen, daarna een regel per nieuw onderdeel | Midden: een gat in de tabel mist een fout (LES-0003) |
| S3 | Dependabot: de vier kleine compose-ecosystems in één groep, versie-updates maandelijks | [A] ongeveer 500 min | 1 uur, aanvulling op ADR-0009 | Laag: versie-updates komen later; security-updates blijven direct |
| S4 | Eén keer bouwen: `images` slaat over als `cluster` dezelfde build en scan doet | 602 min, $3,61 (3,7%) [F] | Een halve dag; `cluster` moet dan de SBOM bewaren | Laag |
| S5 | De drie scans in één job (`geheimen`, `kwetsbaarheden`, `sast`) | 580 min, $3,48 (3,5%) [F] | 2 uur en de ruleset | Laag: één check in plaats van drie, dus minder direct zichtbaar welke scan faalt |
| S6 | Layer-cache voor de images en een cache voor Chromium | [A] 300 tot 600 min; door de afronding levert een halve minuut per job niet altijd iets op | 1 dag | Laag tot midden: een cache is een extra ingang voor de supply chain |
| S7 | De trein: meerdere klare PR's in één run toetsen en samen mergen | [A] ongeveer 1.500 min bovenop S2, bij drie PR's per trein | Een coördinator (mens of agent) en een werkwijze | Midden: bij een fout is niet direct duidelijk welke PR het was |

### S1: de pipeline groeit niet mee met elk onderdeel

- [F] `omgeving` draait elke specificatie twee keer (via de API en via de browser), axe op elk scherm en het
  schermenboek. Elke nieuwe functie maakt elke run van elke PR langer. Dat is de groei van 284 naar 676
  seconden.
- [P] Eén script (`scripts/ci/wat-draait.sh`, werknaam) met één tabel: pad naar jobs. `cluster-nodig.sh` en
  `images-van-anderen-nodig.sh` gaan daarin op. Een PR die alleen het portaal raakt, draait de specificaties en
  axe van het portaal, niet die van de werkplek. Een PR die alleen `scripts/cluster/` raakt, draait `cluster` en
  niet `omgeving`.
- [P] `controles` gebruikt de filter van pnpm op geraakte pakketten (`--filter "...[origin/main]"`) voor lint,
  typecheck en unittests. Dat vraagt geen nieuwe dependency.
- [P] Op main, wekelijks en handmatig draait altijd alles. Dat is het vangnet voor een gat in de tabel.
- Dit raakt ADR-0006 en ADR-0021 en vraagt een eigen plan; de winst hangt af van hoe de specificaties te
  splitsen zijn. [Q] Zijn de specificaties per app te draaien zonder de dekking te verliezen?
- Parallel opknippen (sharding) bespaart geen minuten. Elke shard betaalt de opstart opnieuw (install, Chromium,
  images: ruim een minuut) en de afronding. Het koopt alleen wachttijd. [P] Pas inzetten als een PR langer dan
  15 minuten op zijn uitslag wacht; nu is dat ongeveer 13.

### S2: meerdere agents naast elkaar, en de zware jobs één keer per PR

Dit is het patroon dat Matthijs benoemt: meerdere agents (het kunnen ook mensen zijn) maken PR's, en na elke
merge moet de volgende PR eerst worden bijgewerkt met main.

Wat de meting zegt, voor de PR's met code:

| Soort PR-run | Runs | Minuten aan zware jobs |
| --- | --- | --- |
| De poort: de laatste run voor de merge, op een branch die net is bijgewerkt met main | 107 | 1.830 |
| De poort: de laatste run voor de merge, op een eigen commit (main was niet verschoven) | 29 | 537 |
| Tussentijds: een eigen commit, niet de laatste | 192 | 2.605 |
| Een commit die later is weggeschreven (force-push of rebase) | 38 | 556 |
| Bijgewerkt met main, en daarna ingehaald door een volgende merge | 29 | 404 |
| Bijgewerkt met main, en daarna nog eigen werk | 14 | 164 |
| Een PR die niet gemerged is | 38 | 261 |

- [F] Het bijwerken zelf is niet de verspilling. Die ene run op de combinatie met main is wat `strict` belooft:
  niets komt op main dat niet in die samenstelling getoetst is. De verspilling is dat de zware jobs daarvoor
  al een of twee keer gedraaid hebben op een stand die nooit gemerged wordt. Het gangbare verloop is nu: laatste
  eigen commit (volle run), wachten op de merge (mediaan 46 minuten), main is intussen verschoven, bijwerken
  (weer een volle run).
- [P] De poort. Een PR is een draft zolang eraan gewerkt wordt; op een draft draaien `controles` en de scans
  (ongeveer 8 minuten in plaats van 26). Is het werk klaar, dan haalt de agent main binnen en zet de PR op
  "klaar voor review"; dan draait alles, één keer, op de combinatie met main. `ci.yml` krijgt daarvoor het type
  `ready_for_review` en de zware jobs een voorwaarde op de draft-status, via de job `wijzigingen`.
- [A] Besparing ongeveer 3.000 minuten: de 3.600 aan zware jobs buiten de poort (zonder de ingehaalde runs),
  min de keren dat een fout pas aan de poort boven komt en een extra volle run kost (7% van de runs).
- Risico's:
  - Een fout in een zware job komt later boven: aan de poort in plaats van bij de eerste push. Dat gebeurt in
    ongeveer 1 op de 14 runs. De scans en de unittests draaien wel op elke push.
  - Een job die op een draft overslaat, telt als geslaagd. Een draft kan niet gemerged worden, maar in de
    seconden tussen "klaar" en de start van de volle run staan die oude uitslagen er nog. Q3 vangt dat op: main
    slaat alleen over wat op dezelfde inhoud echt geslaagd is, niet wat overgeslagen is. Een te vroege merge
    wordt dus op main alsnog volledig getoetst. [P] Met Q3 als voorwaarde; niet zonder.
  - Het vraagt discipline: wie na "klaar" nog pusht, draait weer vol. Dat is de bedoeling, maar het hoort in de
    spelregels voor agents.
- [P] Twee spelregels erbij, die niets kosten:
  - Main binnenhalen in dezelfde push als de laatste wijziging, niet erna.
  - Na "klaar" werkt de agent de branch niet meer zelf bij. Wie merget, werkt één PR tegelijk bij en wacht op
    groen. Dat voorkomt de 34 runs die door een volgende merge zijn ingehaald (624 minuten).

Bijgesteld bij de uitvoering (2026-12-09):

- [F] De schatting van 3.000 minuten ging ervan uit dat de volle run bij "klaar" de laatste is. Dat is hij
  meestal niet: bij 107 van de 136 gemergde PR's met code is de branch na de laatste eigen commit nog bijgewerkt
  met main. De runs van de tabel hierboven, opnieuw verdeeld:

  | Soort PR-run | Runs | Minuten aan zware jobs |
  | --- | --- | --- |
  | Een eigen commit vóór de laatste | 92 | 1.158 |
  | Een weggeschreven commit, of een PR die niet gemerged is | 79 | 868 |
  | De laatste eigen commit, de branch liep toen achter op main | 41 | 644 |
  | De laatste eigen commit, de branch was bij, later toch bijgewerkt | 73 | 967 |
  | Bijgewerkt met main, daarna ingehaald door een volgende merge | 26 | 353 |
  | De poort: de laatste run voor de merge | 136 | 2.367 |

- [P] De regel is daarom breder dan de draft: de zware jobs draaien alleen als de PR gemerged kan worden. Dat is
  geen draft, en bij met main. Een PR die achterloopt kan door `strict` toch niet gemerged worden; de volle run
  daarop wordt bij het bijwerken overgedaan. Akkoord van Matthijs op 2026-12-09.
- [A] Opbrengst: 1.900 tot 2.600 minuten per 30 dagen (11 tot 15 procent). Alleen de draft-regel: 1.400 tot
  2.000. Alleen "achter op main", zonder één draft: ongeveer 1.100. De 967 minuten van "bij, later toch
  bijgewerkt" haalt alleen een merge queue weg.
- [P] De eerste spelregel hieronder draait daarmee om: na "klaar" haalt de agent main niet meer zelf binnen.
  Bijwerken start de volle run, en die hoort bij wie merget.
- [P] Het label `volle-run` laat de zware jobs toch draaien, op een draft of een branch die achterloopt. Een
  agent in de cloud heeft geen Docker en kan `omgeving` alleen in CI draaien.

`strict` houden:

- [P] Zonder `strict` is de inhoud van main niet meer gelijk aan de PR-head en vervalt Q3: de volle run op main
  (5.209 minuten) komt dan terug. Dat is duurder dan het bijwerken, en main kan dan rood worden door twee PR's
  die elk groen waren. Met acht sporen naast elkaar is dat geen theoretisch geval (twee migraties met hetzelfde
  nummer, twee regels in `tests/scenarios.ts`).

Merge queue:

- [F] Een merge queue geeft volgens GitHub hetzelfde als `strict`, zonder dat iemand de branch hoeft bij te
  werken: de queue toetst elke PR op main plus de PR's die voor hem staan, en merget bij groen. Elke PR krijgt
  een eigen run (`merge_group`); de instelling voor groepen voegt geen runs samen. Bron:
  `docs.github.com/en/repositories/` ... `/managing-a-merge-queue`.
- Een queue is dus de poort, maar dan door GitHub geregeld: geen handwerk, geen ingehaalde runs, en precies één
  volle run per PR. Niet goedkoper dan S2, wel minder werk en een hogere doorvoer.
- [Q] Of een merge queue bestaat op een privé-repo van een persoonlijk account, staat niet in de documentatie.
  [A] Naar mijn weten alleen voor organisaties. Te toetsen in een halve minuut: biedt het scherm van de ruleset
  `main` de regel "Require merge queue" aan? Zo ja, dan is dat de voorkeursvorm van S2: `pull_request` licht,
  `merge_group` vol.

De trein (S7):

- [P] Onder de ene volle run per PR kom je alleen door PR's samen te toetsen: een coördinator voegt drie of vier
  klare PR's samen in één branch, die draait één keer vol en gaat in één keer naar main. De PR's zelf sluiten
  dan vanzelf als gemerged.
- Nadeel: faalt de trein, dan moet je uitzoeken welke PR het was, en dat kost weer runs. En iemand moet de trein
  rijden.
- [P] Niet nu. Eerst S2 een maand meten. Opnieuw bekijken als het volume verdubbelt en er geen merge queue is.

### Self-hosted runners en grotere runners

- [F] Grotere runners zijn er niet voor een persoonlijk account. Ze kosten per minuut evenredig meer (4 cores
  twee keer, 8 cores 3,7 keer). Ze zijn dus alleen goedkoper als een job meer dan twee keer zo snel wordt. Onze
  zware jobs wachten vooral: op Flux (157 s), op de NetworkPolicy-controles (140 s), op images. Die versnellen
  niet met meer cores. Grotere runners kopen hier tijd, geen geld.
- [F] arm64 is 17% goedkoper. [A] Het vraagt dat elk image van anderen en elk gereedschap een arm64-variant
  heeft, en de images die we bouwen en scannen zijn dan niet die van de doelarchitectuur. Bij het huidige volume
  is de winst hoogstens $17 per maand. Niet doen.
- Self-hosted: de runner zelf is gratis bij GitHub, de machine en het beheer niet.
  - [A] Rekenvoorbeeld: twee tot vier machines van $50 per maand om de pieken (2.269 minuten op één dag) op te
    vangen, en vier uur beheer per maand tegen $100. Dat is $600 tot $700 vast.
  - Omslagpunt: vaste kosten gedeeld door $0,006. Met alleen het beheer en één machine ($450) ligt het op 75.000
    minuten per maand; met de machines voor de pieken op ruim 100.000. [P] Reken met 80.000 minuten, ongeveer
    $480 aan GitHub-runners. Dat is vijf keer het huidige volume, en na de quick wins en S2 tien keer
    zoveel bouwen als nu.
  - [F] Komt de uitgestelde heffing van $0,002 per minuut er alsnog, dan schuift het omslagpunt naar 120.000
    minuten.
  - Security: [F] GitHub waarschuwt dat een self-hosted runner blijvend besmet kan raken door code in een
    workflow, en raadt runners aan die na één job verdwijnen (`docs.github.com/en/actions/reference/security/secure-use`).
    Onze jobs draaien Docker, kind en code uit PR's van Dependabot. Dat vraagt een verse VM per job, geen
    container: een autoscaler, een image om bij te houden, patches, netwerkafscherming en logging. Dat beheer
    staat niet in het rekenvoorbeeld.
  - [P] Niet doen onder de 80.000 minuten per maand. Opnieuw bekijken als de rekening drie maanden achter elkaar
    boven de $400 ligt.
- [F] De grootste hendel is een publieke repo: daar zijn de standaardrunners gratis en hebben ze 4 cores. ADR-0008
  kiest bewust voor privé. [Q] Voor Matthijs en Centric, geen voorstel van dit plan.

## 5. Fundament voor wat we nog gaan bouwen

Uitgangspunt (besluit Matthijs, 2026-12-08): het blijft één repo op een persoonlijk account. Nieuwe services komen
in de monorepo.

### Standaard bouwblokken

- [F] ADR-0008 legt de logica in `scripts/ci/`; de workflow is een dunne schil. De bouwblokken zijn dus scripts,
  niet workflows. Dat blijft zo.
- [P] Een nieuwe service krijgt geen eigen workflow. Hij haakt aan bij de bestaande jobs:
  - een regel in de tabel van `wat-draait.sh` (S1): welke paden welke jobs starten;
  - een target in `infra/images/Dockerfile`, en daarmee in `images.sh` (bouwen, SBOM, scan);
  - als pakket in de pnpm-workspace, en daarmee in `controles`.
- [P] Eén composite action in de repo, `.github/actions/node` (werknaam): pnpm, Node uit `.nvmrc`,
  `pnpm install --frozen-lockfile` en op verzoek Chromium. Die vier stappen staan nu drie keer in `ci.yml`.
- [P] Herbruikbare workflows (`workflow_call`) pas als er een tweede repo komt. Met één repo voegen ze alleen een
  laag toe.
- [P] Voor een latere uitrol: één keer bouwen op main, het image met SBOM en handtekening op digest in een
  registry, en dezelfde digest door elke omgeving. Nooit opnieuw bouwen per omgeving. ADR-0022 en ADR-0023
  beschrijven de handtekening en het toelaten op digest al.

### Checklist voor elke nieuwe of gewijzigde workflow

1. `runs-on`: `ubuntu-24.04`, of `ubuntu-slim` voor een job zonder Docker die korter dan een minuut duurt. Iets
   anders alleen met een ADR.
2. `timeout-minutes` op elke job, ongeveer twee keer de normale duur.
3. `concurrency` met `cancel-in-progress` voor pull requests.
4. `permissions: contents: read` bovenaan; meer alleen per job, met de reden erbij.
5. Elke action op een commit-SHA met de versie als commentaar; `persist-credentials: false` bij checkout.
6. Geen `paths:` op een workflow met een verplichte check. Overslaan gaat via de job `wijzigingen` en een getest
   script, en bij twijfel draait de job.
7. Geen job korter dan een minuut erbij, tenzij een andere job erop wacht: elke job kost minstens een minuut.
   Voeg een stap toe aan een bestaande job.
8. Een nieuwe controle hoort in `pnpm controle`, niet in een nieuwe job.
9. `retention-days` bij elk artifact: 7 voor sporen van een fout, 30 voor de rest, 90 voor de SBOM van main.
10. Een schedule alleen voor wat van de tijd afhangt (nieuwe kwetsbaarheden), en dan zo licht mogelijk.

### Afdwingen

- [P] Een eigen controle `scripts/ci/controleer-workflows.mjs` in `pnpm controle`, in de vorm van de bestaande
  `controleer-*.mjs`: toetst punt 1 tot en met 6 en 9, en wordt in `test-controles.sh` getest op een opstelling
  met precies één fout (LES-0003, LES-0007).
- [P] actionlint voor syntax, expressies en de shell in `run:`. Dat is een nieuwe dependency en vraagt een ADR;
  als image op een digest, zoals Trivy en Semgrep, met Dependabot erop.
- [F] CODEOWNERS dwingt met één mens niets af: de ruleset vraagt geen review en je kunt je eigen PR niet
  goedkeuren. [P] Wel toevoegen als vastlegging van wie eigenaar is; het gaat pas werken met een tweede
  beheerder.
- [F] Wat nu al werkt: een wijziging onder `.github/workflows/` start altijd de volle run, met `cluster`
  (`cluster-nodig.sh`).

### Groeiscenario

Wat de kosten doen bij meer bouwen. Bruto, tegen $0,006 per minuut; het tegoed van Pro ($18) gaat er nog af.

| Scenario | Nu | Na de quick wins (-32%) | Na de quick wins en S2 (ongeveer -50%) [A] |
| --- | --- | --- | --- |
| Afgelopen 30 dagen | 16.400 min, $99 | 11.100 min, $67 | 8.200 min, $49 |
| 2 keer zoveel | 32.900 min, $197 | 22.200 min, $133 | 16.400 min, $99 |
| Het tempo van 4 tot 8 december, een hele maand (2,7 keer) | 44.500 min, $267 | 30.000 min, $180 | 22.200 min, $133 |
| 5 keer zoveel | 82.200 min, $493 | 55.500 min, $333 | 41.100 min, $247 |

- [F] De rij "het tempo van 4 tot 8 december" is geen toekomstbeeld maar de huidige week: 7.411 minuten in vijf
  dagen.
- [F] De tabel rekent lineair. In werkelijkheid groeit het sneller, om twee redenen. Elke run wordt zwaarder
  naarmate er meer specificaties en schermen zijn (een geslaagde PR-run kostte half november gemiddeld 19,5 minuten en begin
  december 26,0). En meer PR's naast elkaar betekent meer bijwerken met main. Zonder S1 is "5 keer zoveel
  bouwen" eerder 7 tot 8 keer de kosten. [A]
- Omslagpunt self-hosted: 80.000 minuten per maand (zie hoofdstuk 4). Zonder maatregelen is dat bij 5 keer
  zoveel bouwen bereikt; met de quick wins en S2 pas bij 10 keer. Grotere runners: geen omslagpunt, ze zijn hier nooit
  goedkoper.
- Opslag: [F] bij 2 keer zoveel bouwen raakt de artifact-opslag de 1 GB van Pro. Met punt 9 van de checklist
  blijft het daaronder.

### Eigenaarschap

| Wat | Wie | Hoe vaak |
| --- | --- | --- |
| Budget en factuur | Matthijs (eigenaar van het account) | maandelijks, 15 minuten |
| De cijfers per workflow en job | een agent, met het meetscript uit hoofdstuk 7 | maandelijks, voor het overleg |
| De checklist en de controle erop | wie een workflow wijzigt; `pnpm controle` bewaakt het | bij elke wijziging |
| De tabel "wat draait wanneer" | wie een app, pakket of job toevoegt | bij elke toevoeging |
| Pins van actions en images | Dependabot, wekelijks; Matthijs merget | wekelijks |

- [F] Er is één repo en één team; kosten per repo of team zijn nu dezelfde als het totaal. Het meetscript
  splitst per workflow, job, trigger en wie de run startte (mens of Dependabot). [P] Zodra agents in sporen
  werken: de branchnaam als spoor meenemen, dan zijn de kosten per spoor zichtbaar.

### Onderhoud en security

- [F] Al op orde: elke action op een commit-SHA, Dependabot wekelijks met een wachttijd van zeven dagen
  (ADR-0009), gereedschap met een vaste checksum (`cluster-tools.sh`), images op tag plus digest.
- [P] De composite action en `wat-draait.sh` staan op één plek en worden getest; een wijziging daar raakt elke
  job, en start daarom de volle run.
- [P] Een cache (S6) alleen met een sleutel op de lockfile of de Dockerfile, en nooit voor een image dat ergens
  uitgerold wordt. [F] Een cache van een PR is niet leesbaar vanaf main of een andere PR
  (`docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching`).

## 6. Wat we bewust niet doen

- Geen controle schrappen. `geheimen` (gitleaks), `kwetsbaarheden` (Trivy op de repo), `sast` (Semgrep), `pnpm
  audit`, de SBOM en scan van eigen images, de scan van de images van anderen, de handtekeningen en het
  dreigingsmodel in `cluster` blijven op elke pull request met code.
- [Q] Welke van deze controles formeel bewijs zijn voor NIS2, staat niet in de repo en niet in het
  bronregister. Dit plan doet daar geen uitspraak over en behandelt ze daarom allemaal als verplicht.
- Geen `strict` loslaten (hoofdstuk 4, S2).
- Geen zware jobs achter `controles` zetten: het bespaart hoogstens 327 minuten en kost bij elke run drie minuten
  wachten.
- Geen self-hosted runners, geen arm64, geen sharding om kosten te besparen.
- Geen herbruikbare workflows zolang er één repo is.

Wat wel slimmer draait, met het risico erbij:

1. Met Q3 draaien de scans op main niet opnieuw als dezelfde inhoud minuten eerder op de PR gescand is. Risico:
   een kwetsbaarheid die in die minuten bekend wordt, of een scan die van de dag afhangt, komt pas bij de
   volgende geplande run boven: nu hoogstens zeven dagen later voor de eigen code en images, één dag voor de
   images van anderen. [P] Maak de geplande scan van eigen dependencies en images dagelijks (`kwetsbaarheden` en
   `images`, ongeveer 3 minuten per dag, 90 per maand). [F] Drie van de vijf wekelijkse runs faalden op `images`
   en `cluster`; de geplande run vindt dus echt iets. Dagelijks is strenger dan nu, voor $0,54 per maand.
2. Met Q4 slaat een PR met alleen documentatie de zware tests over, maar geen enkele scan.
3. Met Q3 draait `cluster` op main alleen nog als de PR hem oversloeg. Dat is het bestaande vangnet uit
   ADR-0021, ongewijzigd. [Q] Na een maand: hoe vaak ving dat vangnet iets wat de PR miste? Bij nul is een
   nachtelijke run op main genoeg (999 minuten wordt ongeveer 360).
4. Met S3 komen versie-updates van Dependabot maandelijks. Security-updates blijven direct komen.

## 7. Monitoren

- [F] Een persoonlijk account kan een budget voor Actions instellen (Settings, Billing, Budgets and alerts), met
  meldingen bij 75, 90 en 100% en de keuze "Stop usage when budget limit is reached". Zonder die keuze krijg je
  alleen mail. Er zijn ook meldingen bij 90 en 100% van het tegoed. Bron:
  `docs.github.com/en/billing/concepts/budgets-and-alerts`.
- [P] Een budget van $100 per maand zonder stop: de meldingen komen dan bij $75, $90 en $100. Staat er een stop
  op, dan stopt bij het bereiken van het budget ook elke scan en kan er niets meer gemerged worden. [Q] Wil
  Matthijs daarnaast een harde grens tegen een ontspoorde maand, bijvoorbeeld $250?
- [F] Het meetscript `scripts/ci/actions-verbruik.mjs` (sinds 2026-12-09) doet wat deze analyse met de hand
  deed: de runs en jobs van een periode ophalen en per workflow, job en gebeurtenis de minuten, de kosten, de
  afgebroken en mislukte runs geven, met de maten uit de tabel hieronder. Geen nieuwe dependency. Maandelijks
  draaien, de uitkomst in `docs/reviews/` met de datum in de naam (`docs/voortgang/` is sinds 2026-10-28
  gesloten). De nulmeting: `docs/reviews/2026-12-09-actions-verbruik-nulmeting.md`, over 9 november tot en met 8
  december. Ze telt heel 8 december mee en komt daardoor iets hoger uit dan de cijfers in dit plan (17.056
  tegen 16.437 minuten).
- Meten of het werkte, een maand na de quick wins. Per gemergde PR, zodat meer of minder bouwen het beeld niet
  vertekent:

| Maat | Nu (9 november tot 8 december) | Doel na de quick wins |
| --- | --- | --- |
| Minuten per gemergde PR | 89,8 | 61 of lager |
| Aandeel van de runs op main | 31,7% | onder de 12% |
| Minuten per run van een PR met alleen documentatie | 17 | 9 of lager |
| Duur van `omgeving`, gemiddeld | 676 s (7 en 8 december) | niet verder gestegen; onder de 600 s na S1 |
| Runs van `omgeving` op een PR, per gemergde PR | 2,7 | 1,5 of lager na S2 (bijgesteld 2026-12-09; was 1,3) |
| PR-runs per gemergde PR | 2,8 | volgen, geen doel |
| Afgebroken runs, aandeel in de minuten | 9,5% | volgen, geen doel |
| Kosten per maand | $99 bruto bij dit volume | binnen het budget |

- [P] Faalt een doel, dan eerst kijken welke job of trigger afwijkt; het meetscript geeft dat per regel.

## Besluiten voor Matthijs

- B1. Q1 tot en met Q5 uitvoeren? Q3 vraagt een aanvulling op ADR-0021; Q5 een wijziging van de ruleset (`scan`
  verplicht).
- B2. Dagelijkse scan van eigen dependencies en images op main erbij (hoofdstuk 6, punt 1)?
- B3. S1 (change detection per job) uitwerken in een eigen plan?
- B4. S2 (de poort): draft licht, "klaar voor review" vol, met de twee spelregels voor agents? En eerst nakijken
  of de ruleset "Require merge queue" aanbiedt. S3 voor Dependabot (aanvulling op ADR-0009)?
- B5. S4 tot en met S7: nu, later of niet? Mijn voorstel: S4 mee met Q5, S5 alleen als de ruleset toch open gaat,
  S6 niet voordat S1 gemeten is, S7 (de trein) niet voordat S2 een maand gemeten is.
- B6. De checklist afdwingen met een eigen controle, en actionlint erbij met een ADR?
- B7. Budget instellen: welk bedrag, met of zonder stop? En het bedrag van de factuur van november, om de
  rekenwijze te ijken.
- B8. `timeout-minutes` van `omgeving` nu al verhogen, of eerst S1? De job zit op driekwart van zijn grens.

## Uitvoering

Akkoord van Matthijs, 2026-12-08: drie pull requests, in deze volgorde.

1. Q1, Q2, Q4, Q5 en de time-out van `omgeving` (B8). In dezelfde pull request als dit plan.
   - Q1: alleen `wijzigingen` draait op `ubuntu-slim`. `issue` blijft op ubuntu-24.04: die job draait alleen
     dagelijks en met de hand, gebruikt `gh`, en is op een pull request niet te toetsen. De winst was $0,10 per
     maand.
   - Q4: de regel is `docs/` en een `.md` in de root. Een `.md` in een andere map telt als code. Op de gemeten
     30 dagen: 31 pull requests, 650 minuten aan `omgeving` en `images`.
   - Q5: de job heet `images-van-anderen`. Na de merge zet Matthijs die naam in de ruleset `main` als verplichte
     check.
   - B8: de time-out van `omgeving` is 20 minuten.
   - Vastgelegd in ADR-0021, ADR-0022 en ADR-0009, elk met een aanvulling van 2026-12-08.
   - Gemerged op 2026-12-08 (#411). [F] Wat daarna bleek: Q2 werkt nog niet. De pull requests #412, #413 en
     #414 van Dependabot kregen ondanks `labels: []` toch `dependencies` en het label van het ecosystem, en elk
     label twee keer: vijf runs van `ci` per pull request in plaats van drie. De extra kosten zijn klein (de
     twaalf afgebroken runs kostten samen 10 minuten), maar de maatregel levert niets op. De update-jobs
     startten zeven seconden na de merge; [Q] of het een overgangseffect is, blijkt bij de wekelijkse run van
     vrijdag 2026-12-11. Blijven de labels komen, dan `labels: []` terugdraaien en het aan de workflowkant
     oplossen (het label `cluster` live lezen, zodat `ci.yml` niet op elk label hoeft te starten); dat raakt
     ADR-0021 en vraagt dus eerst een plan.
   - [F] 2026-12-15: de labels bleven komen. De vier pull requests van Dependabot van 2026-12-11 (#453 tot en
     met #456) kregen elk label weer twee keer; vóór `labels: []` was dat één keer. `labels: []` is
     teruggedraaid, met akkoord van Matthijs (ADR-0009, aanvulling 2026-12-15). Geen oplossing aan de
     workflowkant: sinds PR 2 wacht elke job op `wijzigingen`, dus een afgebroken run kost hoogstens één minuut
     op `ubuntu-slim` ($0,002) en niet meer een minuut per job. De 178 minuten van Q2 zijn daarmee toch weg,
     langs een andere weg.
   - [F] 2026-12-19: na de merge van #471 komt elk label weer één keer. De merge liet Dependabot meteen
     draaien; de nieuwe pull request #479 kreeg twee events `labeled` en drie runs van `ci`, waarvan twee
     afgebroken zonder runner. Op #476 van een dag eerder, nog met `labels: []` op main, waren het vier events
     en vijf runs. Gemeten op één pull request (ADR-0009, aanvulling 2026-12-15).
2. Q3 (main slaat over wat op dezelfde inhoud al groen was), met het meetscript. Akkoord van Matthijs op
   2026-12-09 op de regel, de grens van 24 uur en de dagelijkse scan.
   - De regel staat in `scripts/ci/al-groen.mjs`, de aanvulling in ADR-0021 (2026-12-09). Elke job van `ci.yml`
     wacht nu op `wijzigingen`, die per job `ja` of `nee` zegt.
   - De grens van 24 uur is nieuw ten opzichte van Q3 hierboven. Gemeten op de 182 merges: de groene run van de
     pull request was bij de merge in de helft van de gevallen hoogstens vier minuten oud, en nooit ouder dan 9
     uur. De grens kost dus niets.
   - De dagelijkse scan uit hoofdstuk 6, punt 1 zit erbij: `kwetsbaarheden` en `images`, dinsdag tot en met
     zondag om 05:37 UTC. [Q] Wie ziet een dagelijkse scan die faalt? GitHub mailt alleen wie de cron het
     laatst wijzigde.
   - Het meetscript: `scripts/ci/actions-verbruik.mjs`, met de nulmeting in `docs/reviews/`.
   - Pas na de merge te zien: de eerste run op main die overslaat. Te toetsen aan de samenvatting van
     `wijzigingen` bij die run.
   - Gemerged op 2026-12-09 (#418). [F] De eerste run op main daarna (merge `73142b5`) sloeg alle jobs over;
     alleen `wijzigingen` draaide, 15 seconden op `ubuntu-slim`, tegen 41 en 47 minuten voor de twee runs op main
     daarvoor. `ubuntu-slim` heeft node (v24.22.3) en gh (2.106.0).
3. S2 (de poort). Kan niet zonder Q3. Akkoord van Matthijs op 2026-12-09 op de regel "zwaar alleen als de pull
   request gemerged kan worden: geen draft en bij met main", met het label `volle-run` als uitweg.
   - De regel staat in `scripts/ci/poort.mjs`, de aanvulling in ADR-0021 (2026-12-09, de poort). `ci.yml` start
     ook op `ready_for_review`.
   - Zwaar: `omgeving`, `cluster`, `images` en `images-van-anderen`. `controles` en de scans van de broncode
     draaien op elke push.
   - De schatting is bijgesteld van 3.000 naar 1.900 tot 2.600 minuten; zie S2, "Bijgesteld".
   - De werkwijze voor agents staat in `CLAUDE.md`: openen als draft, "klaar voor review" als het werk af is,
     daarna main niet zelf binnenhalen.
   - [Q] Nog niet nagekeken: biedt de ruleset "Require merge queue" aan? Zo ja, dan is dat de betere vorm.
   - Meten: na een maand het meetscript; de maat is "runs van `omgeving` op een PR, per gemergde PR".

## Bijlage: zo is gemeten

- [F] Alle runs met `created >= 2026-11-08` via `GET /repos/.../actions/runs` (1.226 stuks; de eerste is van 9
  november), per run de jobs via `.../runs/{id}/jobs?filter=all`. Per job: eindtijd min begintijd, naar boven
  afgerond op een minuut; een overgeslagen job telt nul.
- [F] Per pull request de gewijzigde bestanden en de commits, om runs toe te wijzen aan "alleen documentatie" en
  "branch bijgewerkt met main". De merges op main zijn met git vergeleken met hun tweede ouder.
- [F] De duur per stap komt uit dezelfde jobs; de verdeling binnen `omgeving` en `cluster` uit de log van één
  geslaagde run.
- [F] Niet gelezen: de factuur, het budget, het gebruik van de cache en de bewaartermijn in de instellingen. Die
  API's zijn voor de sessie afgesloten.
- [F] De prijzen en regels komen van de pagina's die bij elk punt genoemd staan, opgehaald op 2026-12-08.
