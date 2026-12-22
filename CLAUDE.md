# Uitvoeringsplatform sociaal domein (PoC)

Proof of concept voor een multi-tenant uitvoeringsplatform voor het sociaal domein.
Eerste domein: Wmo. Alleen synthetische data. Elke gemeente heeft een eigen database.

## Harde regels

- Elke domeinregel verwijst naar een bron in `docs/bronnen/bronregister.md`: een openbare
  bron (`B-NNN`) of interne Centric-documentatie (`I-NNN`) (ADR-0013). Ontbreekt de bron:
  stop en meld het als [Q].
- Interne documenten komen nooit in de repository: geen kopieën, citaten,
  schermafbeeldingen, datamodellen of broncode. Alleen de kennis eruit, in eigen woorden.
  Je krijgt geen interne documenten; je werkt met wat in de repo staat.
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
- `pnpm --filter @uitvoeringsplatform/api start`: de API na `pnpm build`. Alle routes staan in `docs/api/routes.md`:
  een nieuwe of gewijzigde route komt daar, niet hier
- `pnpm --filter @uitvoeringsplatform/api kennisgever` en `... ketenverzender`: mail en berichten aan aanbieders; de
  keten is nagebootst, er gaat niets naar buiten
- `pnpm --filter @uitvoeringsplatform/api vernietig <gemeente> [--voer-uit]`: vernietigt zaken. Zonder `--voer-uit` een
  proef, met `--voer-uit` niet terug te draaien. Nooit tegen iets buiten de lokale omgeving
- `pnpm --filter @uitvoeringsplatform/bff start` (`.claude/rules/bff.md`), `... werkplek dev` op `localhost:5173`
  (`.claude/rules/werkplek.md`) en `... portaal dev` op `localhost:5174` (`.claude/rules/portaal.md`)

Lokaal cluster (`.claude/rules/cluster.md`, `infra/k8s/README.md`). Uitsluitend naar de context
`kind-uitvoeringsplatform`, en niet tegelijk met `pnpm lokaal` of `pnpm controle:omgeving`:

- `pnpm cluster:op` / `pnpm cluster:af`: van niets tot werkend platform, en alles weer weg
- `pnpm cluster:specificaties`: de specificaties en axe via de browser tegen het cluster
- `pnpm cluster:back-up <gemeente> [bestand]`, `pnpm cluster:herstel <gemeente> <bestand>` en
  `pnpm cluster:oefen-herstel [gemeente]`: de audittrail groeit bij een herstel alleen, en vernietigd blijft vernietigd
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

(Hier komen goedgekeurde lessen uit `docs/lessen/`, kort. Lessen die in een test geborgd
zijn, gaan er elk kwartaal weer uit.)

- Dependencies toevoegen met pnpm 12.11.2 zelf, niet via de versiewissel (LES-0002).
- Geef een script geen naam die ook een pnpm- of npm-commando is (`ci`, `install`, ...);
  `pnpm ci` voert het script niet uit (LES-0001; geborgd doordat CI `pnpm controle` aanroept).
- Een groene check bewijst alleen iets over wat hij uitvoert. Wijzigingen in `infra/compose/`
  (ook van Dependabot) pas mergen als de jobs `omgeving` en `omgeving-browser` groen zijn (LES-0003; geborgd in
  `scripts/ci/test-omgeving.sh`).
- Test een securityheader zoals hij uitgerold wordt: de browsertests draaien onder de headers van
  het nginx-template en elke CSP-schending faalt (LES-0006; geborgd in de browserdriver).
- Test een veiligheidscontrole vooral op wat hij moet weigeren, en op wat het commando echt
  gebruikt: `kubectl --context X` gaat naar het cluster van die context, niet naar een cluster dat
  ook X heet (LES-0007; geborgd in `scripts/ci/test-contextcontrole.sh`).
- Loop bij een uitrol in een nieuwe vorm (achter een proxy, in een cluster) de [A]'s van het
  dreigingsmodel na. Vertrouw een proxy op het aantal hops, niet op een adresbereik: in kind ziet
  nginx verkeer van buiten als een pod-adres (LES-0008; geborgd in de unittests van de BFF en
  `scripts/cluster/controleer-inloglimiet.sh`).
- Een harde regel over de audittrail geldt voor elk pad naar de gegevens, ook voor beheerscripts;
  toets een herstel op "de audit is alleen gegroeid" (LES-0009; geborgd in
  `scripts/cluster/oefen-herstel.sh`).
- Een langlopend proces luistert op `error` van elke pool, socket of transport: een verbinding die wegvalt is
  normaal, en zonder luisteraar stopt het hele proces (LES-0012; geborgd in de unittest van `maakPool`).
- Een back-up bevat ook het schema; het herstel zet hem terug en migreert daarna. Een migratie moet daarom ook slagen
  op een database die net uit een back-up is teruggezet, neemt geen eigen transactie, en slaagt ook op een schema dat
  al nieuw is. Een herstel dat auditregels van na de back-up bewaart, faalt als een latere migratie `audit` veranderde
  (een check, een kolom); toets zo'n migratie met een herstel uit een back-up van daarvóór (LES-0014; geborgd in
  `scripts/ci/test-herstel-schema.sh`, ook voor een back-up van vóór 0006).
- Playwright zet de back/forward-cache (bfcache) van Chromium standaard uit, en de headless shell kent hem niet.
  Een toets van wat Terug na uitloggen laat zien, start de volledige Chromium zonder
  `--disable-back-forward-cache`. Een scherm met persoonsgegevens krijgt `no-store`, niet `no-cache` (#212,
  dreigingsmodel `verslag.md` VS8; geborgd in `tests/veiligheid/terug-na-uitloggen.ts`).
- Lijn Markdown-tabellen niet uit en draai geen Prettier op `.md` (het staat in `.prettierignore`): een opnieuw
  uitgelijnde tabel laat elke andere PR op hetzelfde bestand botsen (ADR-0019, aanvulling 2026-11-13).
- Een unieke sleutel houdt de gegevens juist, maar geeft bij twee verzoeken tegelijk een 500 zonder auditregel.
  Een schrijvende use case op een melding neemt eerst de lock (`vergrendelMelding`) en toetst daarna; test
  gelijktijdigheid met twee echte transacties en `pg_blocking_pids`, niet met `pg_sleep` (LES-0015, ADR-0033;
  geborgd in de `*-gelijktijdig`-tests en de geheugenopslag, die schrijven zonder lock weigert).
- Een wachttijd in een driver past binnen de time-out van de stap, en een gedeelde limiet groeit mee met elk scenario
  dat naar de browser gaat. Leid de time-out van een stap via de browser af van de langste wachttijd op de
  inloglimiet, niet van het aantal scenario's van nu (LES-0016; geborgd doordat `tests/stappen/serenity.ts`
  `LANGSTE_WACHT_OP_INLOGLIMIET_MS` uit de browserdriver optelt bij de time-out).
- Een teken dat ontbreekt in de uitvoer van `ls`, bewijst niet dat het ding ontbreekt: macOS toont bij extended
  attributes alleen de `@` en verbergt dan de `+` van een ACL, en een map krijgt daar vanzelf
  `com.apple.provenance`. Lees een ACL apart (`ls -lde`), en toets een veiligheidscontrole op het platform waar hij
  draait (LES-0017; geborgd in `scripts/ci/test-back-upmap.sh`).
