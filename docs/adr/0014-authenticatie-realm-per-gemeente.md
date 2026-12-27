# ADR-0014: Authenticatie: realm per gemeente, gemeente uit de issuer, tokens met jose

- Status: besloten
- Datum: 2026-10-16
- Beslisser: Matthijs (keuze realm per gemeente; akkoord via het plan voor authenticatie)

## Context

`.claude/rules/security.md`: elke request heeft een geauthenticeerde gebruiker en een gemeente
uit het token; nooit een gemeente uit URL, body of header. ADR-0004 koos Keycloak en liet open:
een realm per gemeente of één realm met een gemeenteclaim. ADR-0003 stelt dat een database per
gemeente alleen een scheiding is als ook de identiteit per gemeente gescheiden is [P].

- [F] Keycloak 26.8.1 kan realm-bestanden bij het starten importeren (`--import-realm`, map
  `/opt/keycloak/data/import`); een bestaande realm wordt overgeslagen
  (https://www.keycloak.org/server/importExport).
- [F] `jose` 6.2.12 valideert JWT's tegen een JWKS, zonder dependencies, als ESM-pakket (npm,
  2026-10-16).

## Opties

### Optie A: één realm met een gemeenteclaim

- Voor: één realm om te beheren; dicht bij een gedeelde IdP.
- Tegen: een verkeerd ingestelde mapper of gebruiker geeft toegang tot een andere gemeente; de
  identiteit is niet per gemeente gescheiden (ADR-0003).

### Optie B: een realm per gemeente, gemeente uit de issuer

- Voor: eigen gebruikers, sleutels en issuer per gemeente. De API leidt de gemeente af uit
  `iss`, uit een vaste lijst; een token van de ene realm kan nooit voor een andere gemeente
  gelden.
- Tegen: N realms beheren; een latere IdP van Centric werkt mogelijk met één issuer [A].

### Tokenvalidatie: `jose` of `passport-jwt` met `jwks-rsa`

- `jose`: één pakket zonder dependencies, standaardcontroles (issuer, audience, exp, nbf, alg).
- `passport-jwt` en `jwks-rsa`: meer dependencies en NestJS-passport-integratie die we niet
  nodig hebben.

## Besluit

Optie B, met `jose`.

- Realms `vlietdorp` en `heuvelstad`, als code in `infra/compose/keycloak/realms/`. Realm-rollen
  `consulent` en `teamleider`. Client `uitvoeringsplatform-api` als audience.
- De API accepteert alleen tokens met een issuer `{KEYCLOAK_URL}/realms/<gemeente>` voor een
  gemeente uit `GEMEENTEN`, met de JWKS van die realm, audience `uitvoeringsplatform-api` en
  algoritme RS256. De gemeente is de gemeente van de issuer. ADR-0004 zei "uit een claim"; dat is
  hier de standaardclaim `iss`, geen eigen claim.
- Alleen de vorm van de issuer-URL en de plek van de rollen (`realm_access.roles`) zijn
  Keycloak-specifiek; die staan in één adapter (`apps/api/src/authenticatie/`).
- Elke route vereist een token, behalve routes met `@Publiek()` (nu alleen `/health`; sinds de aanvulling van
  2026-12-05 ook `/gereed`).
- Geen wachtwoorden in de repo: gebruikers in de realm-bestanden hebben geen credentials. Tests
  zetten per run een willekeurig wachtwoord via de Admin REST API en halen tokens op met de grant
  `password` op een aparte `testclient`, alleen in de lokale realms.
- Aanvulling (2026-10-17, dreigingsmodel M2): de `testclient` staat niet meer in de
  realm-export, die straks naar elke omgeving gaat. `scripts/ci/testclient.sh` zet hem via de
  Admin REST API in een draaiende Keycloak; de omgevingstest doet dat, en lokaal kan het na
  `pnpm infra:up`. `scripts/ci/controleer-realms.mjs` in `pnpm controle` weigert een realm-export
  met een testclient of met de wachtwoordgrant.
- Aanvulling (2026-11-12, ADR-0021, #99): de realms staan nu in `infra/keycloak/realms/`, niet
  meer in `infra/compose/keycloak/realms/`. Compose en Kustomize delen die map (ADR-0021). De
  besluittekst hierboven noemt nog de oude plek. [F]

## Gevolgen

- Positief: de scheiding tussen gemeenten loopt door van identiteit tot database; een
  vergissing in een mapper kan geen andere gemeente openen.
- Negatief: een nieuwe gemeente vraagt een nieuwe realm, een database en een regel in
  `GEMEENTEN`.
- Aanvulling (2026-11-12, #99): een nieuwe gemeente vraagt meer dan een realm en een regel in
  `GEMEENTEN`. De lijst blijft bewust handwerk: de eigenaar koos ervoor de plekken alleen te
  documenteren. Dit zijn de plekken (bijgewerkt op 2026-12-25, AUD-050) [F]:
  - een realm-bestand in `infra/keycloak/realms/`, en dat bestand in de lijst van de configmap
    `keycloak-realms` in `infra/k8s/base/basis/kustomization.yaml`;
  - `infra/compose/init/01-gemeenten.sh`: een regel `maak_gemeente` (de database en de rollen
    `app_<naam>`, `kennisgever_<naam>`, `teambeheer_<naam>`, `ketenverzender_<naam>` en `vernietiger_<naam>`). Dit
    script draait alleen bij een leeg volume;
  - `infra/compose/docker-compose.yml`: `APP_`, `KENNISGEVER_`, `TEAMBEHEER_`, `KETENVERZENDER_` en
    `VERNIETIGER_<NAAM>_PASSWORD` bij postgres, en `OBJECTOPSLAG_APP_<NAAM>_PASSWORD` bij de objectopslag; dezelfde wachtwoorden
    in `.env` (`scripts/lokaal.sh` vult `.env` aan uit `.env.example`);
  - `GEMEENTEN` in `infra/k8s/base/platform/kustomization.yaml`, in `scripts/cluster/gedeeld.sh`
    (daaruit maakt `op.sh` de wegwerpsecrets per gemeente) en de standaard in `scripts/lokaal.sh`;
  - `scripts/ci/test-omgeving.sh`: de wachtwoorden, `GEMEENTEN` en de lussen en verwachtingen die
    de gemeenten bij naam noemen;
  - voor de demo en het portaal: demomeldingen in `scripts/lokaal.sh` (anders "geen
    demomeldingen") en testinwoners in de gesimuleerde BRP
    (`apps/api/src/personen/adapters/gesimuleerde-brp.ts`);
  - de inrichting: een bestand zoals `infra/inrichting/polderveen.json`, en na de migraties
    `pnpm --filter @uitvoeringsplatform/api inrichten <gemeente> <bestand.json> --voer-uit` (ADR-0051, aanvulling 2026-12-25). Daarin
    staan de teams, de instelling van de gemeente, voorzieningen, aanbieders, producten, bewaarcategorieën, verdeelregels en het beleid van
    Inkomen; de landelijke bedragen zet `normen infra/normen/inkomen.json --voer-uit` erin (ADR-0048). De leden van
    een team voegt de beheerder toe in de werkplek (R-023). Zonder deze stap is de inrichting leeg: de migraties 0029, 0032, 0037, 0049,
    0053, 0067 en 0068 vullen haar alleen voor de twee gemeenten van toen, en een nieuwe migratie noemt geen gemeente bij naam.
- Negatief: inloggen in de werkplek (OIDC met PKCE) en lokale wachtwoorden voor ontwikkelaars
  zijn nog niet geregeld.
- [Q] Werkt een latere IdP van Centric met een issuer per gemeente of met één issuer? Dan is de
  adapter het enige deel dat verandert.
- Omkeerbaarheid: hoog; de bepaling van de gemeente zit in één adapter.

## Aanvulling (2026-12-05): een tweede publieke route voor gereedheid

- Status: besloten (Matthijs, 2026-12-05: besluit 3 in `docs/ontwerp/plan-vervolg-in-sporen.md`).
- Aanleiding [F]: de readinessProbe van de API in het cluster vroeg `GET /health`, en die raakt geen database
  (ADR-0010). Een API zonder werkende database kreeg zo toch verkeer.
- _Sinds de aanvulling van 2026-12-23 is de API gereed zolang minstens één gemeente te bedienen is; wat hieronder over "elke
  database" staat, geldt niet meer._
- Besluit [F]: `GET /gereed`, met `@Publiek()`, zonder token en zonder gemeente. Ze vraagt de database van elke
  gemeente `select 1`, met de eigen verbinding en de eigen rol, en wacht per database hoogstens 2 seconden
  (`GemeenteDatabases.nietBereikbaar`). Per gemeente loopt hoogstens één vraag tegelijk: hangt een database, dan
  wacht de volgende probe op dezelfde vraag en start hij geen nieuwe. Zo houden probes hoogstens één van de vijf
  verbindingen uit de pool vast (bevinding van de review op #361). Antwoordt elke database: 200 met `{"status":"gereed"}`; anders 503 met
  `{"status":"niet gereed"}`. Het antwoord noemt geen gemeente en geen fout; de log noemt de gemeente, alleen als het
  verandert (`gereedheid: de database antwoordt niet` en `... weer`). Geen persoonsgegevens, dus geen auditregel.
  `GET /health` blijft zoals hij is: de livenessProbe, zonder databasecontact.
- In het cluster: readinessProbe op `/gereed` (time-out 3 seconden), livenessProbe op `/health`
  (`infra/k8s/base/platform/api.yaml`). Een database die weg is, haalt de API uit de Service, maar start hem niet
  opnieuw. [F]
- Borging [F]: `route-dekking.test.ts` toetst dat alleen `/health` en `/gereed` `@Publiek()` zijn;
  `guards.test.ts` dat `/gereed` zonder en met een ongeldig token 200 geeft; `gezondheid.controller.test.ts` de 503
  zonder gemeente in het antwoord en de log bij een verandering; de omgevingstest vraagt `/gereed` aan de gebouwde
  API tegen de echte databases.
- Wat iemand van buiten leert [A]: of de API op dit moment met al haar databases praat. Dat zag je al aan een 500 of
  503 op elke andere route; de route geeft geen tijden, aantallen of namen. In het cluster komt `/gereed` niet door
  nginx (alleen `/auth` en `/api` gaan naar de BFF, en de BFF zet `/api/*` door met een token).
  _Correctie (2026-12-05, `docs/dreigingsmodel/cluster.md` CL15): zonder sessie niet; met een sessie van de werkplek
  wel, want de BFF van de werkplek zet elk pad behalve `/api/portaal/*` door, ook `/api/gereed`. Een ingelogde
  medewerker leert daar niets meer dan hierboven staat._
- Omkeerbaarheid: hoog. De probe terug op `/health` en de route weghalen. [F]

## Aanvulling (2026-12-23): een storing bij één gemeente blijft bij die gemeente

- Status: besloten (Matthijs, 2026-12-23: "Ja, met schemacontrole"; bevindingen AUD-007 en AUD-048 van de platformaudit).
- Aanleiding [F]: viel de database van één gemeente weg, dan gaf `/gereed` 503 en haalde Kubernetes de API na drie probes uit de
  Service. Alle gemeenten waren dan onbereikbaar, terwijl een rechtstreeks verzoek voor een andere gemeente nog 200 gaf. Elke pod
  deelt dezelfde databases, dus uit dienst gaan lost voor de gemeente met de storing niets op. Andersom bleef de API gereed als het
  schema van een gemeente achterliep op de code: die gemeente kreeg dan een 500 op elk scherm dat een nieuwe tabel gebruikt.
- Besluit [F]:
  - `GET /gereed` geeft 200 zolang minstens één gemeente te bedienen is, en 503 als er geen enkele is. Het antwoord blijft
    `gereed` of `niet gereed`: ook een gedeeltelijke storing staat er niet in. `GET /health` blijft zoals hij is.
  - De stand per gemeente is intern (`Beschikbaarheid`): `beschikbaar`, `onbereikbaar` of `schema loopt achter`. De log meldt
    elke verandering één keer, met de gemeente, en apart dat geen enkele gemeente te bedienen is en dat dat voorbij is.
  - Is er geen verbinding met de database te krijgen, dan krijgt een verzoek van die gemeente 503 met `Retry-After: 30` en een
    neutrale tekst, geen 500. Een verzoek wacht hoogstens 7 seconden op een verbinding: langer dan `lock_timeout` (5), en met de
    controle van het schema (2) erbij korter dan de 10 seconden die de BFF wacht.
  - De app leest als `app_<gemeente>` de naam van de laatste migratie (migratie 0056: leesrecht op die ene kolom, geen
    persoonsgegevens). Is die ouder dan de laatste migratie die de code kent, dan krijgt elk verzoek van die gemeente 503
    (`BeschikbaarGuard`, na de guards voor token en rol). Is die nieuwer, dan werkt de gemeente en waarschuwt de log.
- Bij een uitrol [F]: start nieuwe code vóór de migratie, dan is geen enkele gemeente te bedienen, wordt de nieuwe pod niet gereed
  en blijft de oude in dienst. Zijn sommige gemeenten al gemigreerd, dan wordt hij wel gereed en krijgen de andere 503 tot hun
  migratie klaar is. Eerst migreren en dan uitrollen blijft dus nodig.
- Wat iemand van buiten leert [F]: niets nieuws. Zonder token is alleen te zien of er een gemeente te bedienen is. De 503 per gemeente
  krijgt alleen wie een geldig token van die gemeente heeft, zonder reden en zonder naam. Geen persoonsgegevens, dus geen
  auditregel; een verzoek dat de database niet haalt, raadpleegt ook niets.
- Overwogen: pas uit dienst bij meer dan de helft van de gemeenten (een grens zonder grond, en een pod minder helpt ook dan niet),
  en een API per gemeente (scheidt meer, maar vraagt per gemeente een uitrol; niet nodig voor dit probleem).
- Blijft open:
  - Niemand krijgt bericht van de logregel; dat is AUD-009.
  - De vaste volgorde van uitrollen en een schemawijziging in twee stappen zijn niet geregeld: AUD-048 is daarvoor deels open. De
    controle ziet alleen de naam van de laatste migratie, niet of het schema daarna met de hand is veranderd.
  - Een schema dat tijdens het draaien ouder wordt, ziet de API bij de volgende probe (vijf seconden); tot dan kan een verzoek
    nog 500 geven. Een verbinding die midden in een verzoek wegvalt, geeft dat ene verzoek een 500.
  - De kennisgever en de ketenverzender doen de gemeenten na elkaar (AUD-049).
  - De schermen zeggen bij elke 503 dat het "even bezet" is, met het aantal seconden. Een eigen tekst voor een storing is er niet.
- Borging [F]: `beschikbaarheid.test.ts`, `gezondheid.controller.test.ts`, `guards.test.ts`; `uitval-van-een-gemeente.integratie.test.ts`
  (de hele API met een database die wegvalt, hangt en terugkomt); `migratie-0056.integratie.test.ts`; en in de job `cluster`
  `scripts/cluster/oefen-uitval.sh`, langs nginx, BFF en Service.
- Omkeerbaarheid: hoog. De voorwaarde in `GereedheidController` en de guard; het leesrecht kan terug met `down`. [F]
