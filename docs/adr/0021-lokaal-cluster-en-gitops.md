# ADR-0021: Lokaal cluster en GitOps: kind, Kustomize en Flux vanaf een OCI-artefact

- Status: besloten
- Datum: 2026-10-17
- Beslisser: Matthijs (akkoord op het plan voor week 4 en de beslispunten 1 t/m 7, 2026-10-17)

## Context

Week 4 van het PoC-plan: een lokaal Kubernetes-cluster via een script, Kustomize-manifests en
Flux, uitrol vanuit de repository, back-up en herstel van één gemeentedatabase, en de omgeving
weggooien en opnieuw opbouwen binnen een afgesproken tijd. ADR-0005 legt al vast: Kustomize en
Flux voor wat er in het cluster draait, secrets nooit leesbaar in de repo, OpenTofu pas bij echte
hosting, en Claude Code krijgt nooit apply-rechten buiten de lokale omgeving (CLAUDE.md). [F]

Het dreigingsmodel (`docs/dreigingsmodel/werkvoorraad.md`) zet M3 (securityheaders) en M5 (TLS)
op week 4. [F]

Feiten over de tools (opgevraagd 2026-10-17 via de GitHub-releases):

- kind v0.33.0 (2026-08-26, Apache-2.0) draait standaard Kubernetes 1.37.0 in Docker; sinds
  v0.24.0 ondersteunt de standaard-CNI kindnet NetworkPolicies via kube-network-policies. [F]
  (https://github.com/kubernetes-sigs/kind/releases/tag/v0.33.0, …/tag/v0.24.0)
- k3d v5.9.0 (2026-06-02) draait k3s in Docker, met Traefik en een eigen loadbalancer. [F]
- Flux v2.9.6 (2026-10-01, Apache-2.0, CNCF). Flux kan synchroniseren vanaf een Git-repository
  of vanaf een OCI-artefact in een registry (`flux push artifact`, `OCIRepository`). [F]
  (https://github.com/fluxcd/flux2/releases/tag/v2.9.6)

## Opties

### Cluster

- **kind**: standaard Kubernetes, gangbaar in CI, NetworkPolicies met de standaard-CNI. Tegen:
  geen ingebouwde ingress of loadbalancer; poorten via `extraPortMappings`. [F]
- **k3d**: lichter, met ingress en loadbalancer erbij. Tegen: k3s wijkt op details af van
  standaard Kubernetes; Traefik is een extra onderdeel dat we niet nodig hebben. [A]

### Bron voor Flux

- **Variant 1, alles lokaal**: het script pusht `infra/k8s/` uit de repository als OCI-artefact
  naar een lokale registry naast kind; Flux synchroniseert daarvandaan. Geen externe accounts of
  credentials; niets gaat naar buiten. Tegen: het cluster volgt de werkkopie, niet `main` op
  GitHub. [P]
- **Variant 2, zoals bij echte hosting**: Flux synchroniseert `main` vanaf GitHub met een
  read-only deploy key; images uit GHCR. Tegen: accounts, een pull secret, en een cluster dat van
  GitHub afhangt (ADR-0008). [P]

### Secrets

- **Wegwerpsecrets** die het script per cluster aanmaakt, net als de omgevingstest. Nooit in git.
- **SOPS met age** in git (ADR-0005). Nodig bij een gedeelde, blijvende omgeving; voor een lokaal
  wegwerpcluster alleen extra sleutelbeheer. [A]

### Postgres

- **Gewone StatefulSet** met de bestaande init (een database en app-rol per gemeente, ADR-0012);
  back-up en herstel met `pg_dump` en `pg_restore`. [P]
- **CloudNativePG-operator**: back-up en herstel naar een tijdstip ingebouwd. Tegen: een operator
  en CRD's erbij, en meer om te leren dan de PoC nodig heeft. [A]

### Werkplek en TLS

- De werkplek in een nginx-container (unprivileged): serveert de build, zet `/auth` en `/api`
  door naar de BFF zoals de Vite-devserver nu doet, en zet de securityheaders (M3). Alternatief:
  de BFF serveert de build; dat vraagt een extra pakket of code in de BFF. [P]
- TLS aan de rand (nginx) en naar Postgres, met certificaten die het script per cluster aanmaakt.
  Binnen het cluster geen TLS tussen pods; NetworkPolicies beperken wie met wie praat. Een
  service mesh of cert-manager pas na de PoC (M5). [P]

## Besluit

- **kind** v0.33.0 met Kubernetes 1.37 (node-image op digest), met een lokale registry ernaast.
- **Kustomize**: `infra/k8s/base/` en een overlay `infra/k8s/overlays/lokaal/`. De realm-exports
  verhuizen naar `infra/keycloak/realms/`, gedeeld door compose en Kustomize.
- **Flux** v2.9.6, **variant 1**: synchronisatie vanaf een OCI-artefact van `infra/k8s/` in de
  lokale registry. Variant 2 bij echte hosting.
- **Secrets**: wegwerpsecrets, door het script per cluster aangemaakt; nooit in git. SOPS volgens
  ADR-0005 bij een blijvende omgeving.
- **Postgres**: StatefulSet met de bestaande gemeentedatabases en app-rollen; back-up en herstel
  met `pg_dump` en `pg_restore`, geoefend met een script.
- **Werkplek**: nginx-unprivileged met de build, de proxy naar de BFF en de securityheaders (M3).
- **TLS** aan de rand en naar Postgres; NetworkPolicies die standaard alles weigeren en alleen de
  nodige verbindingen toestaan (M5, deels).
- **Keycloak-issuer**: één hostnaam die binnen en buiten het cluster naar Keycloak wijst (een
  rewrite in CoreDNS), zodat de API de issuer en de sleutels op dezelfde URL vindt. Lukt dat niet,
  dan een aparte interne URL voor de sleutels in de API, met een aanvulling op dit ADR. [P]
- **Doeltijd**: opnieuw opbouwen in hoogstens 15 minuten, van een leeg cluster tot alle pods
  gezond en de rooktest groen; images uit de cache tellen mee, tools installeren niet. [P]
- **Scripts**: `pnpm cluster:op` en `pnpm cluster:af`. Alleen naar het lokale kind-cluster; nooit
  `kubectl apply` of `flux` naar iets anders (CLAUDE.md). Het script controleert de kubecontext.
- Tools lokaal: kind, Flux-CLI en cosign (ADR-0022), met de versies hierboven; installeren met
  Homebrew of een release-binary met checksum.

## Aanvulling (2026-10-18, uitvoering)

Hoe het besluit is uitgevoerd (PR #56 t/m #64), met wat gemeten of anders gelopen is:

- [F] Geheugen, gemeten met alles draaiend: de kind-node ongeveer 2,2 GiB, waarvan Keycloak
  ongeveer 700 MiB; de registry ongeveer 40 MiB. Docker had 6 GB op een Mac met 8 GB.
- [F] Doeltijd: `pnpm cluster:op` van leeg tot rooktest groen in 5m42s tot 10m57s op de Mac
  (Intel, 8 GB) en in 4m7s tot 4m59s in CI. Het meeste is images bouwen en scannen, en Keycloak
  starten; Keycloak, postgres en Flux komen bij elk nieuw cluster opnieuw van internet.
- [F] Het artefact voor Flux is `infra/` in plaats van `infra/k8s/`: de realms
  (`infra/keycloak/realms/`) en het init-script van postgres (`infra/compose/init/`) worden
  gedeeld met compose. Flux laadt die binnen het artefact, ook buiten de kustomization; met
  kubectl kan het alleen met `--load-restrictor LoadRestrictionsNone`.
- [F] TLS ook voor Keycloak, niet alleen voor de werkplek: de BFF praat alleen via https met
  Keycloak, behalve naar loopback (`apps/bff/src/auth/oidc-aanbieder.ts`), en in het cluster is
  Keycloak geen loopback. De werkplek staat op `https://localhost:5173`, Keycloak op
  `https://keycloak.localhost:8443`; de realms kennen beide redirect-URI's (http voor compose).
  Tussen BFF en API blijft het http binnen het cluster, zoals besloten.
- [F] Keycloak-issuer: de rewrite in CoreDNS werkt; `keycloak.localhost` is binnen en buiten
  dezelfde URL. Op de Mac lossen browsers en curl `*.localhost` zelf op, Node en Python niet;
  voor tests met Node tegen het cluster is een regel in `/etc/hosts` nodig.
- [F] Keycloak in dev-modus luistert altijd ook op http 8080, ook met `--http-enabled=false`; de
  Service en de NetworkPolicy laten alleen 8443 door. Voor een alleen-lezen root-bestandssysteem
  kopieert een init-container `lib/quarkus` naar een eigen volume.
- [F] Tools: lokaal met Homebrew; in CI als release-binary met vaste checksum, en daar ook
  kubectl v1.37.1 (zelfde minor als het cluster). De registry (`registry:3.1.2`) staat in een
  compose-bestand voor Dependabot; het node-image van kind op digest in
  `infra/kind/cluster.yaml`.
- [F] De CI-job `cluster` bouwt het cluster bij elke PR echt op, met rooktest en hersteloefening
  (LES-0003, LES-0005). Ingehaald: op een PR niet meer bij elke PR, zie de aanvulling van
  2026-11-12.
- [F] (2026-10-19) De job `cluster` draait ook de specificaties via de browser en axe tegen het
  cluster (`pnpm cluster:specificaties`, review week 4 punt A): de werkplek achter nginx met de
  echte headers, https, de NetworkPolicies en Keycloak via TLS. De testgegevens gaan via
  `kubectl port-forward` naar postgres, met `verify-full`; het certificaat van postgres noemt
  daarvoor ook 127.0.0.1. Chromium vertrouwt precies de servercertificaten van werkplek en
  Keycloak, op hun publieke sleutel (`--ignore-certificate-errors-spki-list`). De sleutel van de
  CA werkt daar niet, omdat de servers de CA niet meesturen. kubectl port-forward valt helemaal
  weg als postgres een verbinding met een reset afsluit; het script start hem in een lus opnieuw,
  en de testdriver houdt zijn verbindingen open tot het eind van de run.
- [F] Back-up en herstel: `pnpm cluster:back-up`, `cluster:herstel` en `cluster:oefen-herstel`.
- [F] (2026-10-19, review week 4 punt G, LES-0009) Herstel laat de audittrail alleen groeien
  (`security.md`: append-only). In één transactie zet `herstel.sh` de huidige auditregels apart,
  zet de back-up terug, en zet de bewaarde regels die niet in de back-up staan er weer bij; de
  teller van `audit.id` telt daarna verder. Heeft een regel hetzelfde ID maar een andere inhoud
  dan in de back-up, dan wint de back-up en meldt het script het aantal: zo wordt geknoei sinds de
  back-up zichtbaar. Het herstel zelf krijgt een auditregel. pg_restore schrijft eerst naar een
  bestand in de pod, zodat een kapotte back-up faalt voordat er iets verandert.
  `oefen-herstel.sh` controleert dit alles, ook een kapotte back-up. Een back-up uit een ouder
  schema faalde (de kolommen van `audit` passen dan niet) en veranderde niets. Sinds de aanvulling
  van 2026-11-14 zet het herstel zo'n back-up terug en migreert daarna (LES-0014, variant B). [Q]
  Integriteit tegen de beheerrol zelf (M6) blijft na de PoC.
- [F] (2026-10-20, ADR-0023) Flux rolt uit in twee delen, uit hetzelfde OCI-artefact: `basis`
  (namespace, NetworkPolicies, postgres, Keycloak) en `uitvoeringsplatform` (migratie, API, BFF,
  werkplek), dat van `basis` afhangt. `cluster:op` maakt het tweede deel pas aan nadat het de
  images keyless heeft ondertekend en gecontroleerd; daarvoor is een token van Keycloak nodig.
  `infra/k8s/base` en `overlays/lokaal` zijn daarvoor gesplitst in `basis` en `platform`; de
  gerenderde manifests zijn gelijk gebleven (24 documenten).

## Aanvulling (2026-11-12, de job `cluster` op een PR alleen als het ertoe doet)

Akkoord van Matthijs op het plan, 2026-11-12.

- [F] De job `cluster` duurt ongeveer 11 minuten (run 43232894824). Elke PR wachtte daarop, ook
  een PR die alleen documenten of de domeinlaag raakt.
- [F] Op een PR draait `cluster` nu alleen als `scripts/ci/cluster-nodig.sh` `ja` zegt, of met het
  label `cluster`. De job `wijzigingen` zet daarvoor `git diff --name-only --no-renames` tussen
  de basis en de kop van de PR door dat script. Het script noemt de paden, elk met de reden:
  `infra/`, `scripts/cluster/`, `scripts/ci/cluster*.sh`, `apps/bff/`, de migraties, de pools en
  TLS naar postgres (`apps/api/src/gemeente/`), de adapters van de objectopslag en van SMTP, de
  kennisgever, `apps/api/src/main.ts`, `pnpm-lock.yaml`, `.github/workflows/` en de browserdriver.
  Sinds 2026-12-03 ook wat `pnpm cluster:specificaties` verder gebruikt: de databasedriver
  (`tests/drivers/database/`, port-forward met TLS), axe (`tests/toegankelijkheid/`) en Terug na
  uitloggen (`tests/veiligheid/`), alle drie achter het echte nginx of via het cluster (#259, #297).
  Bij twijfel zegt het `ja`: lege invoer, een regel die geen gewoon pad is, of een leesfout. Faalt
  de diff, dan ook `ja`. Getest in `scripts/ci/test-cluster-nodig.sh` (in `pnpm controle`).
- [F] Op `main` (push), in de schedule en bij `workflow_dispatch` draait `cluster` altijd
  volledig. (Sinds 2026-12-09 op `main` alleen als de pull request hem oversloeg, en niet in de
  dagelijkse schedule; zie de aanvulling van die datum.)
- [F] `cluster` heeft `needs: wijzigingen` en een `if` met `!cancelled()`. Zonder die functie slaat
  een gefaalde of overgeslagen `wijzigingen` de job `cluster` over, en een overgeslagen job telt als
  geslaagd. Met de regel draait `cluster` juist als `wijzigingen` niet slaagt: bij twijfel draaien.
  Niet `always()`: die geeft ook `true` in een afgebroken run, en dan start `cluster` voor niets.
  Besluit van de eigenaar, 2026-11-12.
- [A] Een overgeslagen job telt in GitHub als geslaagd, ook voor een verplichte check. Dat volgt
  uit de documentatie van GitHub over overgeslagen jobs; niet hier gemeten.
- De ruil: een fout die het filter mist, komt hooguit één merge later boven, in de run op `main`.
  Daar draait `cluster` altijd. [P]
- Een overgeslagen `cluster` is geen groen bewijs voor het cluster (LES-0003). Een groene PR
  zonder `cluster` zegt alleen dat geen pad uit de lijst is geraakt. Twijfel je, zet dan het label
  `cluster`. [P]
- `labeled` staat in de typen van `pull_request`. Daardoor start elk label de hele workflow
  opnieuw, ook de labels die Dependabot zet. Dat kost een run per label en is bewust geaccepteerd;
  door de concurrency-regel breekt de nieuwe run de vorige af. Sinds 2026-12-08 zet Dependabot geen
  labels meer (aanvulling 2026-12-08 hieronder). [A] Het weghalen van het label
  (`unlabeled`) start geen run; de volgende push draait dan weer zonder het label.

## Aanvulling (2026-11-13, de volgorde van `cluster:op`: bouwen tegelijk met het cluster)

Akkoord van Matthijs op het plan (P2), 2026-11-13.

- [F] `scripts/cluster/op.sh` deed alles na elkaar. In CI (run 43232894824): registry en kind 56s,
  images bouwen met SBOM en scan 1m52s, en de policy-controller met het fundament 1m57s, waarvan
  86s wachten op Keycloak. Pas daarna kwamen ondertekenen en de apps.
- [F] Bouwen, SBOM en scan hebben geen cluster nodig. Het OCI-artefact, de policy-controller en
  zijn regels gebruiken de digests van de eigen images niet: de regels noemen alleen het patroon
  `localhost:5001/uitvoeringsplatform/*`. Pushen heeft de registry nodig, ondertekenen de images
  in de registry en Keycloak (de bouwidentiteit).
- [F] De volgorde is nu:
  1. Na de controles vooraf start `op.sh` bouwen, SBOM en scan (`scripts/ci/images.sh`) op de
     achtergrond, in een eigen procesgroep. De uitvoer gaat naar `$STAAT/bouwen.log`.
  2. Intussen op de voorgrond: registry en kind, certificaten, de CA van Sigstore, CoreDNS,
     secrets, Flux, het OCI-artefact, de handtekening van de objectopslag en het fundament met
     Keycloak.
  3. Dan wacht `op.sh` op het bouwen, toont de log in één blok en pusht. Faalt het bouwen, dan
     stopt `op.sh` met die log, al bij het begin van de eerstvolgende stap.
  4. Dan ondertekenen en controleren, en pas daarna de apps. De volgorde van ADR-0023 blijft:
     fundament eerst, dan ondertekenen, dan de apps.
- [F] Stopt `op.sh` om een andere reden (een fout, Ctrl-C, SIGTERM), dan stopt een `trap` de hele
  procesgroep van het bouwen. Er blijft geen bouwproces achter.
- [F] Het script blijft werken met bash 3.2 op macOS: geen `wait -n` en geen associatieve arrays.
  Het bouwen schrijft zelf zijn exitcode in `$STAAT/bouwen.status`.
- [F] Getest zonder cluster en zonder Docker in `scripts/ci/test-cluster-op.sh` (in
  `pnpm controle`): nep-docker, -kind, -kubectl, -flux, -cosign en -curl voorin de PATH, en
  `images.sh` echt. De toets eist dat een bouwfout `op.sh` laat falen met de log in één blok, dat
  het bouwen tegelijk met kind loopt, dat pushen pas na het bouwen begint, en dat een fout in een
  clusterstap het bouwen stopt. Op de oude `op.sh` faalden de gevallen "tegelijk" en "geen
  weesproces".
- [A] Winst ongeveer 1 tot 1,5 minuut op de job `cluster`. Niet de volle 1m52s: Docker en kind
  delen de cores van de runner, dus bouwen en de start van het cluster vertragen elkaar wat. De
  echte winst staat in de regel "Klaar in ..." van de job `cluster`.
- [P] Pushen staat direct na het fundament, niet vlak voor het ondertekenen. Het bouwen is dan in
  de praktijk al klaar, en de stappen voor Keycloak en Fulcio zijn kort.

## Aanvulling (2026-11-13, herstel vergrendelt de audit; back-up alleen voor de eigenaar)

Akkoord van Matthijs op het werkpakket, 2026-11-13. Geen nieuw besluit: dit beschrijft wat de scripts nu
doen.

- [F] Er zat een race in `herstel.sh`. Het herstel zet eerst de auditregels apart
  (`create temp table audit_bewaard ...`) en daarna gooit `pg_restore --clean` de tabel `audit` weg. Een
  auditregel die de app daartussen schrijft, staat niet in de kopie en ook niet in de back-up. Die regel ging
  verloren, zonder melding. Dat botst met append-only (`security.md`, LES-0009). Getoetst op een
  wegwerp-postgres met twee sessies; er is nooit een echte regel verloren gegaan (alleen synthetische data).
- [F] Nu zet het herstel als eerste stap in dezelfde transactie de audit op slot
  (`lock table public.audit in exclusive mode`), vóór het apart zetten, als de tabel bestaat. Lezen kan dan
  nog, maar een insert van de app wacht tot het herstel klaar is. Daarna komt de insert in de teruggezette
  tabel terecht.
- [F] De SQL vóór en na het terugzetten staat in `scripts/cluster/herstel-sql.sh`, zodat
  `scripts/ci/test-herstel-audit.sh` hem zonder cluster toetst (in `pnpm controle`). De toets draait de SQL
  zoals `herstel.sh`: voor, de uitvoer van `pg_restore --clean` en na, in één `psql --single-transaction`.
  Na voor schrijft een tweede sessie een auditregel. De toets eist dat die insert wacht
  (`pg_blocking_pids`) en dat de regel er daarna staat. Op de oude SQL faalt hij op allebei. De toets
  vraagt de programma's van postgres op de machine (op de runner van CI: `/usr/lib/postgresql/<versie>/bin`).
  De hersteloefening in het cluster toetst de race niet: dat lukt daar niet zonder slaap.
- [A] Schrijft de app in een transactie eerst een andere tabel en dan de audit, dan kan dat met het herstel
  een deadlock geven: het herstel wacht op die tabel, de app op de audit. Postgres breekt dan een van beide af,
  en die transactie verandert niets. Er gaat niets verloren. Niet getoetst.
- [F] `back-up.sh` schrijft de back-up alleen voor de eigenaar (dreigingsmodel `verslag.md`, I7 en VS3
  stap 1): `umask 077` vóór het schrijven, zodat ook het tijdelijke `.deel` 600 is; de map met
  `mkdir -p -m 700`; en het script weigert een map die niet van de gebruiker is, ruimer dan 700, een symlink
  of met een ACL, vóór er iets geschreven is (ook de auditregel). `chmod 600` blijft als tweede laag. De
  controle (`controleer_back_upmap` in `gedeeld.sh`) leest modus en eigenaar uit `ls -ldn`, dat op Linux en
  macOS hetzelfde werkt, en werkt met bash 3.2. Getoetst zonder cluster in `scripts/ci/test-back-upmap.sh`;
  `oefen-herstel.sh` toetst in de job `cluster` dat de back-up 600 is en de map 700, en schrijft ook de
  kapotte back-up met `umask 077`.
- [F] Een bestaande map met andere rechten, bijvoorbeeld van een eerdere back-up, weigert het script nu met
  de melding om eerst `chmod 700` te doen.
- [Q] Versleutelen van de back-up (stap 2 van VS3) en een vaste plek blijven open.

## Aanvulling (2026-11-14, herstel uit een back-up van vóór een migratie: terugzetten en daarna migreren)

Besluit van Matthijs, 2026-11-13: variant B uit LES-0014, "terugzetten en daarna migreren". Status van het besluit:
besloten.

- [F] Tot nu toe zette `herstel.sh` de auditregels van na de back-up terug in het schema van de back-up. Was het
  schema sinds de back-up veranderd (een kolom of check op `audit`, een tabel met een foreign key), dan mislukte
  het herstel. Er veranderde niets, maar herstellen kon niet meer (LES-0014). #197 repareerde alleen de check
  `audit_actortype_geldig`.
- [F] Getoetst door een planagent op een wegwerp-postgres 16 met de echte Migrator van Kysely 0.29: de stappen
  hieronder werken in één transactie, en `Migrator` aanvaardt een `Transaction` en neemt dan geen eigen
  transactie.
- Het herstel loopt nu zo, in één transactie, als beheerrol (ADR-0012, aanvulling 2026-11-14):
  1. de audit op slot (`lock table public.audit in exclusive mode`, aanvulling 2026-11-13);
  2. de auditregels, de stand (de migraties in `kysely_migration`) en een vingerafdruk van het schema apart;
  3. `drop schema public cascade` en het schema opnieuw, met dezelfde eigenaar, grants en hetzelfde commentaar;
  4. de SQL van de back-up (de uitvoer van `pg_restore -f`, zonder `--clean`);
  5. `reset search_path`: de SQL van `pg_restore` zet hem leeg, en dan vinden de migraties hun tabellen niet;
  6. de migraties die de back-up nog niet had, met dezelfde migraties als `migreer`;
  7. controleren dat stand en schema gelijk zijn aan vóór het herstel; anders faalt het herstel;
  8. pas dan de bewaarde auditregels terug, met een expliciete kolomlijst;
  9. tellen wat afwijkt, de voorkeuren voor de kennisgeving melden, de teller van `audit.id` verder laten tellen,
     en een auditregel voor het herstel, zoals tot nu toe.

  Faalt een stap, ook een migratie, dan verandert er niets.
- [F] De stappen staan in TypeScript, in `apps/api/src/database/herstel.ts`, met de CLI
  `apps/api/src/database/herstel-cli.ts` naast `migreer-cli.ts`. De SQL rond het terugzetten
  (`scripts/cluster/herstel-sql.sh`) is weg. De CLI leest de SQL van de back-up van stdin.
- [F] node-pg kan geen `COPY ... FROM stdin`. `back-up.sh` maakt de back-up daarom met
  `pg_dump -Fc --inserts --rows-per-insert=1000` (honderd rijen sinds 2026-12-23, zie de aanvulling). Een back-up van vóór deze aanvulling (met `COPY`) weigert
  `herstel.sh` met een melding; maak dan eerst een nieuwe back-up. De stand van de back-up (de laatste migratie)
  staat in de uitvoer van `back-up.sh` en in de auditregel (tot 2026-12-07 in het doel, daarna in de handeling met het
  doel `gegevens veiligstellen`, ADR-0035).
- [F] `herstel.sh` maakt de SQL nog steeds eerst met `pg_restore -f` in de postgres-pod, zodat een kapotte back-up
  faalt voordat er iets verandert. Daarna gaat de SQL via een pipe naar een kortlevende pod (`kubectl run -i --rm`)
  met het image van `deploy/api` op digest, de secrets en de securityContext van de Job `migratie`,
  `enableServiceLinks: false` (LES-0004) en het label `app.kubernetes.io/name: herstel`. De NetworkPolicy laat die
  pod alleen naar postgres, en postgres laat hem binnen.
- [F] Een herstel in een wegwerpdatabase met een andere naam kan niet: 14 van de 19 migraties leiden de app-rol af
  uit `current_database()`. Het herstel gebeurt dus altijd in de database van de gemeente zelf.
- [F] Getoetst in `scripts/ci/test-herstel-schema.sh`, in de job `omgeving` (tegen postgres in compose): een
  back-up van één migratie terug en een van vóór migratie 0006, met na de back-up een auditregel per actortype via
  de auditopslag van de API; en een migratie die faalt, waarna niets veranderd is. `test-herstel-audit.sh` (in
  `pnpm controle`) toetst het slot nu met de CLI. `oefen-herstel.sh` loopt in de job `cluster` via de nieuwe weg.
- [F] Postgres schrijft een check uit een migratie soms anders dan na een back-up en herstel: `((a AND b) AND c)`
  tegen `(a AND b AND c)` (gezien op `kennisgevingvoorkeur_adres_geldig`, in `test-herstel-schema.sh`). De
  vergelijking van het schema in stap 7 slaat daarom alleen geneste AND, of geneste OR, met dezelfde operator plat
  (`platteGroepering` in `herstel.ts`). Al het andere blijft letterlijk, ook tekst tussen quotes. Een andere
  groepering, zoals `((a OR b) AND c)` tegen `(a OR (b AND c))`, ziet ze dus wel, net als een andere `varchar(n)`.
  Wijkt het schema af, dan noemt de melding de eerste regels die verschillen (alleen definities, geen gegevens).
  `test-herstel-schema.sh` vergelijkt het schema met dezelfde functie.
- [F] Wacht het herstel te lang op een lock (SQLSTATE `55P03`, als de pool een `lock_timeout` zet), dan verandert er
  niets en meldt herstel-cli "database bezet, probeer opnieuw".
- [F] `controleer-afscherming.sh` start een pod zoals de herstelpod, met een sonde: postgres open; Keycloak, de
  objectopslag en de API dicht. `test-herstel-schema.sh` toetst ook dat een back-up met `COPY` geweigerd wordt.
- [A] Een herstel duurt nu iets langer: de pod moet starten. Niet gemeten.

## Aanvulling (2026-12-02, de sonde van de herstelpod wacht tot het netwerkbeleid actief is)

- [F] Op 2026-12-02 faalde de job `cluster` één keer op de controle van de herstelpod (run 46843646661, eerste
  poging): de uitkomst was "open open dicht dicht" in plaats van "open dicht dicht dicht". De herstelpod kon bij
  Keycloak. De tweede poging, op dezelfde code, gaf de verwachte uitkomst.
- [F] De controle startte een verse pod, en de sonde probeerde de vier verbindingen meteen bij de start, tegelijk.
  De objectopslag en de API weigeren de herstelpod met hun eigen beleid voor binnenkomend verkeer. Keycloak laat
  poort 8443 van iedereen toe (`infra/k8s/base/basis/netwerkbeleid.yaml`); wat de herstelpod daar tegenhoudt, is
  alleen zijn eigen beleid voor uitgaand verkeer (`herstel`).
- [A] Dat beleid is voor een nieuwe pod niet meteen actief: er is een kort venster na de start. Het patroon past
  daarbij (alleen het doel dat van het uitgaande beleid afhangt, was open), maar de race is niet nagebootst.
- [F] Besluit van de eigenaar (Matthijs, 2026-12-02): de sonde wacht begrensd. Ze herhaalt de ronde tot de uitkomst de
  verwachte is en meldt daarna wat er is. Blijft een doel open, dan faalt de controle. Had de sonde meer dan één ronde
  nodig, dan staat dat in de uitvoer.
- [F] De grens: na tien seconden begint de sonde geen nieuwe ronde meer. De pauze (één seconde) en de ronde (hoogstens
  drie seconden, de time-out per verbinding) die dan al lopen, maakt ze af. Ze is dus na hoogstens ongeveer veertien
  seconden klaar, en de controle toetst "binnen ongeveer veertien seconden na de start", niet meer "direct". De
  time-out per verbinding wordt nooit korter: een trage verbinding die open is, telt nooit als dicht.
- [F] De sonde staat in `scripts/cluster/herstel-sonde.mjs` en is getest in `scripts/ci/test-herstel-sonde.mjs`
  (in `pnpm controle`): meteen goed, een doel dat open blijft (de sonde meldt open), een doel dat binnen de
  wachttijd dicht gaat, en een lege of ongeldige instelling (dan geldt de standaard).
- [F] De controle leest de uitvoer van de pod met `herstelpod_uitkomst` (`scripts/cluster/netwerkcontroles.sh`,
  getest in `scripts/ci/test-netwerkcontroles.sh`). Zonder uitkomst van de sonde toont ze de laatste regels van
  kubectl en de pod. Na meer dan één ronde noemt ze de oorzaak alleen als vermoeden, en alleen als de uitkomst klopt.
- [F] Wat dit betekent voor het echte herstel: het beleid voor uitgaand verkeer is een extra slot. herstel-cli praat
  alleen met postgres, en de pod heeft geen sleutel van de objectopslag (ADR-0030).
- [A] In het venster geldt voor de pod nog geen enkel beleid voor uitgaand verkeer, ook `standaard-weigeren` niet.
  Alleen het beleid voor binnenkomend verkeer van het doel houdt hem dan tegen. Bereikbaar is dan Keycloak, en ook
  wat buiten de namespace ligt en zelf geen beleid heeft, zoals de API-server van het cluster en het netwerk buiten
  het cluster. Dit volgt uit de aanname hierboven. Gemeten is alleen Keycloak, één keer.
- [Q] Moet de sonde ook een doel buiten de namespace toetsen? De andere pods hebben in `netwerkcontroles.sh` een
  controle op "internet (1.1.1.1:443)"; de herstelpod niet.
- [Q] Geldt hetzelfde venster buiten kind, met een ander netwerk? Niet onderzocht.
- [F] Besluit van de eigenaar (Matthijs, 2026-12-02): geen lesrecord voor deze fout.

## Aanvulling (2026-12-04, herstel weigert een back-up van een andere gemeente)

- [F] Drift-check #281: het herstel toetste niet of de back-up van dezelfde gemeente is. Wat een back-up van
  Heuvelstad in de database van Vlietdorp tegenhield, was een bijeffect: de grants aan `app_heuvelstad` lieten de
  controle op het schema (stap 7) falen, met de melding "het schema wijkt af". Een back-up zonder grants
  (`pg_dump --no-acl`) of een andere controle op het schema had dat gat geopend. ADR-0003: de scheiding tussen
  gemeenten geldt ook voor back-ups.
- [F] `herstel.ts` weigert nu een back-up van een andere gemeente, met `HerstelGeweigerd` en de melding "de back-up
  is van een andere gemeente", op twee plekken:
  1. vóór de transactie, op de SQL: een regel `GRANT` of `REVOKE` aan een databaserol van een andere gemeente
     (`eisGrantsVanGemeente`). De melding noemt de rol. Sinds 2026-12-29 geldt dat voor elke rol uit
     `rollen-per-gemeente.txt` (ADR-0050); ervoor alleen voor `app_<naam>` en `kennisgever_<naam>` (#416, LES-0037);
  2. na stap 5, nog in de transactie: een auditregel uit de back-up met een andere gemeente. Dat vangt een back-up
     zonder grants. Een back-up van `back-up.sh` heeft altijd een auditregel: die schrijft hem vóór `pg_dump`.
- [F] Beide controles kijken alleen naar namen van rollen en gemeenten, niet naar gegevens. Een regel met gegevens
  die toevallig met `GRANT` begint (tekst over meer regels), geeft hoogstens een weigering te veel, nooit een herstel
  te veel.
- [A] Een back-up zonder grants en zonder auditregels (geen uitvoer van `back-up.sh`) houdt nog steeds alleen de
  controle op het schema tegen: de grants van de gemeente ontbreken dan.
- [F] Getoetst in `test-herstel-schema.sh` (geval 5): een back-up van wegwerpgemeente A in wegwerpgemeente B, met en
  zonder grants, geeft de melding, en audit, schema en gegevens van B zijn niet veranderd. Zonder de twee controles
  faalt dat geval (de melding ontbreekt). De unittests van `eisGrantsVanGemeente` staan in `herstel.test.ts` (sinds 2026-12-23 zit
  die controle in `opdrachtenUit`, binnen de transactie, met de unittests in `back-up-sql.test.ts`; zie de laatste aanvulling).

## Aanvulling (2026-12-08, een pull request met alleen documentatie slaat `omgeving` en `images` over)

Akkoord van Matthijs op het plan (`docs/github-actions-kostenplan.md`, Q1 en Q4), 2026-12-08.

- [F] In de 30 dagen tot 2026-12-08 raakten 31 pull requests alleen `docs/` of een `.md` in de root.
  Ze draaiden 68 keer de volle pipeline; `omgeving` en `images` kostten daar 650 minuten (meting in
  het plan, via de API van GitHub).
- [F] Op een pull request slaan `omgeving` en `images` nu over als `scripts/ci/zware-jobs-nodig.sh`
  `nee` zegt. Dat script is andersom opgezet dan `cluster-nodig.sh`: het noemt wat mag overslaan, niet
  wat moet draaien. `nee` alleen als elk gewijzigd pad onder `docs/` valt of een `.md` in de root is.
  Eén pad daarbuiten, ook een `.md` in `apps/` of `infra/`: `ja`. Bij twijfel `ja`, op dezelfde manier
  als `cluster-nodig.sh`. Getest in `scripts/ci/test-zware-jobs-nodig.sh` (in `pnpm controle`).
- [F] Wat altijd blijft draaien, ook op een pull request met alleen documentatie: `controles`,
  `geheimen`, `kwetsbaarheden` en `sast`. Een geheim in een document wordt dus nog gevonden, en de
  unittests die `docs/context/` lezen (regel-ID's, feestdagen, de zeven onderwerpen, de
  voorbeeldcasussen) draaien in `controles`.
- [F] `cluster` verandert niet: daar beslist `cluster-nodig.sh`, en die zegt voor documentatie al
  `nee`.
- [A] Niets in `omgeving` of `images` leest `docs/`. Nagegaan op 2026-12-08: de build van de images
  ziet `docs/` niet (`.dockerignore`; de test bewaakt die regel), de integratietests noemen `docs/`
  alleen in commentaar, en `pnpm schermenboek --controle` leest en schrijft niets in
  `docs/ontwerp/schermen/`. Leest een zware job later wel iets uit `docs/`, dan hoort dat pad uit de
  regel.
- De ruil is dezelfde als bij `cluster`: een fout die de regel mist, komt hooguit één merge later
  boven, in de run op `main`. Daar draait alles. [P] (Sinds 2026-12-10 slaan de zware jobs na een merge met
  alleen documentatie ook op `main` over; zie de aanvulling van die datum.)
- [F] De job `wijzigingen` beslist nu voor drie groepen tegelijk: `cluster`, de zware jobs, en de
  scan van de images van anderen (ADR-0022, aanvulling 2026-12-08). De logica staat niet meer in de
  workflow maar in `scripts/ci/wijzigingen.sh` (ADR-0008), getest in `scripts/ci/test-wijzigingen.sh`
  op een wegwerprepository: een andere gebeurtenis dan `pull_request`, een diff die niet lukt, of een
  BASE of HEAD die geen volledige commit-SHA is, laat alles draaien. Alleen een volledige SHA gaat
  naar git, dus geen taknaam en geen optie.
- [F] `omgeving` en `images` hebben dezelfde vorm van `if` als `cluster`: `needs: wijzigingen` met
  `!cancelled()`, en ze draaien ook als `wijzigingen` niet slaagt.
- [F] `wijzigingen` draait op `ubuntu-slim`: één core in een container, $0,002 per minuut in plaats
  van $0,006 (prijspagina van GitHub, gelezen 2026-12-08). De job doet alleen `git diff` en bash en
  duurt tien seconden. Die runner is niet op een Ubuntu-versie vast te zetten; dat is de enige
  uitzondering op "de runner staat vast op ubuntu-24.04". Faalt de job, dan draait elke job die erop
  wacht.
- [F] De time-out van `omgeving` gaat van 15 naar 20 minuten. De job duurde half november gemiddeld
  284 seconden en op 7 en 8 december 676; hij groeit met elke specificatie en elk scherm. De
  structurele oplossing (per app toetsen wat geraakt is) staat in het plan als S1.
- [F] De labels van Dependabot starten de workflow niet meer opnieuw: Dependabot zet geen labels meer
  (ADR-0009, aanvulling 2026-12-08). Het type `labeled` blijft, voor het label `cluster`.

## Aanvulling (2026-12-09, `main` toetst niet opnieuw wat op de pull request al groen was)

Akkoord van Matthijs op het plan (`docs/github-actions-kostenplan.md`, Q3, en hoofdstuk 6 punt 1), 2026-12-09.

- [F] De ruleset van `main` eist dat een branch bij is met `main` voor hij erin mag (`strict`). De inhoud van
  `main` na de merge is daardoor gelijk aan die van de PR-head: bij alle 183 merges in de 30 dagen tot
  2026-12-08 was de tree van de merge die van de tweede ouder. De run op `main` toetste dus opnieuw wat
  minuten eerder al getoetst was: 4.042 van de 16.437 minuten (meting in het plan).
- [F] Op een push naar `main` slaat een job nu over als hij op de pull request al groen was op precies
  dezelfde inhoud. De job `wijzigingen` beslist dat per job, met `scripts/ci/al-groen.mjs`. Een job slaat
  alleen over als alles klopt:
  1. de push is precies één commit, een merge met twee ouders (de knop "Merge pull request");
  2. de branch was bij: de eerste ouder is een voorouder van de tweede (de PR-head);
  3. de tree van de merge is die van de PR-head;
  4. voor de PR-head is er een run van `ci.yml` op een pull request waarin deze job als laatste uitslag
     `success` heeft. Overgeslagen en afgebroken zijn geen uitslag; loopt er nog een job met die naam, dan
     draait hij;
  5. die uitslag is jonger dan 24 uur.
- [F] Bij twijfel draait de job: een squash, een rebase, een directe push, een push van meer commits, een
  merge waar met de hand iets aan is toegevoegd, een API die niet antwoordt, niet alles geeft of iets anders
  zegt dan verwacht, en een `wijzigingen` die faalt. Het script geeft pas een antwoord als het alles weet;
  een fout halverwege geeft geen half antwoord.
- [F] Waarom 2 en 3 samen genoeg zijn. De run van een pull request toetst de merge van de PR-head met `main`
  van dat moment. `main` schuift alleen op. Op elk moment tussen het maken van de PR-head en de merge was
  `main` dus een voorouder van de eerste ouder, en daarmee van de PR-head; de getoetste merge had dan de
  inhoud van de PR-head.
- [F] `cluster` draait op `main` als de pull request hem oversloeg: overgeslagen is geen uitslag. Dat is het
  vangnet uit de aanvulling van 2026-11-12, ongewijzigd. Hetzelfde geldt voor `omgeving` en `images` na een
  pull request met alleen documentatie (aanvulling 2026-12-08; sinds 2026-12-10 slaan ze dan ook op `main`
  over, zie de aanvulling van die datum). De regel "op `main` altijd" wordt: op `main`
  altijd, tenzij dezelfde inhoud op de pull request al groen was.
- [F] De grens van 24 uur kost op de gemeten periode niets: bij de merge was de groene run van de pull request
  in de helft van de gevallen hoogstens vier minuten oud, in 90% hoogstens 1,2 uur, en nooit ouder dan 9 uur.
  Hij is er voor een pull request die dagen groen staat en dan gemerged wordt: een scan van gisteren zegt
  niets over de kwetsbaarheden van vandaag.
- [F] Daarnaast draaien `kwetsbaarheden` en `images` dagelijks gepland, behalve op maandag, als de volle
  wekelijkse run draait (cron `37 5 * * 0,2-6`, ongeveer 90 minuten per maand). Een nieuwe kwetsbaarheid in
  wat al op `main` staat komt zo binnen een dag boven in plaats van binnen zeven. `wijzigingen` herkent de
  dagelijkse run aan precies die cron; een onbekende cron draait alles.
- [F] Elke job van `ci.yml` heeft nu dezelfde vorm: `needs: wijzigingen` en een `if` die de job laat draaien
  tenzij `wijzigingen` slaagt en voor die job uitdrukkelijk `nee` zegt. `wijzigingen` geeft per job een output
  (`ja` of `nee`); de output `zwaar` is vervallen. `images-van-anderen` krijgt buiten een pull request altijd
  `nee`. `scripts/ci/test-wijzigingen.sh` bewaakt dat `ci.yml` en `wijzigingen.sh` dezelfde jobs, dezelfde
  `if` en dezelfde cron noemen: een nieuwe job zonder regel in het script laat `pnpm controle` falen.
- [F] `wijzigingen` heeft het recht `actions: read` erbij, alleen om de runs en jobs van de pull request te
  lezen. Elke job start ongeveer een halve minuut later, ook op een pull request; wachten kost geen minuten.
- [F] Getest in `scripts/ci/test-al-groen.sh` (in `pnpm controle`) op een wegwerprepository met een nep-`gh`,
  vooral op wat het script moet weigeren (LES-0007). Nagegaan door elke bewaking één voor één uit te zetten:
  elke keer faalt een geval. Tegen de echte API geprobeerd op de merges `3bd5e82` (2026-12-07) en `8007bc5`
  (2026-12-08): de eerste is ouder dan 24 uur en slaat niets over, de tweede alles behalve `cluster`, die op
  de pull request oversloeg.
- [A] De run die telt, was voor een pull request naar `main`. Een pull request naar een andere tak die
  daarna zonder nieuwe commit naar `main` is omgezet, is niet te onderscheiden: de API geeft na de merge de
  basis van de run niet meer. De verplichte checks van GitHub kijken op dezelfde manier naar de laatste
  uitslag op de head; het gat is dus niet nieuw.
- [A] `ubuntu-slim` heeft `node` en `gh`. Ontbreekt er een, dan draait op `main` alles; de log van
  `wijzigingen` noemt de versies.
- Gevolg: een groen vinkje bij een commit op `main` betekent voortaan "getoetst op de pull request, op
  dezelfde inhoud". De samenvatting van `wijzigingen` noemt per job de run waarnaar hij verwijst. De SBOM
  van die inhoud staat bij de run van de pull request, niet bij die op `main`; er wordt niets uit dat
  artefact gepubliceerd.
- Risico: een fout in het script laat `main` ongetoetst. Daartegenover staan de tests, de wekelijkse volle
  run, en dat dezelfde inhoud al groen was. [P]
- [Q] Een mislukte geplande run meldt GitHub alleen per mail aan wie de cron het laatst wijzigde. Wie ziet
  een dagelijkse scan die faalt? De scan van de images van anderen maakt daarvoor een issue; deze nog niet.
- Omkeerbaarheid: hoog. In `scripts/ci/wijzigingen.sh` de tak `push)` weghalen: dan draait op `main` weer
  alles.

## Aanvulling (2026-12-09, de poort: de zware jobs alleen als de pull request gemerged kan worden)

Akkoord van Matthijs op het plan (`docs/github-actions-kostenplan.md`, S2), 2026-12-09.

- [F] Gemeten op de 30 dagen tot 2026-12-08, de pull requests met code (136 gemerged, 447 runs, 6.357 minuten
  aan `omgeving`, `cluster` en `images`): bij 107 van de 136 is de branch na de laatste eigen commit nog
  bijgewerkt met `main`. De volle run op die laatste eigen commit is dus meestal niet de run die telt.
  Per soort run:

  | Soort run | Runs | Minuten |
  | --- | --- | --- |
  | Een eigen commit vóór de laatste | 92 | 1.158 |
  | Een commit die is weggeschreven, of een pull request die niet gemerged is | 79 | 868 |
  | De laatste eigen commit, de branch liep toen achter op `main` | 41 | 644 |
  | De laatste eigen commit, de branch was bij, later toch bijgewerkt | 73 | 967 |
  | Bijgewerkt met `main`, daarna ingehaald door een volgende merge | 26 | 353 |
  | De laatste run voor de merge | 136 | 2.367 |

- [F] Op een pull request slaan de zware jobs nu over zolang GitHub de merge toch weigert. De job
  `wijzigingen` beslist dat met `scripts/ci/poort.mjs`, na de paden. De poort is dicht als:
  1. de pull request een draft is: een draft kan niet gemerged worden; of
  2. de pull request naar `main` gaat en achterloopt op `main`: de ruleset eist dat de branch bij is
     (`strict`).
- [F] Zwaar zijn `omgeving`, `cluster`, `images` en `images-van-anderen`. `controles`, `geheimen`,
  `kwetsbaarheden` en `sast` draaien op elke push, ook op een draft.
- [F] Met het label `volle-run` is de poort open, ook op een draft of een branch die achterloopt. Dat is er
  voor wie de zware jobs eerder wil zien; een agent in de cloud heeft geen Docker en kan `omgeving` alleen
  in CI draaien. Het label `cluster` werkt als voorheen en gaat boven de poort.
- [F] `ci.yml` start ook op `ready_for_review`: zet iemand de draft op "klaar voor review", dan draait de
  volle run op dezelfde commit, als de branch bij is. Werkt iemand een branch bij met `main`, dan is dat een
  nieuwe commit en draait de volle run daarop. Voor wie merget verandert er niets: bijwerken, wachten op
  groen, mergen.
- [F] De poort leest de pull request live uit de API, niet uit de gebeurtenis. Een run die opnieuw gestart
  wordt, krijgt de gebeurtenis van toen; en `base.sha` in de gebeurtenis is niet de stand van `main` van nu
  (nagegaan op #414: `base.sha` was 55 commits oud). Achterlopen komt uit `compare/main...<head>`
  (`behind_by`), en telt alleen als de status daarbij past.
- [F] Bij twijfel is de poort open: een API die niet antwoordt of iets anders zegt dan verwacht, een pull
  request die intussen op een andere commit staat, een antwoord zonder labels (dan is `volle-run` niet uit te
  sluiten), een `poort.mjs` dat faalt of iets anders zegt dan `open` of `dicht`. Twijfel over de paden laat
  alles draaien zonder de poort te vragen. Buiten een pull request bestaat de poort niet.
- [F] Een overgeslagen job telt als geslaagd. Dat is hier veilig om twee redenen. GitHub weigert de merge
  zelf, om precies de reden waarom de poort dicht is. En `main` slaat alleen over wat op dezelfde inhoud echt
  geslaagd is (aanvulling hierboven): overgeslagen is geen uitslag. Na "klaar voor review" staan de oude
  vinkjes er nog tot de nieuwe run begint, enkele seconden. Wie in die seconden merget, krijgt op `main` de
  volle run alsnog. Na het bijwerken met `main` is er geen gat: de nieuwe commit heeft nog geen uitslagen.
- [A] `strict` blijft aan in de ruleset van `main`. Wie dat uitzet, haalt eerst voorwaarde 2 weg uit
  `poort.mjs`: anders is een pull request die achterloopt te mergen met overgeslagen jobs. `main` toetst het
  dan alsnog, maar pas na de merge. Voor een pull request naar een andere tak telt alleen de draft.
- [A] Opbrengst: 1.900 tot 2.600 minuten per 30 dagen (11 tot 15 procent van de nulmeting van 17.056).
  De bovengrens: elke run vóór de laatste eigen commit op een draft (1.158 en 868), plus de runs op een
  branch die achterliep (644, en 53 van de ingehaalde). De ondergrens rekent met één herstelcommit na
  "klaar" per pull request. Eraf: de keren dat een fout pas aan de poort boven komt en een extra volle run
  kost. Zonder één draft levert voorwaarde 2 alleen ongeveer 1.100 minuten op. Het plan noemde 3.000; dat
  ging ervan uit dat de run bij "klaar" de laatste was. De 967 minuten van "bij, later toch bijgewerkt" haalt
  alleen een merge queue weg.
- [Q] Biedt de ruleset van `main` de regel "Require merge queue" aan? De documentatie zegt niet of dat kan
  op een privé-repository van een persoonlijk account. Zo ja, dan is dat de betere vorm van de poort.
- Werkwijze voor wie een pull request maakt (ook in `CLAUDE.md`): openen als draft; "klaar voor review" als
  het werk af is en de lichte jobs groen zijn; daarna `main` niet zelf binnenhalen. Dat laatste is het
  omgekeerde van de spelregel in het plan: bijwerken start de volle run, en die hoort bij wie merget, één
  pull request tegelijk.
- [F] `wijzigingen` heeft het recht `pull-requests: read` erbij, alleen om de pull request te lezen.
- [F] Getest in `scripts/ci/test-poort.sh` en `scripts/ci/test-wijzigingen.sh` (in `pnpm controle`) met een
  nep-`gh` en een nep-`node`, vooral op wat de poort open moet laten (LES-0007). Nagegaan door elke
  bewaking één voor één uit te zetten: elke keer faalt een geval, behalve bij drie die alleen een andere
  reden voor `open` geven. Tegen de echte API geprobeerd op #414 en #162 (achter op `main`: dicht) en op een
  gemergde pull request (twijfel: open).
- [F] Wat na de merge van #418 bleek, bij de aanvulling hierboven: `ubuntu-slim` heeft `node` (v24.22.3) en
  `gh` (2.106.0), en de eerste run op `main` (merge `73142b5`) sloeg alle jobs over; alleen `wijzigingen`
  draaide, 15 seconden.
- Risico: een fout in een zware job komt later boven, aan de poort in plaats van bij de eerste push. In de
  meting faalde in ongeveer 1 op de 14 runs alleen een zware job. De scan van de images (Trivy) draait niet
  meer op elke push, wel voor elke merge op precies de inhoud die op `main` komt, en dagelijks op `main`. [P]
- Gevolg: een groene pull request die een draft is of achterloopt, heeft de zware jobs niet gedraaid. De
  samenvatting van `wijzigingen` zegt of de poort open of dicht is, waarom, en hoe je de volle run krijgt.
- Omkeerbaarheid: hoog. In `scripts/ci/wijzigingen.sh` het blok van de poort weghalen: dan beslissen op een
  pull request weer alleen de paden.

## Gevolgen

- Positief: de hele omgeving staat in de repository en is zonder externe accounts op te bouwen
  en weg te gooien; de doeltijd maakt "reproduceerbaar" meetbaar.
- Positief: NetworkPolicies en securityheaders dichten M3 en een deel van M5.
- Negatief: drie tools erbij op de machine van de ontwikkelaar. Het cluster vraagt ongeveer 2,2 GiB
  geheugen in Docker (gemeten, zie de aanvulling); de eerdere schatting van 6 tot 8 GB was te
  ruim. [F]
- Negatief: variant 1 bewijst GitOps vanaf de repository, niet vanaf een gedeelde Git-server.
- Negatief: geen TLS tussen pods; geen afdwinging van handtekeningen in het cluster (na week 4).
- Aanvulling (2026-11-12, #157 en #171): de regel hierboven is ingehaald. [F]
  - Handtekeningen worden nu afgedwongen in het cluster, met de policy-controller van Sigstore
    (ADR-0023).
  - TLS loopt nu ook naar de objectopslag (`OBJECTOPSLAG_URL=https://objectopslag:8443`, ADR-0030)
    en van de kennisgever naar Mailpit (`SMTP_TLS=ja`, Mailpit eist TLS, ADR-0031), naast TLS aan
    de rand, naar Keycloak en naar postgres.
  - Nog http binnen het cluster: van de BFF naar de API (`API_URL=http://api:3000`, dreigingsmodel
    M5), en van nginx in werkplek en portaal naar hun eigen BFF (`BFF_URL=http://bff:3001` en
    `http://bff-portaal:3001`). NetworkPolicies beperken die verbindingen.
- [Q] Of de PoC de Haven-standaard (B-005) haalt, is hiermee nog niet getoetst.
- Omkeerbaarheid: hoog. Manifests zijn standaard Kubernetes; kind is te vervangen door elk ander
  cluster, Flux-variant 2 is een andere bron in dezelfde Kustomization.

## Aanvulling (2026-12-10, `main` slaat de zware jobs over na een merge met alleen documentatie)

Akkoord van Matthijs op het voorstel, 2026-12-10.

- [F] Na de aanvullingen van 2026-12-08 en 2026-12-09 sloeg een pull request met alleen documentatie
  `omgeving`, `images` en `cluster` over, maar draaiden die drie na de merge alsnog op `main`: overgeslagen is
  geen uitslag. In de 30 dagen tot 2026-12-08 kostte dat 990 minuten op `main`, voor 35 merges
  (`docs/github-actions-kostenplan.md`, hoofdstuk 3, "Ontbrekende padfilters").
- [F] Op een push naar `main` vergelijkt `scripts/ci/wijzigingen.sh` nu de vorige commit van `main` (`VOOR`) met
  de nieuwe (`SHA`). Is elk gewijzigd pad documentatie, dan slaan `omgeving`, `images` en `cluster` over. De
  regel is dezelfde als op de pull request: `scripts/ci/zware-jobs-nodig.sh`, dus `docs/` en een `.md` in de
  root.
- [F] `controles`, `geheimen`, `kwetsbaarheden` en `sast` vallen er niet onder. Die draaien op de pull request
  altijd, en slaan op `main` alleen over als ze daar al groen waren op dezelfde inhoud (aanvulling
  2026-12-09). `controles` leest `docs/adr/` en `docs/context/` (regels en golden cases).
- [F] De vergelijking is de inhoud van `VOOR` tegen die van `SHA`, niet de commits ertussen: het gaat om wat
  er anders staat dan toen `main` voor het laatst getoetst is. De regel hangt niet af van `al-groen.mjs` en
  geldt ook voor een squash of een directe push.
- [F] Bij twijfel draaien de jobs: een andere tak dan `main`, een `VOOR` of `SHA` die geen volledige commit-SHA
  is of niet in de repository staat (ook de nullen van een nieuwe tak), een diff die faalt, een push zonder
  gewijzigd pad, een regel die geen gewoon pad is, en elk antwoord van `zware-jobs-nodig.sh` dat niet precies
  `nee` is. Buiten een push geldt de regel niet: de wekelijkse en de handmatige run draaien alles.
- [A] Geen van de drie jobs leest `docs/` of een `.md` in de root. Voor `omgeving` en `images` nagegaan op
  2026-12-08 (aanvulling van die datum). Voor `cluster` nagegaan op 2026-12-10: `scripts/cluster/`,
  `scripts/ci/cluster*.sh`, `infra/k8s/` en `infra/images/` noemen `docs/` niet, de build van de images ziet
  `docs/` niet (`.dockerignore`), en `tests/` noemt `docs/` alleen in commentaar en in het schermenboek, dat
  niet in `cluster` draait. Leest een zware job later wel iets uit `docs/`, dan hoort dat pad uit de regel.
- [A] De vorige commit van `main` is getoetst: elke push naar `main` krijgt een eigen run (de
  concurrency-groep per commit).
- Gevolg: een groen vinkje bij een commit op `main` met alleen documentatie zegt niets nieuws over `omgeving`,
  `images` en `cluster`. Was de run van de vorige commit rood op een van die drie, dan blijft dat zo en toont
  deze commit het niet opnieuw.
- Risico: een fout die de regel mist, komt niet meer bij de volgende merge boven, maar bij de volgende pull
  request met code (daar draaien de zware jobs op de hele inhoud) of in de wekelijkse volle run. [P]
- [A] Opbrengst: ongeveer 21 minuten per merge met alleen documentatie (gemiddelde duur op `main` in de
  nulmeting: `cluster` 653, `omgeving` 460 en `images` 111 seconden, per job naar boven afgerond).
- [F] Getest in `scripts/ci/test-wijzigingen.sh` (in `pnpm controle`), vooral op wat moet blijven draaien
  (LES-0007). Geprobeerd op de merge `7c3d6db` (2026-12-10, twee paden onder `docs/`): `omgeving`, `images` en
  `cluster` krijgen `nee`.
- Omkeerbaarheid: hoog. In `scripts/ci/wijzigingen.sh` het blok "Alleen documentatie" in de tak `push)`
  weghalen: dan draaien de zware jobs na elke merge die ze op de pull request oversloeg.

## Aanvulling (2026-12-12, het schermenboek in een eigen job)

Akkoord van Matthijs op het voorstel, 2026-12-12.

- [F] `omgeving` duurde 16:04 bij een limiet van 20 minuten (run 48982123571, commit `e5fd104`). Daarvan was
  1:47 de stap "Schermenboek controleren", en ongeveer een minuut de opzet (checkout, pnpm, Node, install en
  Chromium). De job groeit met elke specificatie.
- [F] `pnpm schermenboek --controle` gebruikt niets van de omgevingstest: geen Docker, geen database, geen
  Keycloak. Het stond in `omgeving` omdat die job Chromium al had (#266).
- [F] Het schermenboek is nu een eigen job `schermenboek` in `ci.yml`, met dezelfde opzet en een limiet van
  10 minuten. De stap is uit `omgeving` weg.
- [F] De job is zwaar en volgt dezelfde regels als `omgeving`, zodat de dekking niet verandert: achter de poort
  (`ZWAAR`), op een pull request dezelfde vraag aan `scripts/ci/zware-jobs-nodig.sh`, op `main` `al-groen.mjs`
  en de regel voor alleen documentatie (`ALLEEN_DOCUMENTATIE`), en niet in de dagelijkse schedule.
- [A] `schermenboek --controle` leest `docs/` niet en schrijft er niets: zonder `--controle` schrijft het in
  `docs/ontwerp/schermen/`, met `--controle` opent het alleen de schermen.
- De ruil: `omgeving` is ongeveer twee minuten korter en een rood schermenboek en een rode omgevingstest zijn
  apart te zien. De opzet draait een keer extra: [A] ongeveer een minuut meer betaalde tijd per volle run
  (per job naar boven afgerond: 3 minuten erbij, 2 eraf).
- [Q] De ruleset van `main` eist de checks bij naam. `schermenboek` moet daar bij, anders kan een pull request
  mergen met een rood schermenboek. Dat is een instelling van de eigenaar, niet van de repository.
- [F] Getest in `scripts/ci/test-wijzigingen.sh` (in `pnpm controle`): de job staat in `JOBS` en `ZWAAR`, heeft
  dezelfde `needs` en `if`, en slaat over waar `omgeving` overslaat.
- Omkeerbaarheid: hoog. De stap terug in `omgeving`, en de job, de output en de regels in `wijzigingen.sh` weg.

## Aanvulling (2026-12-12, `cluster` draait op een pull request een selectie van de scenario's)

Akkoord van Matthijs op het voorstel, 2026-12-12.

- [F] `cluster` duurde 19:01 bij een limiet van 30 minuten (de groene run op commit `d2d130c` van pull request
  457), waarvan ongeveer 7:31 de scenario's via de browser: 117 scenario's, ongeveer 3,8 seconden per scenario.
  `omgeving` draait dezelfde 117 scenario's via de browser op elke pull request, onder dezelfde headers van nginx.
- [F] `cluster` draait de scenario's uit `IN_HET_CLUSTER` in `tests/scenarios.ts` (24 van de 117), met
  `SCENARIOS=cluster` (`tests/cucumber.mjs`). Alleen precies die waarde beperkt de run; `pnpm cluster:specificaties`
  zonder `SCENARIOS` draait alles, zoals voorheen.
- [F] Alle scenario's draaien in `cluster`:
  - als de pull request een pad onder `infra/` of `scripts/cluster/` raakt (de uitrol zelf; sinds 2026-12-25 zonder de
    scripts voor herstel en de oefeningen, zie die aanvulling);
  - met het label `cluster` op de pull request;
  - in de wekelijkse schedule en bij een handmatige run.
  Een pull request die de uitrol niet raakt en een push naar `main` krijgen de selectie. `scripts/ci/wijzigingen.sh`
  beslist met de output `cluster_scenarios` (`cluster` of `alle`); het label leest `ci.yml` zelf. Bij twijfel
  alles: geen gewijzigd pad, een diff die faalt, een regel die geen gewoon pad is, een andere tak, een onbekende
  gebeurtenis, of een job `wijzigingen` die faalt.
- [F] Het label `volle-run` geeft niet alle scenario's: het opent alleen de poort.
- [F] Axe (elk scherm van werkplek en portaal, elke schending van de CSP faalt), `terug-na-uitloggen`,
  `vol-verslag`, de afscherming, de inloglimiet en de hersteloefening draaien in `cluster` zoals voorheen.
- [F] `scripts/cluster/specificaties.sh` zet in de log en in de samenvatting van de job welke set draaide. Een
  groene `cluster` met de selectie is geen bewijs voor de andere scenario's in het cluster (LES-0003).
- [F] Limieten: `cluster` 20 minuten met de selectie en 30 met alles, op dezelfde voorwaarde als `SCENARIOS`.
- [A] De selectie duurt ongeveer anderhalve minuut, `cluster` dan ongeveer 13 minuten. Te meten op de eerste runs.
- De ruil: een fout die alleen in het cluster optreedt en alleen een scenario buiten de selectie raakt, komt
  hooguit een week later boven, in de wekelijkse run op `main`. Een fout in de uitrol zelf raakt elk scenario en
  vindt de selectie ook. [A] Wat aan één route hangt (een body boven de grens van nginx, een bestand dat niet in
  het image zit, een verbinding die het netwerkbeleid tegenhoudt), kan de selectie missen; daarom draait een
  pull request die de uitrol raakt alles. Niet geteld hoe vaak zo'n fout eerder alleen in het cluster optrad.
- [F] `tests/scenarios.ts` en `tests/cucumber.mjs` staan nu in `scripts/ci/cluster-nodig.sh`: wie de selectie
  verandert, draait `cluster`.
- [F] Getest in `scripts/ci/test-wijzigingen.sh` (de output, en dat de limiet en `SCENARIOS` in `ci.yml` aan
  dezelfde voorwaarde hangen), `scripts/ci/test-cluster-nodig.sh` en `scripts/ci/test-controles.sh` (de
  bewaking van de selectie, ADR-0006, aanvulling 2026-12-12).
- Omkeerbaarheid: hoog. `SCENARIOS` uit `ci.yml` weg: dan draait `cluster` weer alles.

## Aanvulling (2026-12-21, de omgevingstest in twee jobs)

Keuze van Matthijs op het voorstel, 2026-12-21: eerst korter maken, niet de limiet verhogen; splitsen in twee jobs.

- [F] `omgeving` brak op pull request 504 af op de limiet van 20 minuten (run 50795478702, commit `9f8b2a7`).
  Elke controle slaagde; het script was klaar na 19:56. Per deel: opzet en compose 1:54, migreren, integratietests
  en herstel 2:11, de specificaties via de API 1:13, de BFF's 0:28, de specificaties via de browser 9:25 (119
  scenario's, mediaan 3,5 seconden, één wachtte 35 seconden op de inloglimiet), axe en de rest 4:45.
- [F] De job groeit met elke specificatie: 16:04 op 2026-12-12 (117 scenario's via de browser, toen 7:26), en
  stap 10 brengt er nog drie via de browser bij.
- [F] De omgevingstest draait nu in twee jobs, elk met een eigen omgeving. `scripts/ci/test-omgeving.sh` leest
  `OMGEVING_DEEL`:
  - `basis`, de job `omgeving`: alles behalve de specificaties via de browser. Dus compose, de scheiding tussen
    gemeenten, migreren, de integratietests van API en BFF, het herstel, de specificaties via de API, de
    kennisgever en de ketenverzender, axe op werkplek en portaal, Terug na uitloggen en wegklikken uit het verslag.
  - `browser`, de nieuwe job `omgeving-browser`: de omgeving opzetten (compose, de scheiding, de secrets, migreren,
    bouwen, API, BFF's, werkplek en portaal starten) en dan alleen de specificaties via de browser, met de
    ketenverzender ernaast.
  - zonder, of `alles`: alles in één omgeving, zoals voorheen. Dat draait `pnpm controle:omgeving`.
  Een andere waarde faalt met exitcode 2, voor er iets start.
- [F] Samen draaien de twee jobs precies wat `alles` draait. Het opzetten en de goedkope controles van de
  omgeving zelf (gezond, de scheiding, de secrets, `GET /gereed`) doen ze allebei. De controle dat de tests geen
  lidmaatschap van een team achterlaten, doet elke job over de eigen tests.
- [F] Niet tegelijk in één omgeving, en dus niet parallel binnen één job: de testgebruikers en de inloglimiet van
  de BFF zijn gedeeld (LES-0011, LES-0016). Twee omgevingen delen niets.
- [A] Duur: `omgeving` ongeveer 11 minuten, `omgeving-browser` ongeveer 13. Beide met een limiet van 20 minuten.
  Te meten op de eerste volle run.
- [A] Kosten: het opzetten draait een keer extra, ongeveer 4 betaalde minuten meer per volle run (24 in plaats
  van 20, per job naar boven afgerond). Te meten op de eerste volle run.
- [F] `omgeving-browser` is zwaar en volgt dezelfde regels als `omgeving`, zodat de dekking niet verandert:
  achter de poort (`ZWAAR`), op een pull request dezelfde vraag aan `scripts/ci/zware-jobs-nodig.sh`, op `main`
  `al-groen.mjs` en de regel voor alleen documentatie (`ALLEEN_DOCUMENTATIE`), en niet in de dagelijkse schedule.
  De output heet `omgeving_browser`; `al-groen.mjs` noemt de job zoals hij in `ci.yml` heet, en `wijzigingen.sh`
  vergelijkt daarmee.
- [F] De volgorde is anders dan in één job: axe en Terug na uitloggen draaien nu zonder de specificaties via de
  browser ervoor, en de specificaties via de browser zonder de integratietests en de specificaties via de API
  ervoor. Dat hoort te kunnen: een test zet zelf de toestand die hij toetst (LES-0011). In `cluster` draaien de
  specificaties via de browser al zonder de integratietests ervoor.
- [Q] De ruleset van `main` eist de checks bij naam. `omgeving-browser` moet daar bij, anders kan een pull request
  mergen terwijl de specificaties via de browser rood zijn of niet gedraaid hebben. Dat is een instelling van de
  eigenaar, niet van de repository.
- [F] De maat "Duur van `omgeving`" uit `scripts/ci/actions-verbruik.mjs` (kostenplan, hoofdstuk 7) telt vanaf nu
  alleen de job `omgeving`, dus zonder de specificaties via de browser. Het overzicht per job noemt
  `omgeving-browser` apart. De maat is niet aangepast.
- [F] Getest in `scripts/ci/test-wijzigingen.sh` (in `pnpm controle`): de job staat in `JOBS`, `ZWAAR` en
  `ALLEEN_DOCUMENTATIE`, heeft dezelfde `needs` en `if`, slaat over waar `omgeving` overslaat, de twee jobs geven
  elk hun eigen `OMGEVING_DEEL` mee, en het script weigert een deel dat het niet kent.
- De ruil: elke job houdt ruimte onder de limiet en een rode browserrun is apart te zien en apart opnieuw te
  draaien. Het opzetten kost twee keer tijd, en er is een check meer om op te wachten.
- Omkeerbaarheid: hoog. `OMGEVING_DEEL` uit de job `omgeving` weg en de job `omgeving-browser`, de output en de
  regels in `wijzigingen.sh` weg: dan draait `omgeving` weer alles.

## Aanvulling (2026-12-23, de herstelproef vraagt het schema welke tabellen er zijn)

- [F] Platformaudit, AUD-040: geen herstelproef zette een rij in een van de 24 tabellen van Jeugd, en niets merkte dat op
  (LES-0010). Het besluit over back-up en herstel verandert niet; deze aanvulling gaat alleen over het bewijs.
- [F] `scripts/ci/test-herstel-zaken.sh` draait in `pnpm controle`, op een wegwerpgemeente in een eigen wegwerp-postgres. Eén
  Wmo-zaak en één Jeugdzaak hebben samen een rij in elke tabel; na back-up, verlies en herstel is per tabel de inhoud gelijk.
  De uitvoer noemt welke tabellen de proef raakt en welke zijn uitgezonderd, met de reden.
- [F] De proef leest de tabellen uit het schema. Een nieuwe tabel zonder rij, een uitzondering zonder reden en een uitzondering
  die niet meer klopt, laten hem falen; het script toetst dat zelf met een tabel die alleen in de wegwerpgemeente bestaat.
- [F] `oefen-herstel.sh` zet dezelfde Jeugdzaak neer (`scripts/cluster/herstelzaken.sh`), bootst het verlies ook na voor
  `jeugdaanvraag`, en haalt daarna alleen de eigen zaak weg.
- Buiten deze proef: de volledige zaak in een back-up van vóór een migratie (`test-herstel-schema.sh` toetst dat met een
  kleiner merkteken), en het volledige verlies van de database (AUD-038).
- De ruil: wie een tabel toevoegt, vult ook de proefzaak aan. Dat is de bedoeling.
- Omkeerbaarheid: hoog; de stap uit `scripts/ci/alles.sh` en de Jeugdzaak uit de oefening weg.

## Aanvulling (2026-12-23, na een herstel heeft niemand meer toegang dan vlak ervoor)

- Status: besloten. Akkoord van Matthijs op 2026-12-23 ("Nooit meer toegang dan vlak ervoor").
- [F] Platformaudit, AUD-005, nagespeeld op `f2a31df` met de use cases van de API: een ouder die na de back-up was geblokkeerd,
  een teamleider van wie het lidmaatschap was beëindigd en een consulent van wie de zaken waren overgedragen, konden na het
  herstel weer bij de zaak. De uitvoer van het herstel zei daar niets over.
- Besluit: na een herstel kan niemand bij een zaak waar hij er vlak vóór het herstel niet bij kon. `herstel-toegang.ts` doet dat in
  de transactie van het herstel, na de migraties en het opnieuw vernietigen:
  - blokkades en opheffingen van na de back-up komen terug (ADR-0043, aanvulling);
  - lidmaatschappen van na de back-up beëindigd, eindigen opnieuw (ADR-0035, aanvulling);
  - een zaak die daarna naar een ander ging, staat weer bij die ander (R-010, R-041 van jeugd).
- **Het herstel weigert** en verandert niets als het de toegang niet kan bewaken. De beheerder bevestigt dan uitdrukkelijk:
  - een blokkade hoort bij een aanvraag die na de back-up ontstond, en dezelfde ouder heeft voor dat kind geen andere aanvraag. De
    melding noemt de nummers; per aanvraag `--blokkade-vervalt=<aanvraag>`.
  - [P] de database kent de back-up niet: de laatste auditregel van de back-up staat er niet in, omdat de database leeg is of opnieuw
    begon. Ze weet dan niet wat er na de back-up is ingetrokken. Met `--toegang-uit-back-up` geldt de toegang uit de back-up. Dit
    lost het volledige verlies van een database niet op (AUD-038); het maakt de keuze alleen zichtbaar.
- [P] Waren de zaken vóór het herstel kwijt en de audittrail niet, dan beslist de audittrail: een blokkade die daarin het laatst
  staat, geldt weer, en een zaak die na de back-up naar een ander ging, heeft niemand tot de teamleider haar toewijst. Een opheffing
  leidt het herstel nooit alleen uit de audittrail af.
- **Audit** (actortype `beheer`, doel `gegevens veiligstellen`): een regel per teruggezette blokkade of opheffing, per zaak met een
  teruggezette of ingetrokken toewijzing, per vervallen blokkade, en een `raadplegen` per getoond team en per getoonde aanvraag. Het
  opnieuw beëindigen van een lidmaatschap houdt het doel `toegang inrichten`, via de trigger van migratie 0026.
- De uitvoer noemt aantallen en interne nummers, geen naam en geen reden.
- Buiten dit besluit: wat verder na de back-up is vastgelegd, is na een herstel weg, ook als het een handeling tegenhield. Een
  ingetrokken aanbieding ligt dan weer bij de besluitvormer, en een gesloten Jeugddossier is weer open voor wie het had.
- [F] Getoetst in `scripts/ci/test-herstel-toegang.sh` (in `pnpm controle`): lezen en handelen via de use cases, de stand, de audit,
  de uitvoer, een tweede herstel, een tweede gemeente en wat het herstel moet weigeren (GC-196, GC-197).
- De ruil: de beheerder voegt leden van na de back-up zelf opnieuw toe. Dat is de prijs van dicht bij twijfel.
- Omkeerbaarheid: hoog; er is geen migratie.

## Aanvulling (2026-12-23, het herstel leest de back-up als stroom)

- [F] Platformaudit, AUD-006, nagespeeld op de code van daarvóór: herstel-cli las de hele back-up in het geheugen. Binnen de limiet van
  de herstelpod (256 MiB) lukte een herstel met 100.000 auditregels, en werd het proces bij 300.000 gestopt. De database bleef zoals
  ze was, maar terugzetten kon niet meer. Het besluit over back-up en herstel verandert niet: één transactie, als beheerrol.
- [F] herstel-cli voert de SQL nu opdracht voor opdracht uit, zoals ze binnenkomt (`apps/api/src/database/back-up-sql.ts`), in dezelfde
  transactie als eerst. Het piekgebruik hangt niet meer af van de grootte van de back-up, alleen van de grootste INSERT. Dezelfde invoer
  als eerst wordt geweigerd, met dezelfde meldingen.
- [F] Gevolg voor de volgorde: dat het slot van pg_dump ontbreekt, een grant aan een rol van een andere gemeente en een verdwaald
  psql-commando blijken pas onderweg, binnen de transactie, en niet meer ervóór. Dan gaat de transactie terug. Een opdracht over de
  transactie zelf (`COMMIT`) weigert het herstel daarom ook; pg_dump schrijft die niet.
- [P] De audit staat op slot terwijl de back-up binnenkomt. Daarom begint de transactie pas als de eerste opdracht er is, en stopt het
  herstel met een fout als er 60 seconden niets komt.
- [F] `back-up.sh` zet honderd in plaats van duizend rijen in een INSERT. Met duizend rijen van 54.000 tekens kwam het piekgebruik boven
  de limiet. Een back-up van vóór deze aanvulling blijft bruikbaar; alleen met duizend van zulke lange teksten achter elkaar past hij
  niet in de herstelpod.
- [F] Getoetst in `scripts/ci/test-herstel-geheugen.sh` (in `pnpm controle`): 500.000 auditregels binnen de limiet uit
  `migratie.yaml`, met tekst over meer regels en lange teksten; afgebroken, mislukt en gestopt halverwege verandert geen tabel, reeks of
  schema. Met `5000000` als argument draait dezelfde proef met vijf miljoen. De job `cluster` zet 500.000 auditregels terug in de echte
  herstelpod (`OEFEN_AUDITREGELS`).
- [F] De alternatieven: een ruimere limiet verschuift de grens alleen, en boven 512 MiB SQL past de back-up niet meer in één
  JavaScript-string. `psql` in plaats van node-pg kan een stroom lezen, maar het herstel, de migraties en het terugzetten van de audit
  delen één transactie in node.
- Buiten deze aanvulling: het SQL-bestand staat in de postgres-pod in `/tmp`, zonder eigen limiet. Het neemt ruimte van de node in.
- Omkeerbaarheid: hoog; er is geen migratie.

## Aanvulling (2026-12-24, een overdracht via kubectl wordt gecontroleerd)

- Status: besloten. Akkoord van Matthijs op 2026-12-24 ("Ja, in een eigen PR", op het voorstel om de back-up na elke overdracht te
  controleren).
- [F] In run 51467653263 miste herstel-cli het einde van de SQL, terwijl het SQL-bestand in de postgres-pod uit een geslaagde
  `pg_restore` kwam en geen van beide kubectl-opdrachten in de pipe een fout meldde. Het herstel weigerde en er veranderde niets. In
  de zes andere runs met 500.000 auditregels ging het goed.
- [A] De oorzaak is kubernetes#124571: `kubectl exec` kan uitvoer afkappen en toch met 0 eindigen. Niet nagespeeld: ruim 900
  overdrachten in een eigen kind-cluster, ook onder belasting en met een lezer die stilstaat, kwamen compleet aan.
- [F] `back-up.sh` haalde de back-up op dezelfde manier op en vergeleek niets. Een afgekapte back-up kreeg dan "gelukt", en de fout bleek
  pas bij het terugzetten.
- Besluit: `pg_dump` schrijft eerst in de postgres-pod (`/tmp`, alleen voor de eigenaar, daarna weg). Het bestand hier moet dezelfde
  SHA-256 hebben, anders volgt een nieuwe poging. Na drie pogingen is er een fout en geen bestand.
- `herstel.sh` begint pas als het slot in het SQL-bestand in de postgres-pod staat. Mist herstel-cli het slot daarna toch, dan volgt een
  nieuwe poging in een nieuwe pod, hoogstens drie. Elke andere weigering stopt meteen. De melding noemt hoeveel bytes er uit de
  postgres-pod kwamen, zodat de volgende keer blijkt welke helft van de pipe het einde kwijtraakte.
- De ruil: de back-up staat kort ook in de postgres-pod en neemt daar ruimte in. De SQL van een herstel deed dat al.
- [F] Getoetst in `scripts/ci/test-overdracht.sh` (in `pnpm controle`), met een nep-kubectl die afkapt.
- Omkeerbaarheid: hoog; er is geen migratie.

## Aanvulling (2026-12-24, een herstel in een database die de back-up niet kent)

- Status: besloten. Akkoord van Matthijs op 2026-12-24 ("Ja, nu het register"; AUD-038, met de aanvulling in ADR-0041).
- [F] Sinds 2026-12-23 weigert het herstel in een lege of opnieuw begonnen database tot de beheerder `--toegang-uit-back-up` geeft.
  Over vernietigde zaken zei het niets.
- Besluit: kent de database de back-up niet, dan leest het herstel het vernietigingsregister uit de objectopslag. Een zaak met een
  verklaring in het register gaat in dezelfde transactie opnieuw weg, met de auditregel per zaak die er al was, en de verklaring
  staat er weer. Kent de database de back-up wel, dan verandert er niets en leest het herstel het register niet.
- Het herstel weigert, en verandert niets, als het register ontbreekt, niet te lezen is, van een andere gemeente is, of onvolledig
  is: een run is begonnen en niet afgerond, of het register mist een verklaring die wel in de back-up staat. De beheerder heft dat
  uitdrukkelijk op met `--zonder-volledig-register`. De auditregel van het herstel noemt het dan. Wat een onvolledig register wel
  weet, geldt ook dan.
- **De audittrail.** In een opvolger van de back-up is een auditregel met hetzelfde nummer dezelfde regel, en wint de back-up. In een
  andere database is het een andere gebeurtenis: die verdween tot nu toe. Nu blijven beide regels. De regel uit de nieuwe database
  krijgt een nieuw nummer, na alle andere, en het herstel meldt hoeveel dat er zijn. Het tijdstip en de inhoud veranderen niet.
- [P] Zonder volledig register blijven de objecten die volgens de back-up nog weg moesten op de lijst: niemand weet of ze al weg zijn,
  en een volgende run stelt dat vast.
- De herstelpod mag nu ook naar de objectopslag, met een sleutel die alleen het register leest. `controleer-afscherming.sh` toetst
  het beleid en de geheimen, en `oefen-herstel.sh` leest het register in de echte herstelpod.
- [F] Getoetst in `scripts/ci/test-herstel-register.sh` (in `pnpm controle`; GC-215 en GC-216): echt vernietigen, de database
  weggooien, en herstellen met een volledig register, zonder register en met een register dat niet klopt. De objectopslag is daar
  nagebootst; `register.integratie.test.ts` toetst de rechten tegen de echte SeaweedFS.
- Niet opgelost: wat na de laatste back-up gebeurde, blijft weg als de hele database weg is. Wat een beheerder dan doet, staat in
  `docs/draaiboeken/herstel-na-verlies.md`.
- Omkeerbaarheid: hoog; er is geen migratie.

## Aanvulling (2026-12-25, `cluster` korter: de herstelscripts draaien de selectie, en axe op de werkplek alleen laptop)

- Status: besloten. Akkoord van Matthijs op 2026-12-25 op allebei.
- [F] `cluster` duurde 27,0 minuten in run 51688444229, met alle 131 scenario's: 9,8 minuten scenario's via de browser en 6,0 minuten axe
  op de werkplek. De selectie van 29 scenario's duurt 2,0 tot 2,7 minuten. Axe op de werkplek duurde 2,5 tot 3,9 minuten, tot AUD-062 elk
  scherm ook op 320 pixels breed controleerde.
- [F] Sinds 23 december draaiden 21 runs op een pull request alle scenario's door een pad in `scripts/cluster/`. Bij 12 daarvan raakte de
  pull request daar alleen scripts voor herstel of een oefening.
- Besluit: `back-up.sh`, `herstel.sh`, `herstelzaken.sh`, `oefen-herstel.sh`, `oefen-uitval.sh` en `vernietig.sh` in `scripts/cluster/` tellen niet als
  uitrol. Een pull request die daar verder niets raakt, en niets onder `infra/`, krijgt de selectie. Deze scripts draaien in
  `scripts/ci/cluster.sh` pas na de scenario's, en de job oefent ze ook met de selectie: back-up, herstel, vernietigen en de uitval van een gemeente.
- Al het andere in `scripts/cluster/` blijft alle scenario's geven, ook `gedeeld.sh` en een nieuw script.
- Besluit: `scripts/cluster/specificaties.sh` draait axe op de werkplek alleen op laptopformaat (`AXE_FORMATEN=laptop`). De omgevingstest
  controleert dezelfde schermen op 320 pixels en op laptopformaat. Het portaal blijft in het cluster op telefoon en laptop.
- De ruil: een overtreding die alleen op 320 pixels en alleen achter het nginx van het cluster optreedt, vindt geen enkele run meer, ook
  de wekelijkse niet. [A] Dat is onwaarschijnlijk: de omgevingstest gebruikt dezelfde stylesheets en de headers van nginx.
- [F] Getoetst in `scripts/ci/test-wijzigingen.sh` (elk script in `scripts/cluster/`, en dat de zes echt pas na de scenario's draaien) en
  `scripts/ci/test-axe-formaten.mjs` (alleen het cluster slaat de smalle breedte over), in `pnpm controle`.
- [A] Dit scheelt 6 tot 7 minuten op een pull request met alleen zo'n script, en ongeveer 2 minuten op elke run. Te meten op de eerste runs.
  De limieten blijven 25 minuten met de selectie en 35 met alles.
- Omkeerbaarheid: hoog.

## Aanvulling (2026-12-25, een wekelijkse proef met veel gegevens)

- Status: besloten. Akkoord van Matthijs op 2026-12-24 ("Akkoord op alle voorstellen"; AUD-051). Wat de proef toetst, staat in ADR-0006.
- Besluit: een eigen workflow `volume`, elke maandag om 05:41 UTC en handmatig, met een harde grens van 20 minuten. Hij draait nooit op
  een pull request of op een push naar `main`, en hoort dus niet bij de checks die `main` eist.
- [P] Een eigen workflow en geen job in `ci.yml`: elke job daar draait ook op een pull request, tenzij een regel hem laat overslaan.
- [F] Geen Docker en geen cluster: een wegwerp-postgres op de runner, de gebouwde API, en een nagebootste inlogdienst en objectopslag.
- [F] De proef zelf duurt met de standaardaantallen ruim een minuut op een machine met vier kernen. [A] Met installeren en bouwen erbij
  blijft de run onder tien minuten; de eerste run op GitHub moet dat laten zien.
- Een rode run houdt geen merge tegen. [A] GitHub mailt degene die de cron het laatst wijzigde, en niemand anders.
- Omkeerbaarheid: hoog.
