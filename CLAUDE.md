# Uitvoeringsplatform sociaal domein (PoC)

Proof of concept voor een multi-tenant uitvoeringsplatform voor het sociaal domein.
Eerste domein: Wmo. Alleen synthetische data. Elke gemeente heeft een eigen database.

## Harde regels

- Elke domeinregel verwijst naar een bron in `docs/bronnen/bronregister.md`: een openbare
  bron (`B-NNN`) of interne Centric-documentatie (`I-NNN`) (ADR-0013). Ontbreekt de bron:
  stop en meld het als [Q].
- Interne documenten komen nooit in de repository: geen kopieën, citaten,
  schermafbeeldingen, datamodellen of broncode. Alleen de kennis eruit, in eigen woorden.
  Je krijgt geen interne documenten, tenzij Matthijs er uitdrukkelijk een geeft voor één doel (ADR-0013, aanvulling
  2026-12-24); verder werk je met wat in de repo staat.
- Wat de wet eist, rust altijd op een openbare bron. Een `I-`bron alleen is genoeg voor
  praktijk, randgevallen en productkeuzes, niet voor een wettelijke eis. Spreken bronnen
  elkaar tegen: [Q].
- Verzin geen wet, beleid of domeingedrag.
- Labels in analyses en ADR's: [F] feit met bron, [P] voorstel, [A] aanname, [Q] open vraag.
- Nooit echte persoonsgegevens of klantnamen. Alleen synthetische data en officiele test-BSN's.
- Autorisatie altijd server-side. Elke query draagt tenantcontext; nooit een query zonder
  gemeente.
- Elke raadpleging of wijziging van persoonsgegevens schrijft naar de audittrail.
- Specificaties (`tests/specificaties/`) en golden cases (`docs/context/*/golden-cases/`) schrijf en
  wijzig je zelf; de merge door Matthijs is de goedkeuring. Eén grens (ADR-0006, aanvulling 2026-12-22):
  - Wijzigt of vervalt een bestaand scenario of een bestaande golden case, dan staat dat met de reden
    bovenaan de pull request, onder een eigen kop.
  - Doe dat nooit alleen om een test groen te krijgen. Faalt een specificatie, dan pas je de code aan,
    tenzij het gevraagde gedrag echt anders is of de specificatie aantoonbaar fout.
- Alleen-lezen voor jou: `.claude/settings.json` en `.claude/hooks/` (een hook blokkeert schrijven, maar
  draait niet in een clouddraad; de regel geldt daar net zo goed).
- Geen nieuwe dependency zonder ADR.
- Nooit deployen, `tofu apply` of `kubectl apply` naar iets buiten de lokale omgeving.
- De domeinlaag (`*/domain/`) importeert geen NestJS, React of andere frameworks.

## Werkwijze

Schrijf de tests vóór de code, en werk daarna de documentatie bij.

- Wacht op akkoord op een plan voor een nieuw ADR, een wijziging van een besloten ADR, of een wijziging van datamodel,
  autorisatie, tenantgrens of audit. Werk binnen een besloten ADR mag door.
- Kleine stappen, kleine commits, conventionele commitberichten.
- Een pull request open je als draft. Zet hem op "klaar voor review" als het werk af is en de lichte jobs
  groen zijn; haal `main` daarna niet meer zelf binnen. Op een draft, en op een branch die achterloopt op
  `main`, slaan de zware jobs over (`omgeving`, `omgeving-browser`, `schermenboek`, `cluster`, `images`, `images-van-anderen`); bijwerken met
  `main` start de volle run en hoort bij wie merget. Heb je de zware jobs eerder nodig: het label `volle-run`
  (ADR-0021, aanvulling 2026-12-09, de poort).
- Consequente ontwerpkeuze: ADR in `docs/adr/` (skill `adr`).
- Opgeloste fout die een patroon, aanname of domeinmisverstand blootlegt: lesrecord in
  `docs/lessen/` (skill `lesrecord`). Niet voor tikfouten.
- Klaar is pas klaar als `pnpm controle` groen is. Raakt de wijziging `infra/compose/` of
  `scripts/ci/test-omgeving.sh`, dan ook `pnpm controle:omgeving` (vereist Docker).

## Stack (ADR-0002)

TypeScript, Node.js LTS, pnpm-monorepo, NestJS, Kysely (getypte SQL, ADR-0011),
Zod op elke grens, React met NL Design System, Vitest, Playwright, Serenity/JS.
TypeScript strict; geen `any` zonder reden in een commentaar.

## Commando's

Eén regel per commando. De uitleg (variabelen, randgevallen, wat een controle toetst) staat in het bestand dat erbij
staat. Een bestand in `.claude/rules/` laadt vanzelf als je een bestand opent waar het bij hoort, niet als je alleen
het commando draait: lees het dan eerst.

Lokaal draaien (`.claude/rules/lokaal.md`, `.claude/rules/api-processen.md`):

- `pnpm lokaal`: alles lokaal met één commando, met synthetische demomeldingen en testgebruikers
- `pnpm infra:up` / `pnpm infra:down`: postgres, Keycloak, objectopslag en Mailpit starten en weggooien. `infra:down`
  gooit ook de gegevens weg. Eerst `pnpm infra:down` na een realmwijziging, of als een migratie een oud volume weigert
- `pnpm --filter @uitvoeringsplatform/api migreer`: migraties per gemeente, als beheerrol
- `pnpm --filter @uitvoeringsplatform/api rollen [--voer-uit]`: voegt ontbrekende databaserollen toe aan een gevulde database, vóór de
  migraties. Zonder `--voer-uit` een proef; haalt nooit iets weg
- `pnpm --filter @uitvoeringsplatform/api start`: de API na `pnpm build`. Alle routes staan in `docs/api/routes.md`:
  een nieuwe of gewijzigde route komt daar, niet hier
- `pnpm --filter @uitvoeringsplatform/api kennisgever` en `... ketenverzender`: mail en berichten aan aanbieders; de
  keten is nagebootst, er gaat niets naar buiten
- `pnpm --filter @uitvoeringsplatform/api betaler`: betalingen van Inkomen aanbieden aan een nagebootst financieel systeem (`... financieel-nagebootst`);
  er gaat geen geld ergens heen
- `pnpm --filter @uitvoeringsplatform/api inrichten <gemeente> <bestand.json> [--voer-uit]`: richt een gemeente in uit een bestand
  (voorbeeld: `infra/inrichting/polderveen.json`). Zonder `--voer-uit` een proef; haalt nooit iets weg
- `pnpm --filter @uitvoeringsplatform/api normen <bestand.json> [--voer-uit]`: zet de landelijke bedragen van Inkomen
  (`infra/normen/inkomen.json`) in elke gemeente. Zonder `--voer-uit` een proef; voegt alleen toe
- `pnpm --filter @uitvoeringsplatform/api wijken <gemeente> <adressen.csv> <wijken.csv> <peildatum> [--voer-uit]`: leest de wijken bij de adressen van
  een gemeente in uit het bestand van het CBS (voorbeeld: `infra/wijken/`). Zonder `--voer-uit` een proef; vervangt de vorige tabel
- `pnpm --filter @uitvoeringsplatform/api narekenen`: rekent elke bewaarde berekening van bijzondere bijstand na en meldt verschillen; wijzigt niets
- `pnpm --filter @uitvoeringsplatform/api vernietig <gemeente> [--voer-uit]`: vernietigt zaken. Zonder `--voer-uit` een
  proef, met `--voer-uit` niet terug te draaien. Nooit tegen iets buiten de lokale omgeving
- `pnpm --filter @uitvoeringsplatform/bff start` (`.claude/rules/bff.md`), `... werkplek dev` op `localhost:5173`
  (`.claude/rules/werkplek.md`) en `... portaal dev` op `localhost:5174` (`.claude/rules/portaal.md`)

Lokaal cluster (`.claude/rules/cluster.md`, `infra/k8s/README.md`). Uitsluitend naar de context
`kind-uitvoeringsplatform`, en niet tegelijk met `pnpm lokaal` of `pnpm controle:omgeving`:

- `pnpm cluster:op` / `pnpm cluster:af`: van niets tot werkend platform, en alles weer weg behalve de back-ups
- `pnpm cluster:specificaties`: de specificaties en axe via de browser tegen het cluster
- `pnpm cluster:back-up <gemeente> [bestand]`, `pnpm cluster:herstel <gemeente> <bestand>` en
  `pnpm cluster:oefen-herstel [gemeente]`: de audittrail groeit bij een herstel alleen, en vernietigd blijft vernietigd
- `pnpm cluster:oefen-uitval`: één gemeente valt uit en de andere blijft werken
- `pnpm cluster:vernietig <gemeente> [--voer-uit]`: hetzelfde beheercommando, in het cluster; niet terug te draaien

Controleren en testen (`.claude/rules/testcommandos.md`, `.claude/rules/ci-scripts.md`):

- `pnpm controle`: alle controles die de pipeline ook draait, behalve de omgevingstest; vereist kubectl en de binaries
  van postgres
- `pnpm controle:omgeving`: integratietests, specificaties via API en browser, en axe tegen een wegwerpomgeving
  (Docker)
- `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build`: zonder database. De unittests van iWmo en iJw en de API
  zelf vragen eerst `bash scripts/ci/iwmo-xsd.sh` en `bash scripts/ci/ijw-xsd.sh`
- `pnpm --filter @uitvoeringsplatform/api test:integratie` en `... bff test:integratie`: tegen een draaiende omgeving
- `pnpm schermenboek [<app>/<scherm> ...]`: legt elk scherm vast in `docs/ontwerp/schermen/`. Een PR legt alleen de
  eigen schermen vast
- `tests/scenarios.ts`: elk scenario uit `tests/specificaties/` staat erin, uitgevoerd of uitgesteld met reden
- `scripts/ci/`: de losse controles, de images, SAST en welke job wanneer draait (`wijzigingen.sh`, `poort.mjs`)
- `node scripts/ci/actions-verbruik.mjs`: het verbruik van GitHub Actions, maandelijks naar `docs/reviews/`

## Bekende valkuilen

(Hier komen goedgekeurde lessen uit `docs/lessen/` die nog niet in een test zitten, kort. Lessen die in een test
geborgd zijn, gaan er elk kwartaal weer uit; het record blijft in `docs/lessen/`. Laatste keer: 2026-12-23, #545.)

- Lijn Markdown-tabellen niet uit en draai geen Prettier op `.md` (het staat in `.prettierignore`): een opnieuw
  uitgelijnde tabel laat elke andere PR op hetzelfde bestand botsen (ADR-0019, aanvulling 2026-11-13).
