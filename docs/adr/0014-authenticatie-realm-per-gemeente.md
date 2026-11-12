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
- Elke route vereist een token, behalve routes met `@Publiek()` (nu alleen `/health`).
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
  documenteren. Nu zijn dit de plekken [F]:
  - een realm-bestand in `infra/keycloak/realms/`, en dat bestand in de lijst van de configmap
    `keycloak-realms` in `infra/k8s/base/basis/kustomization.yaml`;
  - `infra/compose/init/01-gemeenten.sh`: een regel `maak_gemeente` (database, `app_<naam>` en
    `kennisgever_<naam>`);
  - `infra/compose/docker-compose.yml`: `APP_<NAAM>_PASSWORD` en `KENNISGEVER_<NAAM>_PASSWORD`
    bij postgres, en `OBJECTOPSLAG_APP_<NAAM>_PASSWORD` bij de objectopslag; dezelfde wachtwoorden
    in `.env` (`scripts/lokaal.sh` vult `.env` aan uit `.env.example`);
  - `GEMEENTEN` in `infra/k8s/base/platform/kustomization.yaml`, in `scripts/cluster/gedeeld.sh`
    (daaruit maakt `op.sh` de wegwerpsecrets per gemeente) en de standaard in `scripts/lokaal.sh`;
  - `scripts/ci/test-omgeving.sh`: de wachtwoorden, `GEMEENTEN` en de lussen en verwachtingen die
    de gemeenten bij naam noemen;
  - voor de demo en het portaal: demomeldingen in `scripts/lokaal.sh` (anders "geen
    demomeldingen") en testinwoners in de gesimuleerde BRP
    (`apps/api/src/personen/adapters/gesimuleerde-brp.ts`).
- Negatief: inloggen in de werkplek (OIDC met PKCE) en lokale wachtwoorden voor ontwikkelaars
  zijn nog niet geregeld.
- [Q] Werkt een latere IdP van Centric met een issuer per gemeente of met één issuer? Dan is de
  adapter het enige deel dat verandert.
- Omkeerbaarheid: hoog; de bepaling van de gemeente zit in één adapter.
