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
- Alleen-lezen voor jou (een hook blokkeert schrijven):
  - `tests/specificaties/`
  - `docs/context/*/golden-cases/`
  - `.claude/settings.json` en `.claude/hooks/`
    Faalt een specificatie, dan pas je de code aan, nooit de specificatie. Denk je dat de
    specificatie fout is: stop en leg het voor.
- Geen nieuwe dependency zonder ADR.
- Nooit deployen, `tofu apply` of `kubectl apply` naar iets buiten de lokale omgeving.
- De domeinlaag (`*/domain/`) importeert geen NestJS, React of andere frameworks.

## Werkwijze

Verkennen -> plan -> tests eerst -> bouwen -> verifieren -> documenteren.

- Bij alles wat een ADR raakt: eerst een plan, wachten op akkoord.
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

- `pnpm infra:up` / `pnpm infra:down`: lokale omgeving starten en weggooien: postgres, Keycloak,
  de objectopslag (SeaweedFS, ADR-0030; S3 op `127.0.0.1:8333`, per gemeente een bucket met Object
  Lock; vereist `OBJECTOPSLAG_BEHEER_PASSWORD` en `OBJECTOPSLAG_APP_<NAAM>_PASSWORD` in `.env`) en
  Mailpit (ADR-0031; vangt alle mail op en stuurt niets door: SMTP op `127.0.0.1:1025`, de mail in de
  browser op `http://127.0.0.1:8025`). Postgres maakt bij een leeg volume per gemeente ook de rol
  `kennisgever_<gemeente>` (`KENNISGEVER_<NAAM>_PASSWORD` in `.env`) en `teambeheer_<gemeente>` voor de beheerroutes
  (`TEAMBEHEER_<NAAM>_PASSWORD`, ADR-0035) en `ketenverzender_<gemeente>` voor de uitgaande wachtrij
  (`KETENVERZENDER_<NAAM>_PASSWORD`, ADR-0038) en `vernietiger_<gemeente>` voor het beheercommando dat vernietigt
  (`VERNIETIGER_<NAAM>_PASSWORD`, ADR-0041; niet voor de API); een volume van daarvoor eerst
  weggooien met `pnpm infra:down`, anders weigert migratie 0017, 0027, 0032, 0033, 0034, 0036, 0038 of 0039. Hetzelfde voor een volume met personen van vóór de
  elfproef (een BSN dat haar niet haalt): anders weigert migratie 0022
- `pnpm lokaal`: alles lokaal met één commando (`scripts/lokaal.sh`). Maakt zo nodig `.env`
  met willekeurige wachtwoorden (en vult een bestaande `.env` aan met wat ontbreekt), start de infra, migreert, laadt synthetische demomeldingen
  (`DEMO-*`, zonder persoonsgegevens) en geeft het standaardteam, waar portaalmeldingen terechtkomen, per gemeente een
  teamleider en een verdeelregel (Vlietdorp: Tara, op wijk, met Fatima en Daan als consulent; Heuvelstad: Hanna, op caseload
  met Iris), zet Joost (teamleider), Jasmijn en Jelle (Vlietdorp) en Jorien (Heuvelstad) in Team Jeugd (R-041 van jeugd; Jamila is de jeugdbesluitvormer van Vlietdorp, zonder team, R-043 van jeugd), zet de testmedewerkers met hun synthetische naam uit de realm in `medewerker` (ADR-0034), zet per start een vers secret voor de clients `werkplek` en
  `portaal` en een vers wachtwoord per testgebruiker in Keycloak (alleen in het geheugen en in de
  terminal; ook voor de testbeheerders `bram` (Vlietdorp) en `lotte` (Heuvelstad), met alleen de rol `beheerder`,
  ADR-0035), en start API, BFF en werkplek (5173), en de BFF van het portaal (3002) en het portaal
  (5174, ADR-0026), en de kennisgever (elke 10 seconden; de mail in Mailpit op `http://127.0.0.1:8025`,
  ADR-0031) en de ketenverzender (elke 10 seconden, met de nagebootste keten; ADR-0038). Meldt aan het eind als de teamwerkvoorraad gegroeid is (meldingen uit het portaal aan niemand
  toegewezen, teams uit oude testruns; gooit niets weg, #275). Vereist Docker, jq, openssl en de poorten 3000, 3001,
  3002, 5173 en 5174. Een demo met alle
  schermen van werkplek en portaal: `docs/demo/werkplek-en-portaal.md`
- `pnpm cluster:op`: lokaal kind-cluster van niets tot werkend platform (ADR-0021, ADR-0022,
  ADR-0023): registry, images bouwen, SBOM en scan, CA en certificaten, wegwerpsecrets, Flux
  vanaf een OCI-artefact van `infra/` in twee delen (eerst het fundament met Keycloak), keyless
  ondertekenen met een eigen Fulcio en TSA en de bouwidentiteit uit de realm `bouw` (niets naar
  buiten), dan de apps, en een rooktest die via de werkplek inlogt als `fatima` en via het portaal
  als `kees` (ADR-0026), en als `kees` met een eigen adres meldt tot de kennisgeving in Mailpit staat
  (ADR-0031), en toetst dat de ketenverzender een verse hartslag heeft en dat de laatste rondes slaagden (ADR-0038); meldt de tijd tegen de doeltijd van 15 minuten. De handtekening van SeaweedFS (publieke
  Sigstore) controleert de job `images-van-anderen` van `ci.yml`; `cluster:op` alleen met `CONTROLEER_SEAWEEDFS=ja`
  (ADR-0023, aanvulling 2026-11-13). Daarna
  `https://localhost:5173` (werkplek) en `https://localhost:5174` (portaal); wachtwoorden van de
  testgebruikers alleen in de terminal. Vereist Docker, kind v0.33.0, flux v2.9.6, cosign v3.1.3,
  kubectl, jq, openssl, curl en de poorten 3004, 5001, 5173, 5174, 5555 en 8443 (dus niet
  tegelijk met `pnpm lokaal` of `pnpm controle:omgeving`).
  Uitsluitend naar de context `kind-uitvoeringsplatform`. Zie `infra/k8s/README.md`
- `pnpm cluster:af`: gooit cluster, registry, Fulcio, TSA en de map met sleutels en certificaten weg
- `pnpm cluster:back-up <gemeente> [bestand]` en `pnpm cluster:herstel <gemeente> <bestand>`:
  `pg_dump` met `--inserts` van één gemeentedatabase in het cluster, als beheerrol; beide schrijven
  een auditregel. De stand van de back-up (de laatste migratie) staat in de uitvoer en in de auditregel.
  Herstel via herstel-cli in een kortlevende pod met het image van de API, als beheerrol, in één transactie:
  eerst de gegevens uit de back-up terugzetten, dan de migraties die de back-up nog niet had, en de audittrail
  groeit alleen (regels van na de back-up blijven; afwijkende regels worden gemeld, en ook wie na de back-up de
  voorkeur voor de kennisgeving veranderde, met alleen het persoons-ID en een auditregel per getoonde persoon, KG9). Een back-up met `COPY` (van
  vóór `--inserts`) wordt geweigerd; maak dan eerst een nieuwe. "database bezet" (`55P03`): niets veranderd,
  later opnieuw. De reeksen van het toewijzingsnummer en de berichtidentificatie gaan bij een herstel nooit terug (een
  nummer dat de aanbieder al kreeg, komt niet opnieuw; `herstel.sh` meldt het, ADR-0038). Vernietigd blijft vernietigd: de oordelen, de verklaringen van vernietiging en de lijst van objecten die nog weg moeten blijven zoals vóór het herstel, en een zaak met een verklaring die de back-up terugbrengt gaat in dezelfde transactie opnieuw weg, met een auditregel `opnieuw vernietigen na herstel` (R-036, ADR-0041 optie 5A; `test-herstel-schema.sh`, geval 7). Een kapotte back-up of een back-up van een andere gemeente (ook zonder grants) verandert niets. De map voor de back-up moet van jou zijn en hoogstens 700; een ruimere map wordt
  geweigerd (dreigingsmodel `verslag.md` I7, VS3). `pnpm cluster:oefen-herstel [gemeente]` oefent dat met een merkteken en
  controleert ook de audit en dat de andere gemeenten ongemoeid blijven, en dat een document met een echt
  object na het herstel terug en op te halen is (herstel zet alleen de database terug, ADR-0030)
- `pnpm cluster:vernietig <gemeente> [--voer-uit] [--zaak=<nummer> ...]`: het beheercommando dat vernietigt in het
  cluster (R-036, ADR-0041 optie 6A; `scripts/cluster/vernietig.sh`): een kortlevende pod met het image van de API op
  digest, met alleen het wachtwoord van `vernietiger_<gemeente>` van die gemeente en, alleen met `--voer-uit`, de
  sleutel beheer van de objectopslag; het netwerkbeleid laat hem alleen bij postgres en de objectopslag. Zonder
  `--voer-uit` een proef. Geen CronJob: een mens start het. Niet terug te draaien; uitsluitend naar de context
  `kind-uitvoeringsplatform`. `pnpm cluster:oefen-herstel` vernietigt zo een zaak die de oefening zelf maakt en toetst
  dat het herstel haar niet terugbrengt
- `pnpm cluster:specificaties`: na `cluster:op` de specificaties via de browser tegen de werkplek en
  het portaal in het cluster (achter nginx, https; een inwoner via het portaal; zonder de scenario's in
  `ALLEEN_VIA_DE_API`; met `SCENARIOS=cluster` alleen de selectie `IN_HET_CLUSTER`, zoals de CI-job `cluster` op een
  PR die `infra/` en `scripts/cluster/` niet raakt en op main; alles met het label `cluster`, wekelijks en handmatig,
  ADR-0021, aanvulling 2026-12-12), en axe tegen de werkplek en tegen het portaal (telefoon en laptop), en
  `terug-na-uitloggen` achter het echte nginx (VS8), en `vol-verslag`: Fatima slaat zeven onderwerpen van 10.000
  tekens op en de grootste body die Zod doorlaat komt door nginx tot de API (dreigingsmodel `verslag.md` D2, #258).
  Testgegevens via `kubectl port-forward` naar postgres; zet daarna verse wachtwoorden voor de
  testgebruikers (op het scherm). Vereist `pnpm install` en `127.0.0.1 keycloak.localhost` in
  `/etc/hosts`; een minuut tussen twee runs (inloglimiet van de BFF, M4)
- `bash scripts/cluster/controleer-afscherming.sh`: in een draaiend cluster: postgres weigert
  verbindingen zonder TLS, de objectopslag spreekt https en weigert zonder sleutel en alleen de API komt
  erbij, op 8443 (ADR-0030), de NetworkPolicies laten alleen de bedoelde verbindingen door (elke app
  alleen naar de eigen BFF, en alleen die app bij die BFF; alleen de kennisgever bij Mailpit, en de
  kennisgever alleen naar postgres en Mailpit; de ketenverzender alleen naar postgres, ADR-0038; de pod die vernietigt alleen naar postgres en de objectopslag, met alleen de eigen geheimen, ADR-0041), Mailpit spreekt SMTP alleen met TLS (ADR-0031), Pod
  Security weigert een pod met `--privileged`, de images zijn ondertekend door de bouwidentiteit,
  `cosign verify` weigert een andere identiteit of uitgever, en de policy-controller laat alleen
  eigen images met een attestatie van de bouwidentiteit en Keycloak, postgres, de objectopslag en Mailpit
  op hun digest toe (ADR-0023; negen gevallen met `kubectl run --dry-run=server`)
- `bash scripts/cluster/maak-policy-controller.sh`: maakt `infra/k8s/base/beleid/policy-controller.yaml`
  opnieuw uit de Helm-chart van de Sigstore policy-controller (chart op checksum, helm in een
  container); bij een nieuwe versie checksums ophogen, draaien en de diff nakijken. Dependabot
  kent dit bestand niet (ADR-0023). Vereist Docker, curl en node
- `bash scripts/cluster/controleer-inloglimiet.sh`: in een draaiend cluster: de inloglimiet van de BFF
  van werkplek en portaal telt achter nginx het adres dat nginx doorgeeft, niet een vervalste
  `X-Forwarded-For` (dreigingsmodel D1, LES-0008); gebruikt de inloglimiet van die minuut op
- `bash scripts/ci/test-controles.sh`: test elke controle uit `pnpm controle` (lockfile, realms, images,
  pods, curl, scenario's) op een synthetische opstelling met precies één fout; de controle moet
  dan falen, met de juiste melding (LES-0003, LES-0007). Elke controle leest daarvoor
  `CONTROLE_ROOT`; in `pnpm controle`, vereist kubectl
- `node scripts/ci/controleer-feestdagentabel.mjs`: dekt de feestdagentabel (`feestdagen.md` en `feestdagen.ts`) nog
  minstens acht weken, en is er geen jaar uit gehaald (ADR-0015, aanvulling 2026-12-22, #505; in `pnpm controle`)? Raakt
  ze op, dan kan niemand meer melden, aanvragen of een besluit bekendmaken. De workflow `feestdagentabel` kijkt elke
  maandag en maakt vanaf 26 weken vooraf één issue (`scripts/ci/issue-feestdagentabel.sh`). Vereist node
- `bash scripts/ci/test-contextcontrole.sh`: test met nep-kubeconfigs dat de clusterscripts alleen de
  context `kind-uitvoeringsplatform` naar `https://127.0.0.1:<poort>` toelaten, zonder proxy
  (LES-0007; in `pnpm controle`, vereist kubectl)
- `bash scripts/ci/test-netwerkcontroles.sh`: test de NetworkPolicy-controles van `controleer-afscherming.sh`
  (`scripts/cluster/netwerkcontroles.sh`) met een nep-`kubectl`: open waar dicht moet, dicht waar open moet
  en een exec die mislukt laten hem falen; de controles lopen tegelijk, hoogstens één exec per bron-pod, en
  de uitkomsten komen in de vaste volgorde. Ook de uitkomst van de herstelpod (`herstelpod_uitkomst`): een doel dat
  open blijft of een pod zonder uitkomst faalt, en zonder uitkomst staat erbij wat kubectl en de pod zeiden
  (LES-0007; in `pnpm controle`, vereist node)
- `node scripts/ci/test-herstel-sonde.mjs`: test de sonde van de herstelpod uit `controleer-afscherming.sh`
  (`scripts/cluster/herstel-sonde.mjs`) tegen poorten op 127.0.0.1: ze herhaalt de ronde tot het netwerkbeleid van de
  verse pod actief is (na tien seconden geen nieuwe ronde meer; klaar na hoogstens ongeveer veertien), en meldt een
  doel dat open blijft, zodat de controle dan faalt (ADR-0021, aanvulling 2026-12-02; in `pnpm controle`, vereist node)
- `bash scripts/ci/cluster.sh`: de CI-job `cluster`: `cluster:op`, `controleer-afscherming.sh`,
  `cluster:specificaties`, `controleer-inloglimiet.sh`, `cluster:oefen-herstel` en `cluster:af`; in CI met
  `scripts/ci/cluster-tools.sh` (kind, flux, cosign, kubectl als release-binary met vaste checksum).
  Op een PR draait de job alleen als `scripts/ci/cluster-nodig.sh` `ja` zegt of met het label
  `cluster`; op main als de PR hem oversloeg (niet na een push met alleen documentatie), en in de wekelijkse schedule en handmatig altijd (ADR-0021; getest in
  `scripts/ci/test-cluster-nodig.sh`, in `pnpm controle`)
- `bash scripts/ci/wijzigingen.sh`: de job `wijzigingen` van `ci.yml`: zegt per job `ja` of `nee`; elke job draait
  tenzij hij `nee` krijgt, en ook als `wijzigingen` faalt. Op een PR naar de paden (`cluster`: `cluster-nodig.sh`;
  `omgeving`, `omgeving-browser`, `schermenboek` en `images`: `zware-jobs-nodig.sh`, alleen `nee` als elk pad onder `docs/` valt of een `.md` in de root
  is; `images-van-anderen`: `images-van-anderen-nodig.sh`); `controles` en de scans draaien daar altijd. Daarna de poort
  (`scripts/ci/poort.mjs`): de zware jobs (`images`, `cluster`, `images-van-anderen`, `omgeving`, `omgeving-browser`, `schermenboek`) slaan over zolang de
  PR niet gemerged kan worden: een draft, of achter op main (live uit de API; bij twijfel open). Met het label
  `volle-run` draaien ze wel; `ci.yml` start ook op `ready_for_review`. Op main slaat
  een job over als hij op de PR al groen was op precies dezelfde inhoud (`scripts/ci/al-groen.mjs`: een merge van een
  bijgewerkte PR, dezelfde tree als de PR-head, de laatste uitslag van die job geslaagd en jonger dan 24 uur; een
  squash, een directe push of een API die niet antwoordt: alles draait); raakt de push alleen documentatie (de paden
  tussen `VOOR` en `SHA`, dezelfde regel als `zware-jobs-nodig.sh`), dan slaan `omgeving`, `omgeving-browser`, `schermenboek`, `images` en `cluster` ook
  over (aanvulling 2026-12-10). In de dagelijkse schedule (dinsdag tot en
  met zondag) alleen `kwetsbaarheden` en `images`; maandag en handmatig alles. Een nieuwe job in `ci.yml` krijgt
  dezelfde `needs` en `if`, een output en een regel in `JOBS`; de test bewaakt dat, en de cron. Geeft ook
  `cluster_scenarios` (`cluster` of `alle`): welke scenario's de job `cluster` draait. Leest `GEBEURTENIS`,
  `BASE`, `HEAD`, `PR`, `REF`, `SHA`, `VOOR`, `SCHEMA` en `GH_TOKEN` (ADR-0021, aanvullingen 2026-12-08, 2026-12-09, 2026-12-10, 2026-12-12 en 2026-12-21;
  getest in `scripts/ci/test-wijzigingen.sh`, `test-al-groen.sh`, `test-poort.sh` en `test-zware-jobs-nodig.sh`, in
  `pnpm controle`; vereist git, node en `gh`)
- `node scripts/ci/actions-verbruik.mjs [--van JJJJ-MM-DD] [--tot JJJJ-MM-DD]`: het verbruik van GitHub Actions over
  een periode (standaard de laatste 30 dagen) als Markdown: per workflow, gebeurtenis en job de runs, minuten en
  kosten, de afgebroken en mislukte runs, en de maten uit `docs/github-actions-kostenplan.md` (hoofdstuk 7). Rekent
  de minuten na uit de jobs (per job naar boven afgerond); de factuur is leidend. Maandelijks, de uitkomst in
  `docs/reviews/` met de datum in de naam. Met `--bewaar <map>` en `--gegevens <map>` opnieuw rekenen zonder op te halen. Vereist een
  ingelogde `gh`; duurt enkele minuten (getest in `scripts/ci/test-actions-verbruik.mjs`, in `pnpm controle`)
- `pnpm controle`: alle controles die de pipeline ook draait, behalve de omgevingstest; vereist kubectl en de
  binaries van postgres (`initdb`, `pg_ctl`, `psql`, `pg_dump`, `pg_restore`; voor `scripts/ci/test-herstel-audit.sh`)
- `pnpm controle:omgeving`: start postgres en Keycloak met wegwerpwachtwoorden, controleert
  gezondheid en de scheiding tussen gemeenten, draait de migraties en de integratietests van de
  API, start de gebouwde API en voert de specificaties uit (Cucumber en Serenity/JS,
  ADR-0016; met de gebouwde kennisgever ernaast, elke seconde een ronde, voor de mail in Mailpit, en daarna geen adres
  in zijn log; en met de gebouwde ketenverzender ernaast, elke seconde een ronde, voor de toewijzing naar de aanbieder,
  en daarna geen BSN en geen mislukte ronde in zijn log; ook naast de run via de browser; de scenario's over vernietigen starten het gebouwde commando dat vernietigt, met `--voer-uit` en altijd met `--zaak` voor hun eigen zaken, ADR-0041), zet per realm een wegwerpsecret voor de clients `werkplek` en `portaal` en start de
  BFF (ADR-0018), voert de specificaties nog eens uit via de werkplek en het portaal in Chromium onder de
  securityheaders van nginx (browserdriver; elke CSP-schending faalt, LES-0006;
  ADR-0006), controleert de toegankelijkheid van de werkplek met axe (WCAG A en AA; met de ketenverzender ernaast, voor de taak retourbericht), start de gebouwde
  kennisgever (een ronde per gemeente, netjes stoppen, geen adres in de log; ADR-0031) en de gebouwde ketenverzender
  (een ronde per gemeente, de probe, netjes stoppen, geen BSN in de log; ADR-0038), start de BFF
  van het portaal en het portaal en controleert dat met axe op elk scherm, op telefoon- en
  laptopformaat, zonder horizontaal scrollen (ADR-0026), toetst Terug na uitloggen in werkplek en portaal
  (`terug-na-uitloggen`, VS8), en ruimt op (vereist
  Docker, jq, `pnpm install` en de poorten 5173 en 5174 vrij). In CI twee jobs, elk met een eigen omgeving
  (`OMGEVING_DEEL`, ADR-0021, aanvulling 2026-12-21): `omgeving` draait alles behalve de specificaties via de browser
  (`basis`), `omgeving-browser` zet de omgeving op en draait alleen de specificaties via de browser (`browser`); zonder
  `OMGEVING_DEEL` alles, een andere waarde faalt. Niet tegelijk in één omgeving: testgebruikers en inloglimiet zijn
  gedeeld (LES-0011, LES-0016)
- `pnpm --filter @uitvoeringsplatform/acceptatietests terug-na-uitloggen`: Kees in het portaal en Fatima in de
  werkplek loggen uit en gaan Terug; de HTML moet `Cache-Control: no-store` hebben en daarna staan er geen
  gegevens en geen knop Uitloggen meer (dreigingsmodel `verslag.md` I5, VS8). In de volledige Chromium
  (`channel: 'chromium'`) met de bfcache aan. Vereist een draaiende werkplek en portaal (`WERKPLEK_URL`,
  `PORTAAL_URL`); draait in `pnpm controle:omgeving` en `pnpm cluster:specificaties`
- `BROWSER_SPOREN=<map>` bij de specificaties via de browser, bij axe en bij `terug-na-uitloggen`: bij een fout een
  Playwright-trace (zip) en een schermafdruk per pagina in die map; in CI een artefact als de job
  `omgeving`, `omgeving-browser` of `cluster` faalt
- `pnpm schermenboek`: bouwt werkplek en portaal en het overzicht van de bouwstenen (`packages/design-system/overzicht/`,
  met de vite van de werkplek; app `bouwstenen`), start ze in `vite preview` op een vrije poort (naast `pnpm lokaal`)
  met een nagebootste BFF (`page.route`) en legt elk scherm in elke toestand vast in `docs/ontwerp/schermen/`
  (`<app>/<scherm>--<toestand>[--<formaat>].png`, met een gegenereerde `README.md`; wat er niet meer is, gaat weg).
  Per scherm een bestand in `tests/schermenboek/<app>/`; werkplek en portaal lezen de voorbeelden van hun
  componenttests (`apps/<app>/src/voorbeelden/`). Faalt op een schending van de CSP, een verzoek zonder nagebootst
  antwoord of een BSN op het scherm. Geen database, Keycloak of Docker, en geen vergelijking op pixels. Met
  `--controle` alles openen en niets schrijven; zo draait het in de CI-job `schermenboek` (#266; een eigen job sinds 2026-12-12, ADR-0021). `SCHERMENBOEK_CHROMIUM=<pad>`
  voor een andere Chromium dan die van Playwright. Met `pnpm schermenboek <app>/<scherm> ...` (of `<app>`) alleen
  die schermen; de rest blijft staan. Het lettertype verschilt per machine: een PR legt alleen de eigen schermen
  vast, alle schermen alleen als de kop of een gedeelde bouwsteen verandert, en dan op Linux met de Chromium van
  Playwright (zoals in de cloudomgeving), waar de afbeeldingen in de repo vandaan komen. Vraagt Node 22.15 of nieuwer
  (de ingang `tests/schermenboek/start.mjs` toetst dat en laadt de TypeScript zelf)
- `tests/scenarios.ts`: elk scenario uit `tests/specificaties/` staat erin, uitgevoerd of
  uitgesteld met reden; `pnpm controle` bewaakt dat. `ALLEEN_VIA_DE_API` noemt uitgevoerde
  scenario's die de browserrun overslaat, elk met reden (ADR-0006). `IN_HET_CLUSTER` noemt de scenario's die de
  job `cluster` op een PR draait: per specificatie met een scenario via de browser minstens één en hoogstens twee
  (ADR-0006, aanvulling 2026-12-12); een nieuwe specificatie krijgt er dus een regel
- `pnpm test`: alle unittests (zonder database)
- `pnpm --filter @uitvoeringsplatform/api migreer`: migraties per gemeente als beheerrol
  (ADR-0012); leest `.env` (`DB_HOST`, `DB_PORT`, `GEMEENTEN`, `APP_<NAAM>_PASSWORD`,
  `POSTGRES_ADMIN_USER`, `POSTGRES_ADMIN_PASSWORD`); richt daarna per gemeente een bucket in met
  versiebeheer en Object Lock, met de sleutel beheer (`OBJECTOPSLAG_URL`, `OBJECTOPSLAG_BEHEER_PASSWORD`,
  ADR-0030)
- `pnpm --filter @uitvoeringsplatform/api test:integratie`: integratietests tegen een
  draaiende database en Keycloak, met dezelfde variabelen plus `KEYCLOAK_URL`,
  `API_AUDIENCE`, `KEYCLOAK_ADMIN_USER`, `KEYCLOAK_ADMIN_PASSWORD` en `OBJECTOPSLAG_APP_<NAAM>_PASSWORD`
  in de omgeving, en voor de kennisgever `KENNISGEVER_<NAAM>_PASSWORD`, `SMTP_HOST`, `SMTP_PORT` en
  `MAILPIT_URL` (de HTTP-API van Mailpit); vereist de testclient
- `pnpm --filter @uitvoeringsplatform/api kennisgever`: de kennisgever na `pnpm build` (ADR-0031): elke
  `KENNISGEVER_INTERVAL_SECONDEN` (standaard 60) per gemeente de berichten die aan de beurt zijn, als de rol
  `kennisgever_<gemeente>` (`KENNISGEVER_<NAAM>_PASSWORD`); mail via `SMTP_HOST` en `SMTP_PORT`, met TLS tenzij
  `SMTP_TLS=nee`; de link naar het bericht zelf uit `PORTAAL_URL`, en vanaf 2027-01-01 per soort bericht wat het is, wat het betekent en de termijn (Awb 2:10 lid 2; migratie 0024, en 0025 voor het bericht bij het verslag); optioneel `MAIL_AFZENDER`. Stopt netjes bij SIGTERM. In het
  cluster een eigen Deployment met het image van de API, met `KENNISGEVER_HARTSLAG` en een exec-probe
  (`dist/kennisgever/probe.js`) op die hartslag (ADR-0031, aanvulling 2026-12-05). Ook de berichten van Jeugd: vlak voor elke poging toetst ze
  het gezag opnieuw, dus ze start niet zonder `GEZAGSBRON=nagebootst`; de mail noemt het kind, het nummer en Jeugd niet (ADR-0031, aanvulling
  2026-12-22)
- `pnpm --filter @uitvoeringsplatform/api ketenverzender`: de ketenverzender na `pnpm build` (ADR-0038, optie 4A): elke
  `KETENVERZENDER_INTERVAL_SECONDEN` (standaard 60) per gemeente de berichten uit de uitgaande wachtrij aanbieden en de
  retourberichten verwerken, als de rol `ketenverzender_<gemeente>` (`KETENVERZENDER_<NAAM>_PASSWORD`). De keten is
  nagebootst in het proces zelf (optie 5A): er gaat niets naar buiten. Zonder aanwijzing neemt ze elk geldig bericht aan
  en keurt ze het goed; een rij in `nagebootste_keten_aanwijzing` (alleen de beheerrol schrijft; migratie 0033) laat ze
  de berichten van één aanvraag `afkeuren`, `geen antwoord` geven of een `transportfout` geven. Na een transportfout
  opnieuw na `KETENVERZENDER_OPNIEUW_NA_SECONDEN` (standaard 300). Elke poging en elk retourbericht een rij en een
  auditregel met de actor `ketenverzender` en het doel `levering door aanbieder`. Keurt de aanbieder af, of blijft het
  retourbericht uit tot na de retourtermijn (drie werkdagen na de dag van verzenden, R-032), dan maakt de verzender een
  taak `retourbericht` bij de melding, hoogstens één per bericht (migratie 0034). Is een bericht na die termijn, gerekend
  vanaf zijn dagtekening, nog door geen keten aangenomen (alleen transportfouten), dan een taak met de aanleiding
  `niet verzonden` (migratie 0042); opnieuw versturen kan vanuit die taak niet (409), afhandelen met een reden wel. Leest de XSD's bij de start (eerst
  `bash scripts/ci/iwmo-xsd.sh` en `bash scripts/ci/ijw-xsd.sh`). Verzendt ook de toewijzingen van Jeugd (JW301, R-044 en R-045 van
  jeugd, ADR-0044; eigen wachtrij, migratie 0052, doel `jeugdhulp laten leveren`): vlak voor elke poging toetst ze het gezag opnieuw,
  dus ze start niet zonder `GEZAGSBRON=nagebootst`; mag het niet, dan blijft het bericht liggen met een taak die de reden noemt. Stopt netjes bij SIGTERM; optioneel `KETENVERZENDER_HARTSLAG` met de probe
  `dist/ketenverzender/probe.js`. In het cluster een eigen Deployment met het image van de API, alleen naar postgres
  (ADR-0038, aanvulling C7)
- `pnpm --filter @uitvoeringsplatform/api vernietig <gemeente> [--voer-uit] [--zaak=<nummer> ...]`: het beheercommando
  dat vernietigt, na `pnpm build` (R-036, ADR-0041; geen route, geen Deployment): voor één gemeente, als de rol
  `vernietiger_<gemeente>` (alleen `VERNIETIGER_<NAAM>_PASSWORD` van die gemeente; migratie 0039 geeft de rol het recht
  om de rijen van een zaak te verwijderen en alleen de kolommen te lezen die ze nodig heeft). Zonder `--voer-uit` een
  proef: ze verandert niets en schrijft per bekeken zaak een auditregel `raadplegen`. Per zaak een transactie: eerst
  de lock, dan opnieuw toetsen op de echte klok (op de lijst, akkoord, akkoord niet vervallen), dan de verklaring, de
  auditregel `vernietigen` (actortype `beheer`, doel `bewaartermijn bewaken`), de sleutels van de objecten in
  `te_vernietigen_object` en het verwijderen; de persoon gaat mee als niets meer naar hem wijst. Anders een auditregel
  `vernietigen geweigerd` (de reden in de uitvoer) of `vernietigen bezet`. Hoogstens 500 zaken per run; de uitvoer telt
  en noemt nummers van zaken, geen namen. Een fout in de opdracht of een onbekende gemeente: exit 2, niets gedaan.
  Daarna de objectopslag (optie 4A): van elke verklaring zonder het tijdstip "objecten verwijderd" elke versie en elke
  delete-marker van elk object, met de sleutel beheer (`OBJECTOPSLAG_URL`, `OBJECTOPSLAG_BEHEER_PASSWORD`; met
  `--voer-uit` zonder die sleutel exit 2 en niets gedaan), dan het tijdstip en een auditregel `objecten vernietigen`;
  blijft er een object staan, dan exit 1 en maakt een volgende run het af (ADR-0030, aanvulling 2026-12-21). Nooit
  tegen iets buiten de lokale omgeving
- `bash scripts/ci/testclient.sh`: zet de testclient (wachtwoordgrant, alleen voor tests) in elke
  realm van een draaiende Keycloak; staat bewust niet in de realm-export (dreigingsmodel M2).
  Leest `KEYCLOAK_URL`, `KEYCLOAK_ADMIN_USER`, `KEYCLOAK_ADMIN_PASSWORD` en `GEMEENTEN`
- `pnpm lint` / `pnpm typecheck` / `pnpm build`: lint (root, één config), typecheck en build
  van alle pakketten
- `pnpm --filter @uitvoeringsplatform/api start`: API na `pnpm build`, op
  `127.0.0.1:3000` (`HOST`, `PORT`); elke databaseverbinding krijgt `lock_timeout` (`DB_LOCK_TIMEOUT_MS`,
  standaard 5000, ook voor `migreer`); wacht een verzoek te lang op een lock, dan 503 met `Retry-After: 2` en een
  auditregel `<handeling> bezet` (ADR-0033, aanvulling 2026-11-14); `GET /health` geeft 200 zonder token (liveness, zonder
  database), `GET /gereed` zonder token 200 als de database van elke gemeente antwoordt en anders 503, met alleen de status
  (readiness, ADR-0014, aanvulling 2026-12-05); elke andere route
  vereist een token uit de realm van een gemeente (ADR-0014); vereist de databasevariabelen,
  `KEYCLOAK_URL` en `API_AUDIENCE` in `.env`. Elk antwoord van API en BFF heeft `Cache-Control: no-store`,
  op één plek in `pasInstellingenToe` (VS1). nginx zet ook `no-store` op de HTML van werkplek en portaal (niet op
  `/assets/`), zodat geen scherm in de back/forward-cache komt (VS8). Routes: `GET /ik`; `GET /werkvoorraad` en
  `GET /meldingen/:id` (consulent, alleen toegewezen meldingen, audit per melding; na de eerste verstrekking van het
  verslag de termijnstatus `onderzoek uitgevoerd`, in de werkvoorraad onderaan, besluit 9; met een aanvraag loopt de
  beslistermijn: het veld `termijn` noemt welke termijn `einddatum` en `termijnstatus` beschrijven, R-027; de detailroute
  geeft ook de hulpvraag, of het onderzoek is uitgevoerd en de taken met hun afgeleide eigenaar, R-011,
  R-013, ADR-0029, en `bewaring`: de categorie uit het selectiebesluit, de grondslag, de laatste wijziging en de vroegste
  dag van vernietigen, afgeleid uit de audit, of null bij "geen categorie" (R-034, ADR-0040; migratie 0037); optioneel
  `?peildatum=JJJJ-MM-DD`, ADR-0015); `POST /meldingen/:id/oppakken` (consulent, R-004; 409
  als de melding niet meer kan worden opgepakt); `GET` en `PUT /meldingen/:id/verslag` (het concept van
  het verslag, consulent met toewijzing, R-012, ADR-0028) en `POST /meldingen/:id/verslag/verstrekken`
  (R-014; met `bijgewerkt` van het concept zoals opgehaald; 422 zonder volledig verslag of zonder instemming van
  de cliënt met het portaal, 409 als het al verstrekt is, of met de reden `concept veranderd` als het concept
  intussen is opgeslagen, B5); `POST /meldingen/:id/verslag/correcties/:correctie/verwerken` (met de onderwerpen en
  `bijgewerkt`: een nieuwe versie) en `.../niet-overnemen` (met uitleg) (R-017; 422 bij een invoerfout of zonder
  wijziging, 409 als het verzoek al is afgehandeld of met de reden `concept veranderd`); `GET /meldingen/:id/verslag/versies/:versie/verschillen`
  (wat er veranderde ten opzichte van de vorige versie, per onderwerp, met een auditregel per opvraging; versie 1 of
  een onbekende versie 404, R-017, #273); `POST /meldingen/:id/documenten` (soort, herkomst, onderwerp en
  de inhoud als base64; PDF, JPEG of PNG tot 5 MB; met het persoonlijk plan de routes met een body tot 7 MB, één per app, R-018, ADR-0030; het concept
  van het verslag en verwerken tot 1 MB, `VERSLAG_JSON_LIMIET` in API en BFF; elke andere route de standaard),
  `GET /meldingen/:id/documenten` (audit per document; elk document met `bewaring`: de categorie, de grondslag en de
  vroegste dag van vernietigen van de zaak, R-034), `GET /meldingen/:id/documenten/:doc` (de inhoud als
  bijlage) en `POST /meldingen/:id/documenten/:doc/vrijgeven` (409 als het al vrijgegeven is);
  `POST /contactmomenten` (consulent; anoniem of aan een bekende persoon, R-019; 400 als een opgegeven BSN geen
  negen cijfers heeft of de elfproef niet haalt, R-006) en
  `POST /contactmomenten/:id/melding` (registreren als melding met het tijdstip van het contactmoment, en de
  ontvangstbevestiging als bericht als de cliënt al instemde met het portaal, besluit 10; 404, 409 of 422). Op de meldingroutes is elke weigering 404
  met een auditregel, ook zonder rol consulent (`@ToegangInUseCase`, ADR-0020), behalve voor een
  inwoner: 403; `GET /teamwerkvoorraad` (teamleider, alleen de teams waarvan je teamleider bent,
  audit per melding; optioneel `?peildatum=JJJJ-MM-DD`, ADR-0020); `POST /meldingen/:id/herverdelen`
  (teamleider van het team, met `van` (verplicht: bij wie de melding lag in de lijst, of null), `naar`, `reden`, `toelichting`; 404 of 422 met een auditregel, ook 422 als `naar` de huidige consulent is, R-010; 409 met de reden `toewijzing veranderd` en een auditregel als de melding niet meer bij `van` ligt, besluit 11)
  en `POST /teams/:team/overdragen` (`van`, `naar`, `reden`; zonder rol teamleider 403, 422 als `van` gelijk is aan `naar`, ADR-0027).
  `GET /mijn-teams` (teamleider): de eigen teams met hun consulenten op naam, een auditregel per team (ADR-0034).
  Beheer (rol `beheerder`, R-023, ADR-0035; als `teambeheer_<gemeente>`, `TEAMBEHEER_<NAAM>_PASSWORD`): `GET /beheer/teams`
  (alle teams met de leden op naam en rol, een auditregel per team) en `GET /beheer/medewerkers` (een auditregel per
  medewerker), `POST /beheer/teams` (`naam`, optioneel `domein`: `wmo` of `jeugd`; het ID maakt het systeem), `PUT /beheer/teams/:team/naam`,
  `POST /beheer/teams/:team/leden` en `.../leden/beeindigen` (`medewerker`, `rol`; 422 `nog werk in dit team` of
  `laatste teamleider`, BH8; een afgeronde melding met een open taak telt als werk, migratie 0036), `POST /beheer/medewerkers` (`id` in de vorm van een UUID, `naam`) en
  `PUT /beheer/medewerkers/:medewerker/naam`; zonder de rol 403 zonder auditregel, een vormfout 400, onbekend 404 en
  een fout in de inhoud 422 met `reden`, beide met een auditregel `<handeling> geweigerd`; elke wijziging schrijft via
  de trigger van migratie 0026 de geschiedenis en de auditregel met de beheerder als actor.
  `GET /taken` (consulent): de open taken van de meldingen die nu aan jou zijn toegewezen, de oudste eerst, met een
  auditregel `raadplegen` per getoonde melding (W7, ADR-0029, aanvulling 2026-12-05);
  `POST /meldingen/:id/taken/:taak/afhandelen` (de consulent van de melding handelt een taak `overdracht` af, met een
  auditregel `taak afhandelen`; 404 met een auditregel bij geen toegang of een andere soort, 409 als ze al is
  afgehandeld; R-010, besluit 6) en `POST /meldingen/:id/taken/:taak/opnieuw-versturen` (de consulent van de melding
  verstuurt de toewijzing opnieuw vanuit een open taak `retourbericht`: een nieuw bericht met een nieuwe identificatie en
  hetzelfde toewijzingsnummer, de taak afgehandeld en een auditregel `opnieuw versturen`; 404 met een auditregel bij
  geen toegang of een andere soort taak, 409 met `reden` als de taak al is afgehandeld of er al een later bericht is,
  422 met `reden` zonder BSN of buiten de BRP; R-033, ADR-0038) en `POST /meldingen/:id/taken/:taak/niet-opnieuw-versturen`
  (dezelfde consulent handelt de taak af zonder nieuw bericht, met een verplichte `reden` van hoogstens 500 tekens; de
  reden staat bij de afhandeling, niet in de audit (migratie 0035); een auditregel `taak afhandelen`; 404 en 409 zoals
  hierboven, 422 met `reden` zonder reden of met een te lange). Een taak `retourbericht` noemt in `GET /taken` en bij
  de zaak de aanleiding en de retourcodes; een afgeronde melding met een open taak staat in `GET /teamwerkvoorraad`
  (onderaan, zonder termijn) en kan worden herverdeeld en overgedragen (ADR-0038, optie 6A).
  De aanvraag (R-025, ADR-0037; module `wmo-aanvraag`): `POST /portaal/meldingen/:id/aanvraag` (alleen de cliënt, met
  `voorziening`; 201 met de ontvangstbevestiging en de uiterste beslisdatum, en die als bericht; optioneel
  `instemmingPortaal: true`: alsnog instemmen met berichten via het portaal, vastgelegd als de aanvraag slaagt, migratie 0040),
  `GET /portaal/meldingen/:id/aanvraag` (alleen de cliënt: de voorzieningen, de instemming met het portaal, en met een
  aanvraag wat is aangevraagd, de uiterste beslisdatum en of het besluit is bekendgemaakt; anders 404 met een auditregel) en
  `POST /meldingen/:id/aanvraag` (de consulent van de melding registreert een aanvraag per post, e-mail of balie:
  `voorziening`, `weg`, `dagVanOntvangst`); 409 bij een tweede aanvraag, 422 met `reden` bij een fout in de inhoud of
  als aanvragen nog niet kan (R-016), 404 als het niet mag, elk met een auditregel. De conceptbeschikking (R-028):
  `GET /meldingen/:id/beschikking` (de aanvraag, de vaste blokken van het sjabloon, het concept en de afgeleide stand;
  zonder aanvraag de lijst met voorzieningen; na het bekendmaken ook `toewijzing`: het toewijzingsnummer, de aanbieder en
  per bericht de aanleiding, de stand en de retourcodes, zonder XML), `PUT /meldingen/:id/beschikking/concept` (een versie opslaan,
  onvolledig mag; de eenheid en de frequentie van de omvang uit de lijsten van iWmo, anders 422; optioneel
  `nietViaBerichtenverkeer` met een verplichte `redenNietViaBerichtenverkeer` en een eigen auditregel, R-031) en `POST /meldingen/:id/beschikking/aanbieden` (met `versie`; 422 met `ontbreekt`, 409 met `reden`
  als het concept veranderde), voor de consulent van de melding. De toets (R-029; rollen `toetser` en `besluitvormer`,
  op rol en doel zonder toewijzing): `GET /besluiten` (wat wacht op toetsen of vaststellen, vaste velden zonder
  inhoud, een auditregel per zaak), `GET /besluiten/:aanvraag` (de aanvraag, het laatst verstrekte verslag en het
  concept), `POST /besluiten/:aanvraag/goedkeuren` en `.../terugsturen` (met `versie`, terugsturen ook `reden`; 422
  `eigen zaak` voor wie voorbereidde, 422 in een gemeente zonder toets, 403 met een auditregel zonder de rol).
  Vaststellen en bekendmaken (R-030): `POST /besluiten/:aanvraag/vaststellen` (rol `besluitvormer`, met `versie`; in
  één transactie de beschikking, het bericht `beschikking` voor de cliënt met de laatste dag voor bezwaar, en de
  melding naar `afgerond`; 422 met `reden` zonder aanbieding, zonder goedkeuring waar de gemeente toetst, bij een
  ontbrekend deel (`ontbreekt`) of zonder instemming met het portaal; 409 als ze al is bekendgemaakt of het concept
  veranderde; 403 met een auditregel zonder de rol). In dezelfde transactie de toewijzing voor de aanbieder (R-031,
  ADR-0038): de systeemactor `ketenverzender` maakt één toewijzing met een toewijzingsnummer en zet één WMO301 in de
  uitgaande wachtrij, getoetst tegen de XSD, met de cliënt uit de gesimuleerde BRP, en schrijft de auditregel
  `toewijzen` met het doel `levering door aanbieder`; met "niet via het berichtenverkeer" een toewijzing zonder
  bericht; 422 `cliënt zonder BSN`, `cliënt niet in de BRP` of `gemeente niet ingesteld`. De API leest de XSD's bij de
  start: zonder `bash scripts/ci/iwmo-xsd.sh` en `bash scripts/ci/ijw-xsd.sh` start ze niet (`pnpm lokaal` en `pnpm controle:omgeving` roepen ze aan). Na
  `POST /portaal/meldingen` verdeelt de systeemactor met de verdeelregel van het team (R-009). Portaal (rol `inwoner`, BSN uit
  de claim `bsn` van de gesimuleerde DigiD, ADR-0025): `GET /portaal/mijn-gegevens` (eigen gegevens uit
  de gesimuleerde BRP, zonder BSN, met een auditregel; 404 als de BRP het BSN niet kent),
  `POST /portaal/meldingen` (voor zichzelf of namens een ander, met de ontvangstbevestiging, R-008;
  422 als de BRP een opgegeven BSN niet kent, 400 als het de elfproef niet haalt), `GET /portaal/meldingen` (de eigen
  meldingen als
  cliënt, audit per melding), `GET /portaal/meldingen/:id` (alleen de cliënt; anders 404 met een
  auditregel; met `bewaartermijn`: hoe lang de gemeente bewaart en op grond waarvan, zonder datum, of null zolang de zaak
  geen categorie heeft, R-034) en `GET /portaal/meldingen/:id/verslag` (alleen de cliënt, alleen de laatste verstrekte
  versie, R-014), `POST /portaal/meldingen/:id/verslag/reactie` (de cliënt reageert, R-015),
  `POST /portaal/meldingen/:id/verslag/correcties` (de cliënt vraagt een correctie, met een taak voor de
  consulent), `GET /portaal/meldingen/:id/verslag/correcties/:correctie` (de afhandeling, R-017), en
  `GET /portaal/meldingen/:id/documenten` en `.../documenten/:doc` (alleen de cliënt, alleen wat is
  vrijgegeven, de inhoud als bijlage; anders 404, R-018), en `POST /portaal/meldingen/:id/persoonlijk-plan`
  (alleen de cliënt; nooit geweigerd om de datum, R-020, R-VB3); `GET /portaal/berichten` en
  `GET /portaal/berichten/:id` (de eigen berichten, zoals de ontvangstbevestiging en het bericht bij elke verstrekte versie van het verslag, met `nieuwereVersie`; R-014, R-021) en `GET` en
  `PUT /portaal/kennisgeving` (e-mailadres en aan of uit voor de kennisgeving, Awb 2:10, ADR-0031);
  `GET /portaal/raadplegingen` (wie zag mijn gegevens: per dag datum, rol, bekeken of vastgelegd, doel en aantal, zonder
  naam, ID, team of tijd; een bericht dat de aanbieder kreeg als `verstrekt` met de naam van de aanbieder, R-031; afgeleid uit de audit met de index van migratie 0028; één auditregel per opvraging; R-024,
  ADR-0036). De vernietigingslijst (R-035, ADR-0041; module `archief`, rol `teamleider`, doel `bewaartermijn bewaken`):
  `GET /vernietigingslijst` (de afgeronde zaken van de eigen teams die voorbij de vroegste dag van vernietigen zijn en
  niet zijn uitgezonderd, met vaste velden zonder inhoud en de stand `wacht op controle` of `akkoord`, een auditregel
  per zaak; optioneel `?peildatum=JJJJ-MM-DD`), `POST /vernietigingslijst/:zaak/akkoord` en
  `POST /vernietigingslijst/:zaak/uitzonderen` (`reden` van hoogstens 500 tekens en `einddatum` in de toekomst; 422 met
  `reden` zonder een van beide); altijd op de echte klok, 404 met een auditregel voor wie geen teamleider van het team
  is, 409 met `reden` (`niet op de lijst`, `al akkoord`), zonder de rol 403. Een oordeel is een rij in
  `vernietigingsoordeel` (migratie 0038) en geen vastlegging bij de zaak; een akkoord vervalt als de zaak daarna
  verandert. De API vernietigt niets (R-036). Bij
  `POST /portaal/meldingen` optioneel `instemmingPortaal` (Awb 2:8); "mijn zaak" geeft
  `aanvragenMogelijk` (R-016). `GET /ik` ook voor een inwoner, zonder BSN (ADR-0026), en voor de beheerder (ADR-0035). Jeugd (R-037 tot en met R-039 van jeugd, ADR-0042 en
  ADR-0043; module `jeugd`, rol `inwoner`, met de bevoegdheid bij elk verzoek opnieuw uit de gezagsbron): `GET /portaal/jeugd/kinderen`
  (de kinderen voor wie deze ouder nu mag aanvragen: sleutel, voornaam en leeftijd, nooit een BSN; leeg als er geen zijn of de bron
  zwijgt), `POST /portaal/jeugd/aanvragen` (`kind` als sleutel, `voorziening`, `hulpvraag`, optioneel `instemmingPortaal`; 201 met de
  ontvangstbevestiging en de uiterste beslisdatum, 404 als het niet mag, 422 met `reden` zonder Jeugdteam of bij een onbekende
  voorziening, 400 bij een extra veld), `GET /portaal/jeugd/aanvragen` en `GET /portaal/jeugd/aanvragen/:id` (alleen de aanvrager, zolang
  hij nu bevoegd is; anders 404, zonder reden, met een auditregel). De auditregel noemt in `namens` het kind. De API start niet zonder
  `GEZAGSBRON=nagebootst` en `KINDSLEUTEL_GEHEIM` (minstens 32 tekens); een rij in `nagebootste_gezagsbron_aanwijzing` (alleen de
  beheerrol schrijft; migratie 0045) laat de bron over een kind iets anders zeggen of zwijgen, en `gemeente_instelling.jeugdteam` noemt
  het team waar een aanvraag terechtkomt. In de werkplek (R-041 van jeugd): `GET /jeugd/werkvoorraad` (rol `jeugdconsulent`, alleen wat
  aan jou is toegewezen), `GET /jeugd/teams` (rol `jeugdteamleider`: de eigen Jeugdteams met consulenten en aanvragen, zonder inhoud), en op
  één aanvraag `GET /jeugd/aanvragen/:id`, `POST .../oppakken` (de consulent van nu) en `POST .../toewijzen` (de teamleider, met `van`,
  `naar` en bij herverdelen `reden`; 409 `toewijzing veranderd`, 422 met `reden`); elke weigering daar is een 404 met een auditregel, voor
  een inwoner 403. Een rol past bij het domein van het team (migratie 0046). Op dezelfde aanvraag, na het oppakken (anders 409 `nog niet
  opgepakt`): `POST .../andere-ouder` (`uitkomst`, `dag`, `manier`; R-040), `POST .../blokkade` (`reden`) en `.../blokkade/opheffen` (R-039;
  migratie 0047), `GET` en `PUT .../beoordeling` (met `versie`; 409 `beoordeling veranderd`; R-042, migratie 0048), en `POST` en
  `GET .../documenten`, `GET .../documenten/:doc` en `POST .../documenten/:doc/vrijgeven` (`soort` uit de lijst van Jeugd; 409 `al
  vrijgegeven`); de ouder ziet wat is vrijgegeven via `GET /portaal/jeugd/aanvragen/:id/documenten` en `.../documenten/:doc`. De taken
  `andere ouder` en `kind twaalf geworden` zijn afgeleid en staan in de werkvoorraad en bij de aanvraag. Het besluit (R-043 en R-047 van jeugd,
  migraties 0049 tot en met 0051): `POST .../woonplaats` (`uitkomst`, `grond`), `GET` en `PUT .../besluit` (met `versie`), `POST .../besluit/aanbieden`
  (422 met `ontbreekt` of met `reden` zonder woonplaats in deze gemeente, 409 als het concept veranderde) en `POST .../taken/afhandelen`, voor de
  consulent van de aanvraag; `GET /jeugd/besluiten`, `GET /jeugd/besluiten/:id` en `POST /jeugd/besluiten/:id/vaststellen` (met `versie` en `beoordelingsversie`; rol `jeugdbesluitvormer`; nooit wie
  voorbereidde; het gezag opnieuw getoetst; in één transactie het besluit, het bericht voor de aanvrager en de toewijzing met één JW301).
  Aanbieden weigert (422 met `ontbreekt`) als er nu geen geldige JW301 te maken is; het concept heeft daarvoor optioneel `telefoonOuder` en
  `redenNietViaBerichtenverkeer` (dan geen bericht, wel een taak). `POST /jeugd/aanvragen/:id/toewijzing/opnieuw-versturen` (`telefoon`, mag
  leeg; de consulent van de aanvraag, vanuit een open taak: een nieuw bericht met hetzelfde toewijzingsnummer; 409 `niets te versturen` of
  `bericht nog niet verzonden`, 422; R-045 van jeugd). `POST /jeugd/aanvragen/:id/sluiten` (de consulent van de aanvraag; 409 `er staat nog iets open`
  met `openstaand`; niet terug te draaien): daarna geeft elke andere handeling 409 `dossier gesloten`, behalve de blokkade en de taak
  `retourbericht na sluiten`; `GET /jeugd/aanvragen/:id` geeft in `dossier` wat er openstaat, tot wanneer bezwaar kan, en na het sluiten de
  bewaring (8.1.2, twintig jaar, nooit eerder begonnen dan de einddatum van de toekenning; R-046 van jeugd, migratie 0053: `bewaarcategorie`
  per domein). `GET /portaal/berichten` geeft de berichten
  van beide domeinen, elk met `domein`; een bericht van Jeugd opent alleen wie nu bevoegd is. Gezag dat volgens de bron in onderzoek is, telt als niet
  bevoegd (R-039 van jeugd). Testinwoners `kees`, `marieke`, `karolien` (heeft als enige het gezag over haar kind Kyona) en
  `karel` (de andere ouder, zonder gezag), `edwina` en `ewald` (samen het gezag over Esmee) (Vlietdorp) en
  `anita` (Heuvelstad): personen uit de testset van RvIG, op één plek in `apps/api/src/personen/adapters/testinwoners.ts`
  (ADR-0025, aanvulling 2026-12-02), met het BSN dat geen gemeente kent; een verzonnen persoon in een test krijgt een
  gereserveerd testnummer uit `apps/api/src/testhulp/bsn.testhulp.ts`, nooit een zelfbedacht nummer dat de elfproef
  haalt; na een realmwijziging eerst `pnpm infra:down`, want Keycloak importeert een bestaande realm niet opnieuw
- `bash scripts/ci/iwmo-xsd.sh`: haalt de XSD's van iWmo 3.2 op bij istandaarden.nl (B-056), toetst de sha256 van de
  zip en pakt `Basisschema.xsd`, `WMO301.xsd` en `WMO302.xsd` uit in `apps/api/iwmo-xsd/` (in `.gitignore`; de XSD's
  staan niet in de repository, ADR-0039). Nodig voor de unittests van `apps/api/src/wmo-aanvraag/adapters/iwmo/` (zonder
  de XSD's falen ze met deze aanwijzing), voor de API zelf (ze leest ze bij de start) en voor het image van de API; `pnpm controle` en `scripts/ci/images.sh` roepen
  het aan. Ligt de zip er al met de juiste checksum, dan haalt het niets op. Vereist curl en unzip (getest in
  `scripts/ci/test-iwmo-xsd.sh`, in `pnpm controle`)
- `bash scripts/ci/ijw-xsd.sh`: hetzelfde voor iJw 3.2 (B-062, ADR-0044): `basisschema.xsd`, `JW301.xsd` en `JW302.xsd` van
  repository.istandaarden.nl op een vaste tag, elk op checksum, in `apps/api/ijw-xsd/` (in `.gitignore`). Nodig voor de unittests van
  `apps/api/src/jeugd/adapters/ijw/`, de API, de ketenverzender en het image. Vereist curl (getest in `scripts/ci/test-ijw-xsd.sh`)
- `bash scripts/ci/sast.sh`: SAST met Semgrep CE (ADR-0017, CI-job `sast`); faalt op ernst
  ERROR, HIGH of CRITICAL; eigen regels in `scripts/ci/semgrep/regels/`; vereist Docker en jq
- `bash scripts/ci/images.sh`: bouwt de images van API, BFF, werkplek en portaal uit
  `infra/images/Dockerfile` (een target per image), maakt per image een SBOM (CycloneDX) en
  scant die met Trivy; faalt op HIGH of CRITICAL (ADR-0022, CI-job `images`), behalve een uitzondering met reden
  en einddatum in `scripts/ci/trivy/uitzonderingen-images.yaml` (aanvulling 2026-11-23). Daarna de Node-versie in
  `api` en `bff` tegen de beveiligingsreleases van Node, die Trivy in distroless niet ziet: na zeven dagen een fout
  (`scripts/ci/controleer-node-versie.mjs`, aanvulling 2026-12-05). Optioneel
  `IMAGE_PREFIX`, `IMAGE_TAG` en `SBOM_MAP`; vereist Docker en node. De werkplek en het portaal draaien nginx met https op
  poort 8443 met de securityheaders (M3) en zetten `/auth` en `/api` door naar `BFF_URL` (in het
  portaal de BFF van het portaal)
- `bash scripts/ci/images-van-anderen.sh`: SBOM en Trivy-scan van de images van anderen uit
  `infra/k8s/base/basis/` (postgres, Keycloak, SeaweedFS, Mailpit; niet het gereedschap voor het lokale
  cluster), met de uitzonderingen uit `scripts/ci/trivy/uitzonderingen-images.yaml` (elk met reden en
  einddatum, hoogstens 30 dagen na vandaag, 14 onder de kop `# Eigen images`; `pnpm controle` toetst dat). Faalt op HIGH of CRITICAL met een fix (zonder fix alleen
  gemeld); met `RAPPORT=<bestand>` een rapport met alles en geen fout op een bevinding. Op een PR de job
  `images-van-anderen` in `ci.yml`: de job `wijzigingen` (`scripts/ci/images-van-anderen-nodig.sh`, bij twijfel ja)
  laat hem overslaan op een PR die `infra/compose/docker-compose.yml`, `infra/k8s/base/basis/` en de scan
  niet raakt (ADR-0022, aanvulling 2026-12-08). Workflow `images van anderen`: dagelijks op main met één issue
  (label `kwetsbaarheid-image`, ADR-0022). Optioneel
  `SBOM_MAP`; vereist Docker en node
- `pnpm --filter @uitvoeringsplatform/bff start`: BFF van de werkplek na `pnpm build` (ADR-0018),
  op `127.0.0.1:3001` (`HOST`, `BFF_PORT`); vereist `GEMEENTEN`, `KEYCLOAK_URL`, `API_URL`,
  `WERKPLEK_URL` en `WERKPLEK_CLIENT_SECRET_<NAAM>` per gemeente. Met `BFF_APP=portaal` dezelfde
  BFF voor het portaal (ADR-0026): client `portaal`, `PORTAAL_URL` en `PORTAAL_CLIENT_SECRET_<NAAM>`,
  cookies `portaal_*`. Na het inloggen toetst de BFF de rol via `GET /ik`: het portaal eist
  `inwoner`, de werkplek weigert die (terug met `?inloggen=geweigerd`); de proxy zet in het portaal
  alleen `/api/ik` en `/api/portaal/*` door, in de werkplek alles behalve `/api/portaal/*`; optioneel `VERTROUWDE_PROXY_HOPS`
  (standaard 0; achter nginx 1: dan telt het adres dat nginx in `X-Forwarded-For` zet). Routes: `GET /health`,
  `GET /auth/gemeenten`, `GET /auth/inloggen/:gemeente` (hoogstens 20 per minuut per IP-adres, anders 429;
  hoogstens 1000 open pogingen, anders 503; dreigingsmodel M4; in het portaal optioneel `?bericht=<ID>`: na het
  inloggen naar dat bericht, alleen een getoetst ID, nooit een adres, KG12), `GET /auth/terug`, `GET /auth/ik`,
  `POST /auth/uitloggen`, en `/api/*` door naar de API met het token uit de sessie; elk
  wijzigend verzoek vereist de header `X-Werkplek: 1` (CSRF)
- `pnpm --filter @uitvoeringsplatform/bff test:integratie`: inloggen en `/api/*` via de BFF van de
  werkplek en die van het portaal tegen de echte Keycloak en API, met dezelfde variabelen als de
  integratietests van de API plus `API_URL`, `WERKPLEK_URL`, `PORTAAL_URL` en de client-secrets van
  beide clients
- `pnpm --filter @uitvoeringsplatform/werkplek dev`: werkplek in de Vite-devserver op
  `localhost:5173` (de redirect-URI in Keycloak); zet `/auth` en `/api` door naar de BFF op
  `127.0.0.1:3001` (`BFF_PORT`). Lokaal draaien: `pnpm infra:up`, migreren, API en BFF starten
  (secrets van de client `werkplek` in `.env`), dan de devserver.
  Schermen (een tabel in `App.tsx`, zonder router; de plannen in `docs/ontwerp/plan-van-aanpak-werkplek-acht-schermen.md`):
  start met de keuze van de gemeente; de eigen werkvoorraad (`/`, rol `consulent`); mijn taken met een overdracht afhandelen, een toewijzing opnieuw versturen en een taak retourbericht afhandelen zonder opnieuw te versturen (`/taken`, rol `consulent`, W7, R-033); de zaak met de taken en van wie
  ze zijn (`/meldingen/:id`), het verslag met delen, versies en correcties (`/meldingen/:id/verslag`) en de documenten
  (`/meldingen/:id/documenten`), waar de API beslist wie ze ziet (404 is "niet gevonden"); de teamwerkvoorraad met
  toewijzen en herverdelen (`/team`, rol `teamleider`; met alleen die rol ook op `/`), werk overdragen
  (`/team/overdragen`), de vernietigingslijst met akkoord geven en uitzonderen (`/vernietigingslijst`, rol `teamleider`, R-035; vernietigt niets), het contactmoment (`/contactmoment`, rol `consulent`), teams en medewerkers beheren (`/beheer`,
  rol `beheerder`; met die rol ook op `/`; R-023, ADR-0035), Jeugd met de eigen werkvoorraad (`/jeugd`, rol `jeugdconsulent`), één aanvraag
  (`/jeugd/aanvragen/:id`, met de andere ouder, de blokkade, de woonplaats, de toewijzing en het dossier sluiten, R-046 van jeugd; `.../beoordeling`, `.../documenten` en `.../besluit`), het team (`/jeugd/team`, rol `jeugdteamleider`; R-041 van jeugd; wie ook voor de Wmo werkt, wisselt in de kop) en de besluiten die op vaststellen wachten
  (`/jeugd/besluiten` en `/jeugd/besluiten/:id`, rol `jeugdbesluitvormer`, R-043 van jeugd), besluit voorbereiden met een aanvraag registreren, het
  concept opslaan en aanbieden, en na het bekendmaken de toewijzing aan de aanbieder (`/meldingen/:id/besluit`, W6, R-025, R-028 en R-031) en Besluiten met toetsen en vaststellen
  (`/besluiten` en `/besluiten/:aanvraag`, rol `toetser` of `besluitvormer`, R-029 en R-030, ADR-0037). De kop toont per
  rol de links (Mijn werkvoorraad, Mijn taken en Contactmoment vastleggen; Teamwerkvoorraad, Werk overdragen en Vernietigingslijst;
  Besluiten; Teams en medewerkers); de
  API beslist per route. Onder de
  kop de doelbalk: het doel dat de route in de audit schrijft, als vaste tekst per scherm (`Doelbalk.tsx`). Elk
  scherm in elke toestand: `docs/ontwerp/schermen/` (`pnpm schermenboek`)
- `pnpm --filter @uitvoeringsplatform/portaal dev`: portaal van de inwoner (ADR-0026) in de
  Vite-devserver op `localhost:5174` (de redirect-URI van de client `portaal`); zet `/auth` en `/api`
  door naar de BFF van het portaal op `127.0.0.1:3002` (`BFF_PORT`, met `BFF_APP=portaal`).
  Schermen: start, mijn zaken (`/`), melden in drie stappen met de ontvangstbevestiging (`/melden`),
  één eigen melding (`/meldingen/:id`, met het persoonlijk plan, de gedeelde documenten en de aanvraag of het besluit),
  een aanvraag doen (`/meldingen/:id/aanvragen`, R-025), de berichten met
  de e-mail als er een bericht klaarstaat (`/berichten`, `/berichten/:id`), het verslag met reageren en correctie vragen
  (`/meldingen/:id/verslag`), één correctieverzoek (`/meldingen/:id/correcties/:correctie`) en wie zag mijn gegevens
  (`/raadplegingen`, R-024), jeugdhulp aanvragen voor een kind (`/jeugd/aanvragen`, R-037 van jeugd) en één aanvraag
  (`/jeugd/aanvragen/:id`, na het bekendmaken met een link naar het besluit bij de berichten), met de lijst onder de meldingen op mijn zaken; de Wmo alleen
  voor zichzelf melden. In het cluster op
  `https://localhost:5174`, met een eigen image en een eigen BFF-Deployment (`bff-portaal`)
- Dependencies toevoegen met pnpm 12.11.2 zelf, niet via de versiewissel (LES-0002)

## Bekende valkuilen

(Hier komen goedgekeurde lessen uit `docs/lessen/`, kort. Lessen die in een test geborgd
zijn, gaan er elk kwartaal weer uit.)

- Maak `pnpm-lock.yaml` met precies de pnpm uit `packageManager`, rechtstreeks gestart,
  niet via de versiewissel van een oudere globale pnpm. Anders mist het env-document en
  faalt CI op `--frozen-lockfile` (LES-0002; geborgd in `scripts/ci/lockfile-pnpm-versie.sh`).
- Geef een script geen naam die ook een pnpm- of npm-commando is (`ci`, `install`, ...);
  `pnpm ci` voert het script niet uit (LES-0001; geborgd doordat CI `pnpm controle` aanroept).
- Een groene check bewijst alleen iets over wat hij uitvoert. Wijzigingen in `infra/compose/`
  (ook van Dependabot) pas mergen als de jobs `omgeving` en `omgeving-browser` groen zijn (LES-0003; geborgd in
  `scripts/ci/test-omgeving.sh`).
- Zet `enableServiceLinks: false` op elke pod: anders zet Kubernetes per Service variabelen als
  `BFF_PORT=tcp://...` in de omgeving (LES-0004; geborgd in `scripts/ci/controleer-k8s-pods.mjs`,
  op de gerenderde overlays).
- Gezond in Kubernetes is nog niet bereikbaar: wacht op wat je daarna echt gebruikt. Elke curl
  met `--retry` krijgt `--max-time`, anders hangt hij onbegrensd (LES-0005; geborgd in
  `scripts/ci/controleer-curl.mjs`).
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
- Testgebruikers (Kees, Marieke, Fatima) zijn gedeeld tussen integratietests, specificaties en axe-runs: een
  test zet zelf de toestand die hij toetst en rekent niet op "de enige" of "nog niets". Hetzelfde geldt voor
  een gedeelde teller of limiet, zoals de inloglimiet per adres: een controle rekent niet op een vers venster,
  maar slaagt vanuit elke beginstand die een eerdere stap kan achterlaten (LES-0011; als regel in
  `.claude/rules/testen.md`).
- Een langlopend proces luistert op `error` van elke pool, socket of transport: een verbinding die wegvalt is
  normaal, en zonder luisteraar stopt het hele proces (LES-0012; geborgd in de unittest van `maakPool`).
- Een back-up bevat ook het schema; het herstel zet hem terug en migreert daarna. Een migratie moet daarom ook slagen
  op een database die net uit een back-up is teruggezet, neemt geen eigen transactie, en slaagt ook op een schema dat
  al nieuw is. Een herstel dat auditregels van na de back-up bewaart, faalt als een latere migratie `audit` veranderde
  (een check, een kolom); toets zo'n migratie met een herstel uit een back-up van daarvóór (LES-0014; geborgd in
  `scripts/ci/test-herstel-schema.sh`, ook voor een back-up van vóór 0006).
- Een image dat ook in `infra/k8s/` staat, hoog je in compose en k8s tegelijk op, met precies dezelfde
  tag plus digest. Dependabot werkt beide in één PR bij (groep `images-van-anderen`, ADR-0009); een PR die alleen
  compose raakt, blijft rood (LES-0013; geborgd in `scripts/ci/controleer-k8s-images.mjs` en
  `controleer-dependabot-images.mjs`).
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
