# Audit testaanpak, testautomatisering en CI/CD

Uitvoeringsplatform sociaal domein (PoC). Eerste ronde 2026-10-27; aangevuld op 2026-10-28 met de vergelijking
tegen het basisdocument, het PoC-plan en de repositorybesluiten (§I) en de bevindingen T-16 t/m T-25.
Het herstel- en bewijsplan staat in [2026-10-28-herstel-en-bewijsplan.md](2026-10-28-herstel-en-bewijsplan.md).

- **Commit:** `54a21c8` op `main` (merge van PR #139). Werkboom schoon: `git status` toont geen lokale wijzigingen.
- **Werkwijze:** alleen gelezen. Geen tests, installaties of builds uitgevoerd. Twee leesacties op GitHub:
  de branchlijst en de CI-runs van `main`.
- **Labels:** [F] feit met bestandsverwijzing, [A] aanname of aannemelijk risico, [?] onbekend.
  "Niet gevonden" betekent steeds: niet gevonden binnen de onderzochte scope (zie §H).
- **ID's:** T-01 t/m T-15 komen uit de eerste ronde en houden hun nummer. Een aanvulling op een bestaande
  bevinding staat erbij als "Aanvulling 2026-10-28".

---

## A. Hoe betrouwbaar is het nu?

Voor een PoC van zes weken is de testaanpak ongewoon volwassen. De controles zijn ook goed gedocumenteerd.
De sterkste punten:

- **Tenantscheiding** rust op de architectuur (een database per gemeente, rollen zonder `CONNECT` op elkaars
  database). Een test toetst ook dat de weigering de juiste reden heeft, niet alleen dát er geweigerd wordt
  (`scripts/ci/test-omgeving.sh:89-126`). Veel integratietests toetsen daarnaast een andere gemeente per route.
- **De controles worden zelf getest.** `scripts/ci/test-controles.sh` laat elke controle falen op een opstelling
  met precies één fout (LES-0003). Zo'n test op de tests zelf zie je zelden.
- **Echte afhankelijkheden in integratietests:** echte PostgreSQL, Keycloak, SeaweedFS en Mailpit, en geen
  databasevervanger in het geheugen. Gelijktijdigheid wordt op echte locks getoetst voor verdelen, koppelen en
  de kennisgever.
- **Twee drivers voor dezelfde specificaties** (API en browser). De browserruns draaien onder de echte CSP, en
  de hele keten draait ook in een kind-cluster achter nginx en TLS.
- **Tijd is beheersbaar:** de systeemklok wordt op één plek gelezen (`apps/api/src/klok.ts`), en
  specificaties en tests gebruiken een vaste peildatum.
- **Golden cases worden gekoppeld en bewaakt** (`voorbeeldcasussen-dekking.test.ts`).

**Waar het vertrouwen ophoudt:**

1. Sinds het melden (R-007 t/m R-021) rust het gedrag bijna alleen op tests die de agent zelf schreef. Een mens
   heeft daar nog geen specificatie voor goedgekeurd. Het team weet dit al (ADR-0006, aanvulling 2026-10-27;
   `review-week-5.md` punt A). Het is nog steeds het grootste gat.
2. Het kernproces "inwoner meldt → systeem verdeelt → consulent ziet de melding" wordt nergens als keten
   getoetst. Elke integratietest wijst de melding met de hand toe.
3. Van 58 van de 67 golden cases legt het bestand niet vast wie de verwachte uitkomst heeft opgesteld of
   goedgekeurd. Uit de repository alleen blijkt dus niet of de verwachting onafhankelijk is beoordeeld.

**Oordeel:** hoog vertrouwen in de tenantscheiding, de autorisatie op de werkvoorraad, de termijnberekening en
de infrastructuurketen. Matig vertrouwen in de nieuwere processen (melden, verdelen, verslag, correctie,
documenten, kennisgeving): goed getest, maar tegen verwachtingen van de agent zelf en niet als samenhangende keten.

---

## B. Architectuur, testlagen en commando's

### B1. Onderdelen [F]

| Onderdeel | Wat | Bron |
| --- | --- | --- |
| `apps/api` | NestJS, Kysely; domein-, applicatie- en adapterlaag; 17 migraties | `apps/api/src/**`, `database/migraties/` |
| `apps/api` kennisgever | Achtergrondproces: per gemeente berichten mailen via SMTP | `apps/api/src/kennisgever/main.ts` |
| `apps/bff` | Inloggen en sessie, proxy naar de API; draait als werkplek of als portaal (`BFF_APP`) | `apps/bff/src/**` |
| `apps/werkplek`, `apps/portaal` | React met NL Design System, Zod op elk antwoord | `apps/*/src/bff.ts` |
| Data | PostgreSQL met een database per gemeente; SeaweedFS met een bucket per gemeente (Object Lock) | `infra/compose/`, ADR-0003, ADR-0030 |
| Identiteit | Keycloak, een realm per gemeente; gesimuleerde DigiD en BRP | ADR-0014, ADR-0025 |
| Externe koppelingen | Alleen gesimuleerd: BRP (`personen/adapters/gesimuleerde-brp.ts`), DigiD (claim `bsn`), mail (Mailpit) | — |
| Uitrol | Alleen lokaal: compose, of kind met Flux, cosign en de policy-controller | `infra/k8s/`, ADR-0021 t/m ADR-0023 |

### B2. Testlagen: wat er echt meedoet

| Laag | Waar | Wat echt meedoet | Wat vervangen is | Gestart door | In CI |
| --- | --- | --- | --- | --- | --- |
| Domein-unit | `apps/api/src/**/domain/*.test.ts` | Pure functies | Niets | `pnpm test` | job `controles` |
| Applicatie-unit (use cases) | `apps/api/src/wmo-melding/application/*.test.ts` | Use case met poorten | Opslag als fakes in het geheugen (`geheugen-*.testhulp.ts`) | `pnpm test` | `controles` |
| HTTP-unit | `portaal.controller.test.ts`, `guards.test.ts`, `route-dekking.test.ts` | Nest-app, guards | Sleutels en tokens (`sleutels.testhulp.ts`), opslag | `pnpm test` | `controles` |
| Golden-case-dekking | `voorbeeldcasussen-dekking.test.ts` | Leest GC-bestanden en testtekst | — | `pnpm test` | `controles` |
| BFF-unit | `apps/bff/src/**/*.test.ts` | Controllers | Keycloak en API nagebootst | `pnpm test` | `controles` |
| Component (frontend) | `apps/werkplek/src/App.test.tsx`, `apps/portaal/src/App.test.tsx` | React in jsdom | De BFF via `fetch` (met de hand geschreven antwoorden) | `pnpm test` | `controles` |
| API-integratie | `apps/api/src/**/*.integratie.test.ts` (16 bestanden) | Volledige Nest-app, PostgreSQL, Keycloak, SeaweedFS, Mailpit | BRP en DigiD (gesimuleerd) | `test:integratie` | job `omgeving` |
| BFF-integratie | `apps/bff/src/inloggen.integratie.test.ts` | BFF, Keycloak, gebouwde API | — | `test:integratie` | `omgeving` |
| Acceptatie via de API | `tests/specificaties/*.feature` → stappen → DSL → `drivers/api` | Gebouwde API, PostgreSQL, Keycloak | Testgegevens direct in de database (`drivers/database`) | `acceptatie` | `omgeving` |
| Acceptatie via de browser | Dezelfde, `DRIVER=browser` | Chromium, werkplek in `vite preview` met de CSP, BFF, API | Idem; 12 van 23 scenario's overgeslagen (`ALLEEN_VIA_DE_API`) | idem | `omgeving` en `cluster` (achter nginx) |
| Toegankelijkheid | `tests/toegankelijkheid/*.ts` | axe op elk scherm; portaal op telefoon en laptop | Verslag en document als testgegeven in de database | `toegankelijkheid*` | `omgeving` en `cluster` |
| Omgeving en scheiding | `scripts/ci/test-omgeving.sh` | Docker Compose, rollen en rechten | — | `pnpm controle:omgeving` | `omgeving` |
| Cluster | `scripts/ci/cluster.sh` → `op.sh` (rooktest), `controleer-afscherming.sh`, `specificaties.sh`, `controleer-inloglimiet.sh`, `oefen-herstel.sh` | kind, Flux, ondertekende images, NetworkPolicies, TLS | Fulcio en TSA lokaal | — | `cluster` |
| Statisch en supply chain | `alles.sh` (lint, typecheck, realms, k8s, curl), `sast.sh`, `kwetsbaarheden.sh`, `images.sh`, gitleaks | — | — | diverse | `controles`, `sast`, `kwetsbaarheden`, `images`, `geheimen` |
| Contract | Niet gevonden | — | — | — | — |
| Performance en belasting | Niet gevonden | — | — | — | — |
| Coverage en mutatie | Niet gevonden (geen coverage-config in `vitest*.config.ts`) | — | — | — | — |

### B3. Triggers en falen [F]

- `.github/workflows/ci.yml:6-16` start alle 7 jobs op `pull_request`, op `push` naar `main`, elke maandag
  (`schedule`) en met de hand. Er zijn geen `paths`-filters en geen `continue-on-error`. De enige `if:` staat op
  het uploaden van artefacten (regels 100, 137, 167).
- `alles.sh` draait met `set -euo pipefail`: de eerste fout stopt de rest.
- `test-omgeving.sh:12` draait bewust zonder `-e`. Het houdt `fout` bij en eindigt met `exit $fout` (regel 361),
  dus elke `nok` laat de job falen.
- Geen `.skip`, `.only`, `.todo`, `skipIf` of retries gevonden in `apps/`, `tests/` of `scripts/`. Cucumber
  draait `strict: true` (`tests/cucumber.mjs`).
- Dat het wekelijkse schema werkt, blijkt uit run 40319866571 (2026-10-26): `images` en `cluster` faalden op
  `main` zonder codewijziging. Kort daarna volgde PR #135 met een fix voor een CVE in curl. [F: GitHub-runs;
  het verband met #135 is een A]
- **Extern:** `main` is beschermd (GitHub geeft `protected: true`). Welke checks verplicht zijn, en of `omgeving`
  en `cluster` daarbij horen, kon ik niet uitlezen. [?]

---

## C. Risicomatrix

| Proces of risico | Bestaande controle | Ontbrekend bewijs | Impact |
| --- | --- | --- | --- |
| Gegevens van gemeente A zichtbaar bij B | Database per gemeente; rollen zonder `CONNECT` met de juiste weigerreden (`test-omgeving.sh:89-126`); cross-tenant in specificaties en in veel integratietests | Geen systematische matrix route × "andere gemeente" (zie T-09). Door de architectuur is de restkans klein | Hoog bij falen, kans laag |
| Onbevoegde inzage in een melding (consulent, teamleider) | 23 goedgekeurde scenario's incl. audit; `route-dekking.test.ts`; integratietests per route | De browserdriver kan een technische fout als weigering lezen (T-04); dat wordt deels opgevangen door de auditstappen | Hoog, goed afgedekt |
| Verkeerde onderzoekstermijn of signaal | GC-001 t/m GC-015 in unittests; specificaties met een vaste peildatum; browserrun toont het signaal | Herkomst van de verwachting niet in het GC-bestand (T-03) | Hoog (wettelijke termijn) |
| Melding van een inwoner komt niet bij een consulent | `melden.test.ts:252` (fake: `naOntvangst` wordt aangeroepen); `verdelen.integratie.test.ts` (verdelen los aangeroepen) | Geen keten portaal → verdelen → werkvoorraad; een fout in verdelen wordt alleen gelogd (T-02) | Hoog: de termijn loopt, niemand ziet de melding |
| Melden in het portaal (bevestiging, termijnen, namens) | `portaal.integratie.test.ts`; GC-023, GC-024, GC-027 t/m GC-032; axe-doorloop; rooktest in het cluster | Geen goedgekeurde specificatie (T-01); geen test op dubbel versturen (T-08) | Hoog |
| Verslag verstrekken, reageren, correctie | `verstrekken`, `verslag` en `correctie.integratie.test.ts`; GC-054 t/m GC-066 | Geen goedgekeurde specificatie (T-01); werkplek heeft geen scherm, dus geen browserbewijs | Hoog (Awb 2:8, privacy van melder namens) |
| Herverdelen en overdragen | GC-044 t/m GC-049; `herverdelen.integratie.test.ts` | Specificatie nog concept (T-01); tests binnen het bestand hangen van elkaar af (T-05); gelijktijdig herverdelen alleen met een fake (T-08) | Middel |
| Documenten (opslag, vrijgave, scheiding) | `documenten` en `objectopslag.integratie.test.ts`; `controleer-afscherming.sh`; `oefen-herstel.sh` | In de axe-run heeft het document geen object; ophalen via de browser niet getoetst | Middel |
| Kennisgeving per e-mail | `kennisgeving.integratie.test.ts` (Mailpit, de mailserver weg, twee kennisgevers tegelijk); startcontrole in de omgeving; rooktest in het cluster | De startcontrole kan stil wegvallen (T-07) | Middel |
| Contract tussen API, BFF en frontend | Zod in de frontends; browser- en axe-doorloop vangen afwijkingen op de gelopen paden | Geen contracttest; fakes in componenttests met de hand geschreven (T-06) | Middel |
| Dubbele verwerking en gelijktijdigheid | Locks voor verdelen, koppelen en kennisgever (integratie); primaire sleutel op `verslagversie` | Oppakken en herverdelen alleen met een fake; dubbel melden in het portaal niet getoetst (T-08) | Middel |
| Migratie met bestaande gegevens | Idempotentie op een lege database (`gemeente-scheiding.integratie.test.ts:30`) | Geen test van versie N-1 met gegevens naar versie N (T-10) | Middel nu, hoog vóór echte gegevens |
| Herstel na back-up | `oefen-herstel.sh` in CI (audit groeit alleen, andere gemeenten ongemoeid, document terug) | Het volume van de objectopslag zit niet in de back-up (bekend, review week 5 punt G) | Middel |
| Toegankelijkheid | axe WCAG A en AA op alle schermen, ook in het cluster | Handmatige toets (bekend, punt C) | Middel |
| Prestaties bij volume | Niets gevonden | Werkvoorraad zonder paginering en een auditregel per melding per raadpleging (T-12) | Laag in de PoC [A] |
| Supply chain en kwetsbaarheden | `pnpm audit`, Trivy (repo en images), Semgrep, gitleaks, cosign en de policy-controller | Wat in de cluster-job draait, is een andere build dan wat de job `images` scande (T-14) | Laag (alleen lokaal) |

---

## D. Bevindingen

Prioriteit: **P1** pak dit nu aan, **P2** in de komende weken, **P3** als het uitkomt.
Omvang: **K** ongeveer een halve dag, **M** 1 tot 3 dagen, **G** meer dan 3 dagen. Omvang en uren zijn [A].

### T-01 · De nieuwe kernhandelingen hebben geen goedgekeurde specificaties · P1 · G

- **Observatie [F]:** `tests/specificaties/` bevat alleen `werkvoorraad.feature` en `teamwerkvoorraad.feature`
  (23 scenario's, `tests/scenarios.ts:5-29`). Voor melden, verdelen, verslag, correctie, documenten en
  kennisgeving staan alleen concepten in `docs/ontwerp/concept-specificaties/` (22 scenario's). Cucumber leest
  die map niet (`README.md` daar, regel 5-6). ADR-0006 (aanvulling 2026-10-27) en `review-week-5.md` (punt A)
  noemen dit gat zelf.
- **Foutscenario:** de agent leest een regel verkeerd (bijvoorbeeld welke versie van het verslag een melder
  namens mag zien) en schrijft code én test vanuit dezelfde verkeerde aanname. Alles is groen.
- **Bestaande bescherming:** golden cases (alleen-lezen voor de agent) voor de meeste regels; menselijke review
  van de PR's.
- **Verbetering:** de drie concepten nalopen en overnemen in de volgorde van ADR-0006. Neem in
  `melden-in-het-portaal.feature` ook de keten van T-02 op ("… en de melding staat in de werkvoorraad van de
  consulent die de verdeelregel aanwijst"). Beslis over de [Q] testklok (de README noemt optie B; die volstaat).
- **Waarom P1:** zonder deze specificaties valt de nieuwe functionaliteit niet onder de waarborg dat de agent de
  lat niet kan verlagen. Die waarborg is de kern van de teststrategie (ADR-0006, ADR-0016).
- **Omvang:** G. Review door een mens plus DSL, drivers en stappen. Een browserdriver voor het portaal is nieuw
  werk; er is geen nieuwe dependency nodig.

### T-02 · De keten "melding van de inwoner → verdelen → consulent" wordt nergens getoetst · P1 · K-M

- **Observatie [F]:**
  - `melden.test.ts:252-259` toetst alleen dat de fake-callback `naOntvangst` wordt aangeroepen.
  - `verdelen.integratie.test.ts:98-164` roept `MeldingVerdelen.verdeel` rechtstreeks aan.
  - De integratietests die via het portaal melden, wijzen daarna met de hand toe
    (`verstrekken.integratie.test.ts:81,94`: "de verdeelregels doen in het standaardteam niets";
    `documenten.integratie.test.ts:84`; `correctie.integratie.test.ts:65`).
  - In `wmo-melding.module.ts:47-56` vangt de koppeling een fout in verdelen af en logt hem alleen.
  - De rooktest in het cluster (`scripts/cluster/op.sh:366-371`) bekijkt de werkvoorraad vóór het melden en
  toetst alleen het type van het antwoord.
- **Foutscenario:** de provider-wiring of de query van `VerdeelOpslag` raakt na een refactor kapot, of het team
  van een portaalmelding heeft geen verdeelregel. De melding blijft dan voor iedereen onzichtbaar terwijl de
  wettelijke termijn loopt. Alle tests blijven groen; er staat alleen een logregel.
- **Bestaande bescherming:** unittests per stap. De teamleider ziet niet-toegewezen meldingen in de
  teamwerkvoorraad, maar alleen als de melding bij zijn team ligt.
- **Verbetering:** één integratietest in de job `omgeving`:
  1. Zet een team klaar met een verdeelregel (wijk of caseload).
  2. Laat Sam via `POST /portaal/meldingen` melden.
  3. Toets `toegewezen_aan`, de auditregel `toewijzen` van de systeemactor en `GET /werkvoorraad` van de
     aangewezen consulent.
  4. Toets ook het pad zonder geschikte consulent: dan moet een signaal ontstaan (GC-042).
  Later als scenario (T-01).
- **Waarom P1:** de kans is klein maar reëel bij refactors; de impact raakt de kern ("geen melding blijft
  liggen"). Het herstel is goedkoop.
- **Omvang:** K tot M. De testopzet bestaat al in `verdelen.integratie.test.ts`.
- **Aanvulling 2026-10-28: voor beide gemeenten.**
  - ADR-0027 legt vast dat Vlietdorp op wijk verdeelt en Heuvelstad op caseload (C-R01, C-R02) [F].
  - De unittests toetsen beide, met een fake (`application/toewijzen.test.ts:50,101-109` voor Heuvelstad).
  - De integratietest draait alleen tegen de database van Vlietdorp (`verdelen.integratie.test.ts:20-31,91`).
  - Een portaalmelding komt bij het team dat de module meegeeft, het standaardteam
    (`application/melding-indienen.ts:76-77,97`).
  - Het standaardteam heeft in de testomgeving bewust geen verdeelregel (`verstrekken.integratie.test.ts:81`).
  - De demogegevens van `scripts/lokaal.sh:106-150` zetten teams en meldingen neer, maar geen verdeelregels.
  - In de demo en in het cluster komt een portaalmelding dus nooit vanzelf bij een consulent [A, niet
    uitgevoerd].
  - De ketentest moet daarom per gemeente draaien met haar eigen soort regel.
  - Een verdeelregel op het standaardteam verandert de toestand voor de andere integratietests (LES-0011).
    Daarvoor is eerst een keuze nodig: een eigen team voor de portaalmeldingen in de test, of een regel die
    alleen de wijk van een eigen testinwoner raakt. Zie stap 2.1 van het plan.

### T-03 · De herkomst van de verwachte uitkomst staat niet in de meeste golden cases · P1 · K

- **Observatie [F]:**
  - In 58 van de 67 bestanden in `docs/context/wmo-melding/golden-cases/` is "Opgesteld door / datum" leeg,
    waaronder alle termijncases GC-001 t/m GC-018 (bijvoorbeeld `GC-001-melding-maandag.md:13`) en GC-044
    (`:40`). Alleen GC-027 t/m GC-032 (behalve GC-030), GC-036, GC-037, GC-050 en GC-051 noemen "Matthijs /
    2026-10-21".
  - De README zegt "Alleen een mens schrijft en wijzigt deze bestanden". Dat dwingt de hook af voor de agent,
    maar het bestand legt geen goedkeuring vast.
  - In git zijn alle commits van "Matthijs", ook de PR's die uit sessies van de agent komen (branch
    `claude/trusting-gates-3ckll9`). Git onderscheidt de auteur dus niet.
- **Foutscenario:** een verwachting die in een sessie is voorgesteld en zonder echte beoordeling is
  overgenomen, wordt gezaghebbend. Zie het testorakelprobleem: de test bewaakt dan jarenlang een verkeerde regel.
- **Bestaande bescherming:** de hook (de agent kan niet schrijven in `golden-cases/`); bronverwijzingen [F], [P]
  en [A] per case.
- **Verbetering:**
  - Een mens vult het veld in, met de goedkeuring of de reden waarom het een voorstel blijft.
  - De agent voegt aan `voorbeeldcasussen-dekking.test.ts` een controle toe dat het veld niet leeg is. Dat is
    toegestaan: het testbestand ligt buiten `golden-cases/`.
- **Waarom P1:** golden cases zijn het enige onafhankelijke bewijs voor de nieuwere processen zolang T-01 open
  is. Zonder vastgelegde herkomst is van 58 cases niet vast te stellen of ze type B zijn (afgesproken) of type A
  (vastgelegd door wie ook bouwde).
- **Omvang:** K voor de controle; het invullen is mensenwerk.

### T-04 · De drivers kunnen een technische fout als terechte weigering lezen · P2 · K

- **Observatie [F]:**
  - `tests/drivers/browser/werk-via-de-browser.ts:175-178`: elke zichtbare `alert` geldt als `'geweigerd'`.
  - `tests/drivers/api/werk-via-de-api.ts:61`: zowel 404 als 409 bij oppakken geldt als `'geweigerd'`.
- **Foutscenario:** de API geeft 500 of de BFF is onbereikbaar. De werkplek toont een foutmelding en "Dan wordt
  dat geweigerd" slaagt, ook bij een kapotte backend.
- **Bestaande bescherming [F]:** elk weigeringsscenario toetst ook de auditregel `raadplegen geweigerd` of
  `oppakken geweigerd` (`werkvoorraad.stappen.ts:115-124`). Daardoor slaagt zo'n scenario nu niet op een
  kapotte backend. De bescherming hangt wel af van hoe het scenario is geschreven.
- **Verbetering:** onderscheid in de driver de weigering ("Deze melding is niet gevonden" of een vergelijkbare
  tekst) van een algemene fout, en gooi bij iets onverwachts een fout, zoals de API-driver al doet voor andere
  statussen (regel 54). Bij oppakken: 409 en 404 los rapporteren.
- **Prioriteit en omvang:** P2, K. Laag risico nu, maar het voorkomt stil verlies van onderscheidend vermogen in
  nieuwe scenario's.

### T-05 · Tests binnen een integratiebestand hangen van elkaar af · P2 · K

- **Observatie [F]:**
  - `herverdelen.integratie.test.ts:194-198` verwacht de auditregels `['herverdelen geweigerd', 'herverdelen']`.
    De eerste regel komt van een eerdere test (`'zonder reden: 422'`).
  - `:229` verwacht dat overdragen alleen `R-1` en `R-2` meeneemt. Dat klopt alleen omdat een eerdere test
    `R-4` al naar Daan herverdeelde.
- **Foutscenario:** wie één test draait (`-t`), de volgorde verandert of een test overslaat, krijgt rode tests
  die niets met het gedrag te maken hebben. Een echte fout in de eerste test geeft een kettingreactie die de
  diagnose vertroebelt.
- **Bestaande bescherming:** Vitest draait tests binnen een bestand op volgorde; `fileParallelism: false`.
- **Verbetering:** geef elke test eigen meldingen met hun eigen achtervoegsel, of filter de audit per test.
  Toetsen op "precies deze regel kwam erbij" past ook bij LES-0011.
- **Prioriteit en omvang:** P2, K. Kijk in dezelfde ronde of andere integratiebestanden dit patroon hebben
  (niet onderzocht).

### T-06 · Het contract tussen API en frontends wordt niet apart getoetst · P2 · M

- **Observatie [F]:**
  - De frontends valideren elk antwoord met eigen Zod-schema's (`apps/portaal/src/bff.ts:9-60`,
    `apps/werkplek/src/bff.ts`).
  - De componenttests gebruiken met de hand geschreven antwoorden (`apps/werkplek/src/App.test.tsx:5-56`).
  - De API definieert haar antwoorden los daarvan. Een gedeeld schemapakket is niet gevonden.
- **Foutscenario:** de API hernoemt een veld (bijvoorbeeld `aanvragenMogelijk.reden`). De unit-, component- en
  API-integratietests blijven groen, want de API-test toetst de nieuwe naam en de componenttest de oude. Pas de
  browser- of axe-doorloop in de job `omgeving` vangt het, en alleen op een pad dat die doorloop volgt. Een
  document ophalen of een correctie in de werkplek valt daarbuiten.
- **Bestaande bescherming:** de Zod-validatie in de frontend laat een afwijking hard falen, en de axe-doorloop
  van het portaal raakt veel schermen.
- **Verbetering, zonder nieuwe dependency:** in de API-integratietests de antwoorden ook valideren met de
  schema's die de frontend gebruikt, en in de componenttests de fakes bouwen met dezelfde schema's. Daarvoor
  moeten de schema's naar een gedeeld pakket in `packages/`. Dat is een architectuurkeuze, dus eerst een kort
  plan of een ADR. Een framework zoals Pact is niet nodig: er is één afnemer per route en alles staat in één
  repository.
- **Prioriteit en omvang:** P2, M.

### T-07 · Weinig diagnose bij een fout aan de serverkant, en een controle die stil kan wegvallen · P2 · K

- **Observatie [F]:**
  - `scripts/ci/test-omgeving.sh:222` gooit de log van de API weg nadat de acceptatietests en de
    BFF-integratietests zijn gedraaid. Alleen als de API niet start, toont het de laatste 20 regels (`:220`).
    Het API-proces draait daarna door voor de browserrun en schrijft naar het verwijderde bestand. `:356` doet
    hetzelfde met de log van de BFF.
  - `:337` `[ -f apps/api/dist/kennisgever/main.js ] && kennisgever_controleren`: ontbreekt het bestand (een
    ander uitvoerpad na een buildwijziging), dan wordt de controle zonder `nok` overgeslagen.
- **Foutscenario:**
  - Een scenario faalt in de browser door een fout van 500 in de API. In CI is er een Playwright-trace, maar
    geen logregel van de server. De diagnose kost een extra run, lokaal.
  - De kennisgever start na een herstructurering niet meer, en de job blijft groen (precies het patroon van
    LES-0003).
- **Bestaande bescherming:** browsersporen als artefact; de integratietests van de kennisgever (die gebruiken
  de module, niet `main.js`).
- **Verbetering:** bij `fout=1` de logs van de API en de BFF tonen of naar `BROWSER_SPOREN` kopiëren. De logs
  bevatten volgens de regels geen persoonsgegevens; controleer dat eerst. Maak van `:337` een `nok` als het
  bestand ontbreekt.
- **Prioriteit en omvang:** P2, K. Raakt `scripts/ci/test-omgeving.sh`, dus ook `pnpm controle:omgeving`
  draaien.

### T-08 · Gelijktijdigheid en dubbel versturen voor handelingen van gebruikers · P2 · M

- **Observatie [F]:**
  - Gelijktijdigheid wordt goed getoetst voor verdelen (`verdelen.integratie.test.ts:152`), koppelen
    (`koppelen.integratie.test.ts:79`) en de kennisgever (`kennisgeving.integratie.test.ts:237`).
  - Oppakken bij gelijktijdige wijziging alleen met een fake (`melding-oppakken.test.ts:172`).
  - Herverdelen en vrijgeven niet gevonden met echte gelijktijdigheid.
  - Voor `POST /portaal/meldingen` geen idempotentiesleutel en geen test op dubbel versturen gevonden.
  - Verstrekken is beschermd door de primaire sleutel `verslagversie_pk` (`migraties/0010-verslag.ts:62`).
- **Foutscenario:**
  - Een inwoner dubbelklikt op "Melding versturen" of verstuurt opnieuw na een time-out. Er ontstaan twee
    meldingen met twee termijnen en twee toewijzingen. [A: niet uitgevoerd]
  - Twee teamleiders herverdelen tegelijk: de fake garandeert alles-of-niets, de echte adapter misschien niet.
- **Bestaande bescherming:** conditionele updates (`herverdeel` geeft `false` als de toewijzing veranderde,
  volgens de fake); een vergrendeling bij verdelen.
- **Verbetering:**
  - Integratietests met `Promise.all` voor oppakken, herverdelen en vrijgeven tegen de echte database.
  - Voor dubbel melden eerst een [Q] voor de productkeuze: blokkeren in de UI, of een idempotentiesleutel in de
    API. Daarna een test.
- **Prioriteit en omvang:** P2, M.

### T-09 · Geen systematische negatieve matrix per route · P2 · K-M

- **Observatie [F]:**
  - `.claude/rules/security.md` eist voor elke route vier negatieve tests (zonder token, verkeerde rol, zonder
    toewijzing, andere gemeente).
  - `route-dekking.test.ts` toetst alleen dat elke route een decorator heeft.
  - De integratietests zijn er per bestand, maar ongelijk verdeeld: `berichten.integratie.test.ts` en
    `verstrekken.integratie.test.ts` noemen Heuvelstad niet.
  - Er is geen centrale lijst die per route de vier gevallen bewaakt.
- **Foutscenario:** een nieuwe route krijgt de test "zonder token" maar niet "andere gemeente". Dat valt niet op.
- **Bestaande bescherming:** een database per gemeente, gekozen uit het token. Daardoor is een lek tussen
  gemeenten via één route structureel onwaarschijnlijk.
- **Verbetering:** een tabelgedreven integratietest. Haal de routes uit de Nest-metadata, zoals
  `route-dekking.test.ts` al doet, en eis per route een expliciete invulling voor de vier gevallen (of "n.v.t."
  met reden). Een nieuwe route zonder invulling laat de test falen.
- **Prioriteit en omvang:** P2, K tot M.

### T-10 · Migraties worden alleen op een lege database getoetst · P2 · M

- **Observatie [F]:**
  - `gemeente-scheiding.integratie.test.ts:29-37` toetst dat een tweede migratierun niets verandert.
  - Een test die naar versie N-1 migreert, synthetische gegevens laadt en dan naar N migreert, is niet gevonden.
  - Migratie 0010 verwijdert een kolom (`0010-verslag.ts:33`) met een bewaking vooraf.
  - CLAUDE.md meldt dat migratie 0017 weigert op een oud volume.
- **Foutscenario:** een migratie werkt op een lege database, maar faalt of verliest gegevens op een database met
  gegevens van een oudere versie (een constraint die bestaande rijen weigert, of een standaardwaarde die niet
  klopt).
- **Bestaande bescherming:** de hersteloefening (die zet een back-up terug, maar migreert niet); PoC-data is
  wegwerpdata.
- **Verbetering:** een integratietest die de migrator tot een bepaalde migratie draait (Kysely kan migreren tot
  een doel), een paar rijen per tabel invoegt, verder migreert en de gegevens controleert. Begin bij de laatste
  migraties.
- **Prioriteit en omvang:** P2, M. Het belang groeit naar P1 zodra er gegevens blijven bestaan.

### T-11 · De dekkingstest toetst tekst, niet assertions; coverage en mutatie worden niet gemeten · P3 · K

- **Observatie [F]:**
  - `voorbeeldcasussen-dekking.test.ts:60-63` eist dat de waarden uit "Verwacht" letterlijk in de testtekst
    staan. In GC-044 staan ze in assertions (`herverdelen.test.ts:107-143`), maar de controle zou ook slagen als
    ze alleen in de opzet stonden.
  - Er is geen coverage-configuratie in `vitest*.config.ts` en geen mutatietool gevonden.
- **Foutscenario:** een test noemt `2026-12-14` in de opzet en toetst iets anders. De dekkingstest is groen.
- **Bestaande bescherming:** review; in de steekproef zijn de golden-case-tests overtuigend.
- **Verbetering:** eenmalig met de hand muteren in de domeinlaag (bijvoorbeeld `R-002`: `<= 14` naar `< 14`) en
  kijken welke test rood wordt. Een tool als Stryker of `@vitest/coverage-v8` is een nieuwe dependency en vraagt
  dus een ADR. Doe dat alleen als die handmatige proef gaten laat zien.
- **Prioriteit en omvang:** P3, K.

### T-12 · Prestaties bij volume niet onderzocht · P3 · M

- **Observatie [F]:**
  - Geen tests voor belasting of volume gevonden.
  - Geen paginering of limiet gevonden in `werkvoorraad-bekijken.ts` en `melding-opslag.ts`. Elke raadpleging
    schrijft een auditregel per melding (CLAUDE.md, ADR-0015).
  - De browserdriver loopt alle rijen af (`werk-via-de-browser.ts:155`).
- **Foutscenario [A]:** bij honderden meldingen per consulent of team worden werkvoorraad en audit traag. Bij
  een langlopende omgeving zonder opruimen worden de browsertests trager.
- **Verbetering:** één meting met synthetische volumes (bijvoorbeeld 5.000 meldingen per gemeente) op
  `GET /teamwerkvoorraad`, om te weten waar de grens ligt. Pas daarna beslissen of er meer nodig is.
- **Prioriteit en omvang:** P3, M. In de PoC weegt dit weinig.

### T-13 · Een verouderde opmerking in een goedgekeurde specificatie · P3 · K (mensenwerk)

- **Observatie [F]:** `tests/specificaties/teamwerkvoorraad.feature:163-166` zegt "Niet goedkeuren zonder dat
  besluit". Het besluit staat inmiddels in `besluiten-teamleider.md` (rond regel 73 en 166-178), en de
  scenario's zijn uitgevoerd (`tests/scenarios.ts:27-28`).
- **Gevolg:** een lezer twijfelt of de twee scenario's gezaghebbend zijn.
- **Verbetering:** de opmerking en de tag bijwerken. Dat doet een mens: de map is alleen-lezen voor de agent.
- **Prioriteit:** P3.

### T-14 · De cluster-job draait een andere build dan de job `images` scande · P3 · K

- **Observatie [F]:** de job `images` bouwt en scant (`ci.yml:88-106`). De job `cluster` bouwt opnieuw via
  `op.sh:136-139` → `images.sh`, scant opnieuw en ondertekent die eigen build. Binnen één job is dat consistent.
  Tussen de jobs is er geen gedeeld artefact dat door de omgevingen gaat.
- **Gevolg:** bij uitrol buiten de lokale omgeving zou het artefact dat getest is, niet bewijsbaar hetzelfde zijn
  als wat er uitgerold wordt. Nu bestaat zo'n uitrol niet.
- **Verbetering:** pas bij een echte uitrolstap één keer bouwen, ondertekenen en de digest doorgeven. Nu niets
  doen.
- **Prioriteit:** P3.

### T-15 · De browserdriver leest kolommen op positie · P3 · K

- **Observatie [F]:** `werk-via-de-browser.ts:158,160` leest `cellen.nth(0)` en `nth(3)`. De regel in
  `.claude/rules/testen.md` is: zoeken op rol en toegankelijke naam.
- **Foutscenario:** een extra kolom in de werkvoorraad. De fout verschijnt dan als "verkeerde termijnstatus" in
  plaats van een duidelijke melding.
- **Verbetering:** de kolom zoeken via `columnheader` met naam, en dan de cel met die index.
- **Prioriteit:** P3.

### Nieuwe bevindingen (2026-10-28)

Deze komen uit de vergelijking in §I. De rij in §I staat steeds tussen haakjes.

### T-16 · De alleen-lezen-waarborg voor specificaties en golden cases werkt alleen in de client · P2 · K (I-01, I-02)

- **Observatie [F]:**
  - De bescherming is een PreToolUse-hook van Claude Code (`.claude/hooks/bescherm-specs.mjs:8-26`).
  - Voor shell-commando's zoekt hij een padfragment plus een schrijvend patroon (`:16-26`, `:55-60`).
  - `scripts/ci/test-hook.sh` in `pnpm controle` toetst de hook zelf.
  - Niet gevonden: een CI-controle op gewijzigde beschermde paden, of een `CODEOWNERS` (`.github/` bevat alleen
    `dependabot.yml` en `workflows/`).
- **Foutscenario:** een wijziging komt langs de hook. Denk aan een pad dat in een variabele is opgebouwd, of
  een script dat een ander script laat schrijven. Zo'n wijziging aan een `.feature` of golden case gaat mee in
  een PR. De reviewer ziet hem niet tussen veel PR's per dag (`review-week-5.md`: 44 PR's in vijf dagen).
  CI is groen, want de lat is verlaagd.
- **Bestaande bescherming:** de hook, de deny-regels in `.claude/settings.json` en de menselijke review.
- **Verbetering:** een stap in `pnpm controle` die in een PR alle wijzigingen in de beschermde paden noemt in de
  samenvatting van de job. Hij faalt als een commit met de trailer `Co-Authored-By: Claude` zo'n pad raakt.
  Eerst een besluit van Matthijs, want het is ook een controle op hemzelf.
- **Waarom P2:** de waarborg is de kern van ADR-0006. Nu rust hij op één heuristiek aan de kant van de client.

### T-17 · Statussen van besluiten en ontwerpen lopen uiteen · P3 · K (I-03, I-17)

- **Observatie [F]:**
  - `docs/adr/README.md` noemt ADR-0023 "voorgesteld". Het bestand zelf zegt "besloten".
  - `docs/ontwerp/flows-walking-skeleton.md:3` en `lofi-walking-skeleton.md:3` staan op "voorstel,
    2026-10-20". Toch zijn het de bron voor de bouw en voor de concept-specificaties
    (`concept-specificaties/README.md:3-5`). Een later besluit dat ze vaststelt, is niet gevonden.
  - Zie ook T-13.
- **Foutscenario:** een lezer, of de agent, weet niet wat geldt. Een "voorstel" wordt stilzwijgend een besluit.
  Een bestuurlijke vraag wordt dan een bouwfout.
- **Verbetering:**
  - Claude Code maakt een controle die de status in de ADR-index vergelijkt met de statusregel van elk ADR.
  - Matthijs stelt de status van flows en lo-fi vast (zie I-03).

### T-18 · Branchbescherming geregistreerd, maar de werking niet aangetoond · P1 · K (I-18)

- **Observatie [F]:**
  - `review-week-4.md:114-115` (2026-10-20): "`main` heeft een ruleset: pull request verplicht, alle zeven jobs
    verplicht en de branch bij met `main`. Geen force-push of verwijderen."
  - GitHub geeft voor `main` `protected: true`.
  - `ci.yml` heeft nu precies zeven jobs met dezelfde namen.
  - Niet uitgelezen: de lijst met verplichte checks, uitzonderingen voor de beheerder (bypass) en of een
    goedkeuring verplicht is.
- **Foutscenario:** een job wordt hernoemd of toegevoegd. De ruleset verwijst dan naar een check die nooit meer
  rapporteert, of mist de nieuwe. Een beheerder-bypass maakt "verplicht" vrijblijvend. LES-0003 ("pas mergen als
  de job `omgeving` groen is") hangt hiervan af.
- **Bestaande bescherming:** de registratie in review week 4; alle runs van `main` sinds #131 zijn groen,
  behalve de geplande run van 2026-10-26.
- **Verbetering:** zie stap 1.2 en 1.3 van het plan.
  - Matthijs legt de ruleset vast (een export of een beschrijving met datum).
  - Claude Code toetst de werking met de gegevens van gemergde PR's.
  - Daarna komt er een controle die de jobnamen in `ci.yml` vergelijkt met de vastgelegde lijst.
- **Waarom P1:** zonder deze vaststelling bewijst een groene check niets over wat er gemerged wordt.

### T-19 · Variatie zonder gemeentecode: niet bewaakt en in de demo niet te zien · P2 · K (I-06)

- **Observatie [F]:**
  - Productiecode zonder tests noemt de gemeentenamen alleen in de gesimuleerde BRP
    (`personen/adapters/gesimuleerde-brp.ts:26-54`) en in een commentaar (`kennisgever/instellingen.ts:41`).
  - Een controle die dat zo houdt, is niet gevonden. Dit is mijn eigen zoekactie, geen controle in CI.
  - De verschillen tussen de gemeenten zijn alleen getoetst in unittests met fakes (T-02).
  - Procesfase en brieftekst, de twee andere verschillen uit het basisdocument, zijn niet gebouwd.
- **Foutscenario:** iemand lost een verschil op met `if (gemeente === 'heuvelstad')`. Alle tests blijven groen,
  en de hypothese "variatie kan zonder code" is ongemerkt weerlegd.
- **Verbetering:**
  - Een controle in `pnpm controle` die gemeentenamen weigert in `apps/*/src` buiten simulators en tests, met
    een geval in `test-controles.sh` (LES-0003).
  - Daarnaast T-02 voor beide gemeenten.
  - Matthijs kiest welke andere verschillen in de PoC moeten komen.

### T-20 · Mutatietests: de voorwaarde uit het plan is gehaald, een besluit ontbreekt · P2 · M (I-07)

- **Observatie [F]:**
  - Het PoC-plan (Definition of Done) noemt "Mutatietests op regels" met als moment "Zodra er regels zijn".
  - De regels bestaan sinds week 2 (R-001, `regels.md:6`).
  - Niet gevonden: een tool, een ADR of een besluit om het uit te stellen. Zie ook T-11.
- **Gevolg:** niemand weet of de tests van de regels een bewust ingebrachte fout vinden. Juist daar zit het
  juridische risico.
- **Verbetering:**
  - Eerst een handmatige mutatieproef zonder dependency (zie T-11).
  - Daarna beslist Matthijs over een tool met een ADR (CLAUDE.md: geen dependency zonder ADR), met de scope
    (`*/domain/` van wmo-melding) en wat er met een overlevende mutant gebeurt.

### T-21 · DAST staat in het plan "na week 4", zonder moment of besluit · P3 · M (I-08)

- **Observatie [F]:**
  - Het PoC-plan zet DAST op "Na week 4". Het basisdocument noemt "DAST op staging".
  - Niet gevonden: een DAST-stap, een ADR of een gekozen moment.
  - Er is geen staging. Het kind-cluster achter nginx en TLS komt het dichtst in de buurt.
- **Gevolg:** fouten die alleen in een draaiende app te zien zijn (headers, cookies, fouten van de server,
  open routes) worden alleen gevonden voor zover de eigen tests ernaar kijken. Er zijn al tests voor CSP,
  CSRF en de inloglimiet.
- **Verbetering:** Matthijs bepaalt het moment en de scope. Een baselinescan tegen het cluster is een nieuw image
  of een nieuwe dependency, dus eerst een ADR.

### T-22 · Invarianten worden alleen met voorbeelden getoetst · P3 · K (I-09)

- **Observatie [F]:**
  - Het basisdocument noemt invarianten (property-based) als eigen testsoort.
  - ADR-0006 geeft domein- en unittests het doel "regels en invarianten". Een techniek legt het niet vast.
  - Invarianten worden nu met voorbeelden getoetst, bijvoorbeeld GC-015 en GC-043 ("verandert de termijn
    niet").
  - Niet gevonden: een bibliotheek voor property-based testen.
- **Mogelijkheid:** de termijnberekening (R-001) heeft een eindige invoer: alle meldingsdatums in
  `GEDEKTE_JAREN`, dus 730 dagen. Dan is een uitputtende test mogelijk zonder bibliotheek. Voorbeeld van een
  eigenschap: "de einddatum valt nooit op een dag die volgens de Atw geen werkdag is".
- **Verbetering:**
  - Claude Code stelt een lijst eigenschappen voor, elk herleid tot R-001 of R-002.
  - Matthijs keurt de lijst goed, want het is verwacht gedrag.
  - Daarna bouwt Claude Code de uitputtende test.

### T-23 · Geen historische regressie, en de feestdagentabel loopt af · P3 · K (I-10)

- **Observatie [F]:**
  - De regels hebben een geldigheidsperiode (`regels.md`), maar de code kent maar één versie per regel.
  - `domain/feestdagen.ts:14` dekt alleen 2026 en 2027. `:62-63` gooit een fout voor andere jaren; dat is
    bewust ("daarbuiten wordt niet gegokt").
- **Foutscenario [A]:** een melding met een einde van de termijn in 2028 (meldingsdatum vanaf ongeveer
  2027-11-20) gooit `BuitenFeestdagentabel`. De tests die met de echte klok melden (portaal, kennisgeving,
  axe-portaal) worden dan rood. Dat geldt ook voor de wekelijkse geplande run, zonder dat er iets aan de
  code is veranderd.
- **Verbetering:**
  - Een vroege waarschuwing in `pnpm controle`: hij faalt als vandaag plus acht weken buiten `GEDEKTE_JAREN`
    valt. Dat is een controle op de tabel, geen test van het domein.
  - Historische regressie pas bij de eerste regel die verandert. Dat beslist Matthijs.

### T-24 · Evidence as code en testmetrics zijn er maar voor een deel · P3 · M (I-11, I-12)

- **Observatie [F]:**
  - Herleidbaarheid bestaat per regel in tekst: `regels.md` noemt per regel bron, golden cases en code. Daarnaast
    zijn er `voorbeeldcasussen-dekking.test.ts` en `tests/scenarios.ts`.
  - Niet gevonden: een rapport uit de pipeline dat per eis (R-xxx) bron, besluit, test en uitkomst van de run
    toont.
  - Metrics worden met de hand verzameld in de reviews (`review-week-5.md`: 4 van 48 runs rood). Flakiness of
    de tijd van falen tot fix wordt niet systematisch bijgehouden.
- **Gevolg:** de hypothese "elke eis in de skeleton heeft een test en een besluit" (basisdocument) is niet aan
  te tonen met een rapport. Er zijn alleen losse bewijsstukken.
- **Verbetering:**
  - Een script dat uit de bestaande bestanden een tabel R-xxx → bron → GC → test → scenario maakt, en faalt op
    een regel zonder test of zonder [Q].
  - Een korte metrictabel per week in de voortgang.
  - Matthijs kiest de minimale set.

### T-25 · Flows en lo-fi zijn de bron van de bouw, maar staan nog op voorstel · P2 · K, mensenwerk (I-03)

- **Observatie [F]:**
  - Zie T-17. Daarnaast: het lo-fi canvas staat in Claude Design, privé (`lofi-walking-skeleton.md:8-10`).
    Het basisdocument zegt dat Claude Design "nooit de enige plek" mag zijn. De repository bevat alleen de
    lessen uit het ontwerp, niet de schermen zelf. Of dat genoeg is, is [?].
  - Metingen van schermwissels, klikken en velden per taak (basisdocument, werkwijze met Claude Design) zijn
    niet gevonden.
  - De werkplek dekt W1 en een deel van W2 (`review-week-5.md`, punt B).
- **Gevolg:** de concept-specificaties (T-01) bouwen op flows die zelf niet zijn vastgesteld. Een correctie op
  de flows maakt dan de specificaties ongeldig.
- **Verbetering:** Matthijs stelt de flows vast, eventueel per stap. Claude Code maakt een tabel schermcode →
  gebouwd scherm → test.

---

## E. De vijf verbeteringen met de hoogste verwachte waarde

| # | Verbetering | Waarom deze | Omvang |
| --- | --- | --- | --- |
| 1 | **Ketentest melden → verdelen → werkvoorraad** (T-02) | Dekt het schadelijkste stille falen: een melding die niemand ziet terwijl de termijn loopt. Goedkoop, en de opzet bestaat al | K tot M |
| 2 | **Concept-specificaties beoordelen en overnemen**, met de keten van #1 als scenario (T-01) | Brengt de nieuwe processen onder de waarborg dat de agent de lat niet kan verlagen. Werk ligt al klaar | G (vooral review) |
| 3 | **Herkomst in de golden cases vastleggen**, met een controle die een leeg veld weigert (T-03) | Maakt de verwachte uitkomsten aantoonbaar onafhankelijk. Het controledeel is klein | K, plus mensenwerk |
| 4 | **Negatieve matrix per route, afgeleid uit de metadata** (T-09), en de drivers laten onderscheiden tussen weigering en fout (T-04) | Houdt de securityregel vanzelf afgedwongen naarmate er routes bijkomen | K tot M |
| 5 | **Diagnose en stille controles in `test-omgeving.sh`** (T-07), plus tests per integratietest los van elkaar (T-05) | Kortere tijd tot een oorzaak bij een rode job; minder misleidende kettingfouten | K |

T-08 (gelijktijdigheid) en T-06 (contract) volgen direct daarna. Bij T-08 hoort eerst de productvraag over dubbel
melden.

**Aanvulling 2026-10-28.** Het herstel- en bewijsplan gebruikt een andere volgorde, op verzoek van Matthijs:

1. De bestaande controles uitvoeren en de branchbescherming vaststellen (T-18).
2. T-02 voor beide gemeenten.
3. De inhoudelijke reviewachterstand en de herkomst.
4. De drivers, controles en diagnose.
5. Gedeelde schema's, mutatietests en DAST.

De top 5 hierboven blijft staan als oordeel over de verwachte waarde.

---

## F. Voorstel voor een uitvoerronde van de bestaande controles

Doel: vaststellen dat de huidige controles groen zijn op `54a21c8`, en de echte runtijden noteren. Die heb ik
niet gemeten. Ik heb ook niet vastgesteld of Docker, kubectl en kind in deze container beschikbaar zijn.

Leg de uitvoer vast buiten de repository (bijvoorbeeld `… 2>&1 | tee "$TMPDIR/run-<stap>.log"`). Wat het bewijs
is, komt als samenvatting in `docs/reviews/` (zie stap 1.4 van het plan).

| Stap | Commando | Vereist | Bijwerkingen |
| --- | --- | --- | --- |
| 0 | `node --version && pnpm --version && docker info && kubectl version --client` | — | Geen. Bepaalt welke stappen hierna kunnen |
| 1 | `pnpm install --frozen-lockfile` | Node uit `.nvmrc`, pnpm 12.11.2, netwerk naar het npm-register | Schrijft `node_modules/`; verandert de lockfile niet (`--frozen-lockfile`) |
| 2 | `pnpm controle` | Stap 1; kubectl (voor `test-contextcontrole.sh` en `test-controles.sh`, met nep-kubeconfigs, zonder cluster) | Schrijft `dist/` in elk pakket; `pnpm audit` gaat naar het register. Geen database of Docker |
| 3 | `BROWSER_SPOREN="$TMPDIR/sporen" pnpm controle:omgeving` | Docker, jq, openssl, poorten 5173 en 5174 vrij, Chromium | Start een compose-project `sd-omgeving-<pid>` met wegwerpwachtwoorden en ruimt het op met `down -v`. Het script draait zelf `playwright install chromium`, wat een download kan starten (deze container heeft Chromium al in `/opt/pw-browsers`). Zet wachtwoorden van testgebruikers alleen in die wegwerp-Keycloak |
| 4 | `bash scripts/ci/sast.sh` | Docker, jq, netwerk naar semgrep.dev | Haalt het Semgrep-image en de regelsets op |
| 5 | `bash scripts/ci/kwetsbaarheden.sh` | Docker | Haalt het Trivy-image en de kwetsbaarhedendatabase op |
| 6 | `bash scripts/ci/images.sh` | Docker | Bouwt 4 images lokaal (`uitvoeringsplatform/*:lokaal`); tijdelijke SBOM's |
| 7 (optioneel) | `bash scripts/ci/cluster.sh` | Docker; kind v0.33.0, flux v2.9.6, cosign v3.1.3 en kubectl (of `scripts/ci/cluster-tools.sh`); `127.0.0.1 keycloak.localhost` in `/etc/hosts` (sudo); poorten 3004, 5001, 5173, 5174, 5555 en 8443 | Maakt en verwijdert een kind-cluster, een registry, Fulcio en TSA. Alleen naar de context `kind-uitvoeringsplatform`. Zwaar; niet tegelijk met stap 3 |

Bewust niet in deze ronde:

- `pnpm lokaal`: maakt of vult `.env` aan en start langlopende processen.
- `scripts/cluster/maak-policy-controller.sh`: schrijft in `infra/`.
- Alles met `apply` of `delete` buiten kind.

Een fout in stap 2 of 3 rapporteer ik met de uitvoer en de log, zonder opnieuw te draaien tot het groen is
(`.claude/rules/testen.md`).

---

## G. Steekproef: type A of type B

| Testgroep | Type | Grond |
| --- | --- | --- |
| 23 Gherkin-scenario's | **B**: afgesproken gedrag | Goedgekeurd met datum in de kop (`werkvoorraad.feature:2`, `teamwerkvoorraad.feature:2`); alleen-lezen voor de agent |
| Golden-case-tests (67) | **B** voor zover de case door een mens is opgesteld. Aantoonbaar voor 9, onbekend voor 58 (T-03) | Verwachte waarden staan letterlijk in de assertions (steekproef GC-044) en worden niet berekend met de productiecode, op de einddatum na via `bepaalOnderzoekstermijn` in `herverdelen.test.ts:117`, wat daar alleen opzet is |
| API-integratietests (16 bestanden) | **A**, met negatieve gevallen en bijwerkingen | Geschreven samen met de code; toetsen status, database en audit (steekproef `herverdelen.integratie.test.ts`) |
| Applicatie-unittests met fakes | **A** | De fakes leggen het gedrag van de adapter vast, zonder een gedeelde contracttest met de echte adapter. Het commentaar verwijst wel naar de integratietest (`geheugen-verdeelopslag.testhulp.ts:25-26`) |
| Componenttests | **A** | De nep-BFF met de hand geschreven (T-06) |
| Controles in `scripts/ci/` | Technische invarianten (lessen) | Zelf getest in `test-controles.sh` |

---

## H. Wat ik wel en niet onderzocht heb

**Gelezen:**

- **CI en scripts:** `ci.yml`, `alles.sh`, `test-omgeving.sh`, `cluster.sh`, `cluster/specificaties.sh`,
  `sast.sh`, `kwetsbaarheden.sh`, `images.sh` (begin), en de regels in `op.sh` die met images en de rooktest te
  maken hebben.
- **De testketen:** alles in `tests/`.
- **Testconfiguratie:** de Vitest-configs, `vite.config.ts` van de werkplek en het portaal, en
  `.claude/settings.json` en `.claude/rules/*`.
- **Domeinkennis:** de golden-case-README, GC-005 en GC-044, de kopregels van alle 67 golden cases, de koppen
  van `regels.md` en R-022, ADR-0006, `review-week-5.md` en de README bij de concept-specificaties.
- **Tests:** `voorbeeldcasussen-dekking.test.ts`, `route-dekking.test.ts`, `herverdelen.integratie.test.ts`
  (helemaal), de testnamen van zes andere integratiebestanden, de GC-044-test, een deel van `melden.test.ts` en
  de verdeel-fake.
- **Code:** de constraints in de migraties, `klok.ts`, een deel van `wmo-melding.module.ts`, het begin van de
  componenttest van de werkplek en de schema's in het portaal.
- **GitHub:** de branchlijst en de CI-runs van `main`.

**Niet of nauwelijks gelezen:**

- **Tests:** de BFF-tests in detail, de componenttests na de eerste 80 regels, de meeste domein- en
  applicatietests.
- **Scripts:** `test-controles.sh` in detail, `controleer-afscherming.sh`, `controleer-inloglimiet.sh`,
  `oefen-herstel.sh`, `back-up.sh`, `herstel.sh` en de rooktest buiten de genoemde regels.
- **Overige bestanden:** de Semgrep-regels, de dreigingsmodellen, de lesrecords (alleen titels), de inhoud van
  `dependabot.yml`, de Keycloak-realms en de Kubernetes-manifests.

**Onbekend:**

- **Branchbescherming:** `review-week-4.md:114-115` registreert een ruleset (2026-10-20). Of die nog zo werkt,
  is niet vastgesteld (T-18). Welke checks verplicht zijn en of reviews verplicht zijn, is daarom nog onbekend.
- De werkelijke runtijden en hoe vaak tests flaky zijn, buiten wat `review-week-5.md` zelf meldt.

**Aanvulling 2026-10-28, ook gelezen:**

- **Uploads:** het basisdocument (de hoofdstukken over ontwerp, tenancy, regelmotor, niet-functionele eisen,
  engineering met Claude Code, de walking skeleton en de eerste vier weken) en het PoC-plan (helemaal).
- **Repository:** de statusregels van alle ADR's en de index, ADR-0005, de besluitregels van ADR-0027, de kop
  van de drie ontwerpdocumenten, de statussen van de lesrecords, `bescherm-specs.mjs`, `feestdagen.ts`, de
  tests van de tokencontrole en de guards (testnamen), en de demogegevens in `scripts/lokaal.sh`.
- **Niet gelezen in het basisdocument:** de hoofdstukken over product, markt, transformatie en
  commercie. Die gaan niet over de testaanpak.

---

## I. Vergelijking: basisdocument, PoC-plan, repositorybesluiten en implementatie

### I.0 Hoe te lezen

- **Bronnen:**
  - **BD:** het basisdocument (visie, architectuur, aanpak).
  - **PP:** het PoC-plan van 2026-10-15.
  - Beide staan niet in de repository (README, "Gerelateerde documenten"). Daarom staan hier alleen korte
    citaten uit de delen over engineering en testen, met het hoofdstuk erbij.
- **Status:**
  - **Voorstel:** [P] in BD, of een voornemen in PP. Een planvoornemen is geen besluit.
  - **Besluit:** een ADR met "besloten", of een regel in `CLAUDE.md` of `.claude/rules/` (die gelden voor het
    werk).
  - **Later gewijzigd:** een later besluit wijkt bewust af.
- **Toepasselijk nu:** "ja", "deels", "later" (met reden) of "voorwaarde gehaald" (het plan noemt een moment en
  dat is voorbij).
- **Bewijs:** **aanwezig** betekent dat de test of controle in de repository staat. **Uitgevoerd** betekent dat
  ik een uitvoering heb gezien. Op `54a21c8` is dat CI-run 40593673673: de workflow is geslaagd. De logs per stap
  heb ik niet nagelezen, dus "uitgevoerd in CI" betekent hier: in een job die groen werd.
- **Eigenaar:** **CC** is Claude Code (bouwwerk, controles, analyses). **M** is Matthijs (inhoudelijke besluiten,
  beoordelingen, goedkeuringen, instellingen buiten de repository).
- **Bereik:** alleen afspraken over testen, kwaliteit, CI/CD en de bewijsdoelen van de walking skeleton.
  Afspraken over product, eigendom en commercie vallen erbuiten.

### I.1 Specificaties, golden cases, ontwerp en contract

| ID | Bron en formulering | Status | Toepasselijk nu | Aangetroffen implementatie | Bewijs (aanwezig / uitgevoerd) | Afwijking of onbekend | Actie en eigenaar | Afgerond als |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| I-01 | PP, werkafspraken: "Specs alleen-lezen. Een hook blokkeert schrijven in `tests/specificaties/` en de golden cases." BD, AI Development Control Model: "Acceptatiescenario's: Product owner, domeinexpert en QA" | Besluit: ADR-0006 (besloten), aanvulling 2026-10-27 noemt de kernhandelingen; CLAUDE.md "Alleen-lezen voor jou" | Ja | Hook `bescherm-specs.mjs`; 2 goedgekeurde features (23 scenario's); 3 concepten in `docs/ontwerp/concept-specificaties/` (22 scenario's) | Aanwezig: `test-hook.sh`, `controleer-scenarios.ts`. Uitgevoerd: in CI (`controles`, `omgeving`) | Kernhandelingen 1 t/m 3 zonder goedgekeurde specificatie (T-01); waarborg alleen in de client (T-16) | M: concepten beoordelen en verplaatsen. CC: daarna DSL, drivers, stappen; CI-controle voor beschermde paden na besluit M | De drie features staan in `tests/specificaties/` met "Goedgekeurd door Matthijs, datum"; elk scenario uitgevoerd of uitgesteld met reden; job `omgeving` groen op die commit |
| I-02 | BD, testdata: "Golden cases zijn de gezaghebbende set. Juridisch goedgekeurd, met bron en geldigheidsdatum". Repo: `golden-cases/README.md` "Alleen een mens schrijft en wijzigt deze bestanden", met het veld "Opgesteld door / datum" | BD: voorstel. Repo: geldende afspraak in het contextpakket | Ja (juridisch: M als domeinkenner; geen jurist in de PoC, BD kernteam) | 67 cases; bronverwijzing per case; de geldigheid per regel staat in `regels.md`, niet per case | Aanwezig: `voorbeeldcasussen-dekking.test.ts`. Uitgevoerd: in CI | 58 van 67 zonder "Opgesteld door / datum" (T-03); juridische goedkeuring niet vastgelegd | M: veld invullen of "voorstel" noteren. CC: controle op een leeg veld in de dekkingstest | Geen golden case met een leeg veld; de dekkingstest faalt op een planted lege case; job `controles` groen |
| I-03 | PP, daarna punt 1: "Flows en lo-fi ontwerpen in Claude Design voor de hele walking skeleton". BD, werkwijze met Claude Design: "Meten vanaf de eerste schets: schermwissels, klikken en velden per taak"; "Claude Design (of later Figma) gebruikt die bron, maar is nooit de enige plek" | PP: voornemen. Repo: `flows-…`, `lofi-…` en `scan-…` "Status: voorstel, 2026-10-20"; later besluit niet gevonden | Ja: de bouw en de concepten volgen de flows | Flows (10 stappen, schermcodes P/W/T), lessen uit lo-fi; canvas privé in Claude Design; portaal gebouwd, werkplek W1 en een deel van W2 | Aanwezig: axe op alle portaalschermen. Niet gevonden: metingen per taak | Flows niet vastgesteld (T-25, T-17); de schermen alleen extern; geen metingen | M: flows vaststellen (per stap mag); kiezen of schermen als bestand in de repo komen. CC: tabel schermcode → scherm → test | Statusregel van de flows "besloten" (of per stap) met datum; tabel in `docs/ontwerp/`; beslissing over de plek van het canvas vastgelegd |
| I-04 | PP, stack: "Validatie: Zod op elke grens: Eén schema voor invoer, API-contract en types"; "gedeelde types tussen API, werkplek en tests". BD, context engineering: "Contracten: API- en eventschema's" | Besluit: ADR-0002 "Zod op elke grens"; gedeelde types alleen als verwacht gevolg (ADR-0002:19), niet als besluit | Ja: drie afnemers (werkplek, portaal, tests) van één API | Zod in de API-controllers en los in `apps/*/src/bff.ts`; `packages/` bevat alleen `design-system` (een themabestand); geen contracten in `docs/context/` | Aanwezig: Zod-validatie aan beide kanten. Uitgevoerd: afwijkingen worden alleen op de paden van de browser- en axe-run gevonden | Geen gedeeld schema; fakes in de componenttests met de hand geschreven (T-06) | M: beslissen of gedeelde schema's er komen (ADR of aanvulling op ADR-0002). CC: plan met de gevolgen voor de pakketgrenzen | Besluit vastgelegd. Bij "ja": schema's in een pakket in `packages/`, gebruikt door de API-integratietests, beide frontends en hun fakes; een bewust hernoemd veld laat `pnpm test` falen |

### I.2 Werkverdeling, configuratie en tenancy

| ID | Bron en formulering | Status | Toepasselijk nu | Aangetroffen implementatie | Bewijs (aanwezig / uitgevoerd) | Afwijking of onbekend | Actie en eigenaar | Afgerond als |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| I-05 | BD, de flow, stap 3: "De melding komt in de werkvoorraad en wordt op regels toegewezen aan een consulent." | Besluit: ADR-0027 (Vlietdorp op wijk, Heuvelstad op caseload, C-R01, C-R02); R-009; GC-038 t/m GC-042 | Ja | Verdelen na ontvangst in een eigen transactie (`wmo-melding.module.ts:47-56`); portaalmelding bij het standaardteam; geen verdeelregels in de demo | Aanwezig: unit (beide gemeenten, fakes), integratie (alleen Vlietdorp, rechtstreeks). Uitgevoerd: in CI | Geen keten portaal → verdelen → werkvoorraad, voor geen van beide gemeenten (T-02) | CC: analyse van de testopzet en daarna de ketentest. M: keuze voor team en regel in test en demo als die de gedeelde toestand raken | Integratietest in `omgeving`: Sam (Vlietdorp, wijk) en een inwoner van Heuvelstad (caseload) melden via `POST /portaal/meldingen`; toewijzing volgens de regel, zichtbaar in `GET /werkvoorraad` van die consulent, auditregel `toewijzen` van de systeemactor; zonder geschikte consulent een signaal; groen in CI |
| I-06 | BD, de flow: "De twee gemeenten verschillen bewust in configuratie: een andere procesfase, een andere verdeelregel en een andere brieftekst. Zo bewijzen we dat variatie via configuratie loopt en niet via code." BD, hypothese: "Variatie kan zonder code … Geen codewijziging nodig". BD, teststrategie: "Configuratie: Gemeentelijke inrichting is consistent" | BD: voorstel. Repo: besluit voor de verdeelregel (ADR-0027, optie A; optie C "regel in code per gemeente" afgewezen); procesfase en brieftekst: geen besluit gevonden | Deels: alleen de verdeelregel is gebouwd | Verdeelregels als gegevens met een versie; check-constraints op soort en versie (`0008-verdelen.ts:30-33`); geen gemeentecode buiten de simulator (zoekactie) | Aanwezig: unittests per gemeente; constraints. Niet gevonden: een controle tegen gemeentecode | Niet bewaakt; in de demo niet te zien; 2 van de 3 verschillen niet gebouwd (T-19) | CC: controle tegen gemeentenamen in `apps/*/src` met een geval in `test-controles.sh`. M: welke andere verschillen in de PoC komen | De controle faalt op een planted `if (gemeente === 'heuvelstad')` en is groen op `main`; besluit over procesfase en brieftekst vastgelegd |
| I-07 | PP, week 3: "Negatieve tests: zonder toewijzing, andere gemeente, verlopen token, gemanipuleerd tenant-id". Regel `security.md`: "Elke nieuwe route krijgt een negatieve test: zonder token, verkeerde rol, zonder toewijzing, andere gemeente." | Besluit (regel) | Ja | Tokencontrole: verlopen, verkeerde audience, onbekende issuer, verkeerde sleutel, `alg none` (`token-controle.test.ts:93-134`); integratie: issuer en rol erbij geschreven (`authenticatie.integratie.test.ts:80-88`); per route in de integratiebestanden | Aanwezig en uitgevoerd: in CI (`controles`, `omgeving`) | Geen matrix per route (T-09); de drivers kunnen een fout als weigering lezen (T-04) | CC | Tabelgedreven test: elke route uit de Nest-metadata heeft vier ingevulde gevallen of "n.v.t." met reden; een nieuwe route zonder invulling laat de test falen |
| I-08 | BD, multi-tenancy als beveiligingsdomein: "Tenantisolatie in alles wat gedeeld is: zoekindex, caches, wachtrijen, documentopslag, logging en observability, back-ups." ADR-0003: "alleen een scheiding als ook de identiteit, verbinding, logging, zoekindex en back-ups per gemeente gescheiden zijn" | Besluit: ADR-0003 (de zin zelf is een [P] in de context van het ADR) | Deels: geen zoekindex, cache of wachtrij in de PoC | Database, objectopslag, rol van de kennisgever en back-up per gemeente; logs in één stroom, zonder BSN | Aanwezig en uitgevoerd: `test-omgeving.sh:89-126`, `objectopslag.integratie.test.ts`, `kennisgeving.integratie.test.ts`, `oefen-herstel.sh` (andere gemeenten ongemoeid) | Of logs per gemeente gescheiden moeten zijn, is niet beslist [?] | M: scope voor logging in de PoC | Besluit vastgelegd; bij "ja" een test die het aantoont |

### I.3 Testsoorten, testtechniek en meting

| ID | Bron en formulering | Status | Toepasselijk nu | Aangetroffen implementatie | Bewijs (aanwezig / uitgevoerd) | Afwijking of onbekend | Actie en eigenaar | Afgerond als |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| I-09 | PP, Definition of Done, controles: "Mutatietests op regels: Zodra er regels zijn". BD, onderhoud van tests: "een mutatiescore op de regelmotor" | PP: voornemen met een voorwaarde. Geen besluit in de repo | Voorwaarde gehaald (R-001 sinds week 2) | Geen | Niet gevonden | Niet uitgevoerd en niet uitgesteld (T-20, T-11) | CC: handmatige mutatieproef op `domain/`, verslag in `docs/reviews/`, concept-ADR. M: besluit over tool, scope en drempel, of over uitstel | Proef gedaan met de lijst gedode en overlevende mutanten; ADR besloten (of uitstel met datum) |
| I-10 | PP, controles: "DAST: Na week 4". BD, secure software factory: "DAST op staging" | PP: voornemen zonder datum | Voorwaarde formeel gehaald (week 5 en 6); er is geen staging | Geen | Niet gevonden | Moment en doel niet bepaald (T-21) | M: moment en scope. CC: concept-ADR met een baselinescan tegen het kind-cluster | Besluit met datum; bij "nu" een script dat in `cluster` draait en faalt op hoog |
| I-11 | BD, teststrategie: "Invarianten (property-based): Regels die nooit geschonden mogen worden". ADR-0006: "domein- en unittests voor regels en invarianten" | BD: voorstel. ADR-0006: besluit over het niveau, niet over de techniek | Ja, beperkt | Invarianten met voorbeelden (GC-015, GC-043, append-only audit in `gemeente-scheiding.integratie.test.ts:212-311`) | Aanwezig en uitgevoerd in CI | Geen generatie en geen uitputtende doorloop (T-22) | CC: lijst eigenschappen per regel voorstellen. M: lijst goedkeuren. CC: uitputtende test over `GEDEKTE_JAREN` | Goedgekeurde lijst in `regels.md` of een golden case; test over alle 730 meldingsdatums groen in `pnpm test` |
| I-12 | BD, teststrategie: "Historische regressie: Een casus rekent met de regels van toen". BD, testdata: "Elke casus draagt zijn eigen peildatum" | BD: voorstel | Later: nog geen regel met twee versies | Regels met geldigheid; één versie in de code; feestdagen 2026 en 2027, daarbuiten een fout | Aanwezig: peildatum in elke specificatie en golden case | Tabel loopt af rond 2027-11-20 voor nieuwe meldingen (T-23) | CC: vroege waarschuwing. M: moment voor historische regressie | Controle in `pnpm controle` die faalt als vandaag plus acht weken buiten de tabel valt; besluit vastgelegd |
| I-13 | BD, secure software factory: "evidence as code: per eis een herleidbare keten van bron naar eis, besluit, code, test, artifact, deployment en monitoring". BD, hypothese: "Herleidbaarheid van eis tot test, gegenereerd uit de pipeline: Elke eis in de skeleton heeft een test en een besluit" | BD: voorstel | Deels: de hypothese is een bewijsdoel van de PoC | `regels.md` per regel bron, golden cases en code; `tests/scenarios.ts`; de dekkingstest | Aanwezig: de losse stukken. Niet gevonden: een gegenereerd rapport | Geen rapport per eis (T-24) | CC: generator uit de bestaande bestanden, met een fout bij een regel zonder test of [Q]. M: is dit het formaat voor het bewijs? | Rapport als artefact van elke CI-run; nul regels zonder test of [Q] |
| I-14 | BD, onderhoud van tests: "Metrics per week: slaagpercentage, doorlooptijd van de pipeline, flakiness, tijd van falen tot fix, requirements zonder test …" en "Flaky tests gaan in quarantaine met een deadline" | BD: voorstel. Repo, regel `testen.md`: "meld het, niet opnieuw draaien tot groen"; quarantaine is niet overgenomen | Deels | Handmatige tellingen in de reviews; duur per stap in de samenvatting van de job | Aanwezig: `samenvatting.sh`; reviews week 4 en 5 | Geen systematische metrics; geen quarantaine (geen besluit daarover gevonden) (T-24) | M: minimale set metrics; quarantaine wel of niet (botst met "nooit overslaan"). CC: tabel per week uit de CI-geschiedenis | Metrictabel in de volgende weekreview met de gekozen set, uit de CI-gegevens |
| I-15 | BD, bestand tegen UI-wijzigingen: "Drivers lokaliseren op rol en toegankelijkheidsnaam … Eén component-object per NL Design System-component, gedeeld door alle drivers." Regel `testen.md`: "Browserdrivers lokaliseren op rol en toegankelijke naam" | Besluit (regel) voor het lokaliseren; het component-object is een voorstel in BD | Ja; het component-object zodra er een portaaldriver komt | Lokaliseren op rol; kolommen op positie; geen component-objecten | Aanwezig en uitgevoerd: browserrun in `omgeving` en `cluster` | T-15; T-04 | CC, samen met de portaaldriver (T-01) | Driver zonder `nth()` op inhoud; besluit over component-objecten genoteerd bij de portaaldriver |
| I-16 | PP, controles: "Geautomatiseerde toegankelijkheidscheck (aanvullend op handmatig, later)". BD, niet-functionele eisen: "WCAG 2.2 AA als bouwdoel" | Besluit: ADR-0006 (axe op elke pagina en toestand) | Ja | axe WCAG A en AA op werkplek en portaal, telefoon en laptop, ook in het cluster | Aanwezig en uitgevoerd in CI | Handmatige toets niet gedaan (`review-week-5.md`, punt C) | M: wie en wanneer handmatig toetst | Verslag van de handmatige toets van het portaal in `docs/reviews/` |
| I-17 | BD, onderhoud van tests: "per pull request de snelle lagen plus golden paths; nachtelijk de volledige browser- en ketensuite; wekelijks de exit- en soevereiniteitstest" | BD: voorstel. Repo: elke PR draait alles (ADR-0008: logica in scripts); wekelijks gepland (`ci.yml:12-13`) | Ja | Alle zeven jobs per PR en op `main`; maandag gepland | Uitgevoerd: run 40319866571 (gepland) vond een kwetsbaarheid op `main` | Strenger dan BD, dus geen tekort. De soevereiniteitstest (twee hostingprofielen) is later (BD, eerste vier weken) | Geen | n.v.t. |

### I.4 Pipeline, branchbescherming, herstel en testdata

| ID | Bron en formulering | Status | Toepasselijk nu | Aangetroffen implementatie | Bewijs (aanwezig / uitgevoerd) | Afwijking of onbekend | Actie en eigenaar | Afgerond als |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| I-18 | PP, Definition of Done per PR: "Alle tests groen …"; "Gereviewd door jou, met het plan of de reden in de beschrijving". BD, AI Development Control Model: "release gaat via pipeline en vierogenprincipe" | Besluit: ruleset, geregistreerd in `review-week-4.md:114-115` (2026-10-20) | Ja | Volgens de registratie: PR verplicht, zeven jobs verplicht, branch bij met `main`, geen force-push | Aanwezig: de registratie; `protected: true` (GitHub). Niet vastgesteld: de werking, de bypass, de goedkeuring | De werking is niet aangetoond (T-18); vier ogen kan niet met één persoon [A] | M: ruleset vastleggen (export of beschrijving). CC: de laatste 20 gemergde PR's naast hun checks leggen; controle die de jobnamen vergelijkt | `docs/reviews/…-branchbescherming.md` met datum, de lijst met verplichte checks gelijk aan `ci.yml`, bypass leeg (of met reden), en de uitkomst van de PR-steekproef |
| I-19 | PP, controles, gefaseerd: format, lint, typecheck en unit (wk 1); secrets- en dependencyscan (1); SAST (2); API- en browseracceptatie (2); a11y (2); negatieve autorisatie (3); containerscan, SBOM, signing (4); "Policy as code in het cluster: Na week 4" | PP: voornemen; per onderdeel een ADR (0008, 0017, 0022, 0023) | Ja | Alles aanwezig: `alles.sh`, gitleaks, Trivy, `pnpm audit`, Semgrep, Cucumber twee keer, axe, images met SBOM en cosign, policy-controller | Uitgevoerd: CI-run 40593673673 groen op `54a21c8` | De index noemt ADR-0023 "voorgesteld", het bestand "besloten" (T-17); de kennisgevercontrole kan stil wegvallen (T-07) | CC | De index gelijk aan de bestanden, bewaakt door een controle; T-07 opgelost |
| I-20 | PP, week 4: "Back-up en herstel van één gemeentedatabase oefenen"; "Omgeving weggooien en opnieuw opbouwen uit de repository; tijd noteren" | PP: voornemen; uitgevoerd en vastgelegd (ADR-0021, LES-0009, LES-0010) | Ja | `oefen-herstel.sh`, `cluster:op` met rooktest en doeltijd | Uitgevoerd in CI; tijden in `review-week-4.md:18,144` en `review-week-5.md` (punt 13) | Het volume van de objectopslag zit niet in de back-up (`review-week-5.md`, punt G, bewust later) | Geen nieuwe | n.v.t. |
| I-21 | PP, eerste CLAUDE.md: "alleen synthetische data en officiele test-BSN's". BD, testdata: "Voor BSN's gebruiken we officieel uitgegeven testnummers" | Later gewijzigd: [Q] V11, synthetische nummers die de elfproef niet halen tot de test-BSN's in het bronregister staan (`testhulp/bsn.testhulp.ts:3-5`) | Ja | Synthetische nummers; geen elfproef in de validatie (`personen/domain/koppelen.ts:8-13`) | Aanwezig | Bron voor de test-BSN's ontbreekt; elfproef niet getoetst | M: B-bron voor de officiële test-BSN's | Bron in het bronregister; testhulp gebruikt de officiële nummers, of een besluit dat de [Q] blijft |
| I-22 | BD, secure software factory: "expand-and-contract voor databasemigraties" | BD: voorstel | Later: geen data die blijft bestaan | Migraties per gemeente, idempotent | Aanwezig en uitgevoerd: `gemeente-scheiding.integratie.test.ts:29-37` | Geen migratie N-1 → N met gegevens (T-10) | CC: test N-1 → N. M: wanneer expand-and-contract een eis wordt | Test N-1 → N met gegevens groen in `omgeving` |
| I-23 | PP, risico's: "Claude Code schrijft meer dan je kunt reviewen: Kleine taken, kleine pull requests; reviewtijd plannen, niet alleen bouwtijd" | PP: beheersmaatregel | Ja | `review-week-5.md`: 44 PR's in vijf dagen, beslispunt 5 (het tempo) | Aanwezig: de reviews per week | Een inhoudelijke achterstand: 3 concepten, 58 golden cases zonder herkomst, flows op voorstel, T-13 | M: tijd voor review plannen; de volgorde staat in het plan (fase 3) | De punten van fase 3 afgerond |

### I.5 Wat de vergelijking oplevert

- **Gewijzigd, en goed vastgelegd [F]:**
  - Testgegevens zonder officiële test-BSN's (I-21, [Q] V11).
  - Alles per PR in plaats van een nachtelijke suite (I-17).
  - Trivy in plaats van Checkov (ADR-0005, aanvulling).
  - OpenTofu pas bij echte hosting (ADR-0005).
  - Interne bronnen naast openbare (ADR-0013; het plan zei nog "alleen openbare bronnen").
- **Afgesproken maar zonder besluit om het uit te stellen:**
  - Mutatietests: de voorwaarde is gehaald (I-09).
  - DAST: "na week 4" is voorbij (I-10).
  - De status van flows en lo-fi (I-03).
- **Afgesproken als bewijsdoel, nu niet aantoonbaar:**
  - Variatie via configuratie bij twee gemeenten, in de keten (I-05, I-06).
  - Herleidbaarheid uit de pipeline (I-13).
- **Vastgelegd, maar de werking niet aangetoond:** de branchbescherming (I-18).
- **Ontbrekende registratie, geen ontbrekende uitvoering:**
  - De cases met "Opgesteld door" leeg (I-02) kunnen wel door een mens zijn opgesteld. Git en de hook wijzen
    die kant op, maar bewijzen het niet.
  - Het ontbreken van een quarantaine (I-14) is geen tekort: de regel in `testen.md` kiest bewust iets anders.
