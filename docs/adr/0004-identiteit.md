# ADR-0004: Identiteit: Keycloak lokaal, gemeente en rollen in het token

- Status: besloten
- Datum: 2026-10-15
- Beslisser: Matthijs

## Context

De PoC heeft authenticatie nodig met rollen en een gemeente per gebruiker, zonder afhankelijkheid van een commerciele dienst. Later kan de Centric-IdP of een andere OIDC-provider aansluiten. [P]

## Besluit

Keycloak als OIDC-provider in de lokale omgeving. Eén realm per fictieve gemeente of één realm met een gemeenteclaim (keuze in week 3). De backend accepteert alleen OIDC-tokens en leest de gemeente uit een claim. Geen Keycloak-specifieke code buiten één adapter.

Keuze (2026-10-16): een realm per gemeente; de gemeente volgt uit de issuer van het token. Zie
ADR-0014.

Versie (2026-10-16): Keycloak 26.8.1, in `infra/compose/docker-compose.yml` gepind op tag plus
digest. Dependabot (ecosystem `docker-compose`) houdt de versie bij; elke update gaat via een
pull request. 26.8.1 bevat onder meer de securityfixes voor CVE-2026-94215 en CVE-2026-94000
[F] (releasenotes, https://github.com/keycloak/keycloak/releases/tag/26.8.1).

Brute-forcebescherming (2026-10-17, dreigingsmodel M1): aan in beide realms. Na 5 mislukte
pogingen blokkeert Keycloak het account 60 seconden, bij herhaling oplopend tot 15 minuten; de
teller vervalt na 12 uur; nooit permanent, zodat een aanvaller een account niet blijvend kan
afsluiten. Mislukte pogingen binnen een seconde na elkaar geven direct een blokkade van 60
seconden (de quick-login-check van Keycloak). De waarden zijn een eigen keuze [P]; de integratietest bewijst dat de blokkade werkt.

Aanvulling (2026-11-12, besluit van Matthijs): Keycloak naar 26.8.2.

- [F] In `infra/compose/docker-compose.yml` en op beide plekken in `infra/k8s/base/basis/keycloak.yaml`
  staat nu `quay.io/keycloak/keycloak:26.8.2-2@sha256:c68e286cacd87b942ac1939a0a1481461109d6acd3a57dc496969a319a76bbf0`.
  Tag en digest komen uit Dependabot-PR #114. quay.io was vanuit de sessie niet bereikbaar; de digest
  is dus niet zelf opgezocht.
- [F] _Bijgewerkt 2026-11-24 (ADR-0022, aanvulling 2026-11-23)_: nu `26.8.2-3`, digest
  `sha256:7e66a96e4739239070aeaf72e4c5decf0f7f682cfc725b9f7ea2b336eaba38b3` (quay.io, 2026-11-19; de digest is
  opgevraagd bij de registry van quay.io en gelijk aan wat de API van quay.io noemt). Aanleiding: vijf HIGH-CVE's in
  `java-21-openjdk-headless` in `26.8.2-2`, met een fix.
- [A] `26.8.2-2` is een herbouw van het image van Keycloak 26.8.2, met dezelfde Keycloak. Geen bron van
  Keycloak gevonden die het tagschema uitlegt; de releasepagina noemt geen image-tags.
- [F] 26.8.2 bevat 33 securityfixes met een CVE, onder meer CVE-2026-109081, CVE-2026-97175 en
  CVE-2026-107124, en Quarkus 3.40.1.1 (releasenotes,
  https://github.com/keycloak/keycloak/releases/tag/26.8.2).
- [F] De upgradegids noemt als breaking change onder meer: de Admin REST API eist nu de audience en het
  scope `kc-admin-api`; `admin-cli` en `security-admin-console` krijgen dat scope standaard
  (`docs/documentation/upgrading/topics/changes/changes-26_8_2.adoc` in keycloak/keycloak, tag 26.8.2).
  Onze scripts en tests halen het beheertoken met `admin-cli` uit realm `master`. De overige breaking
  changes gaan over SAML, Dynamic Client Registration, token exchange, CIBA, organisaties en
  identity brokering; die gebruiken we niet.
- [A] Het beheertoken van `admin-cli` uit `master` blijft werken voor de realms van de gemeenten en voor
  `bouw`. Dat is niet lokaal getoetst.
- Toets: de CI-job `omgeving` (realm-import, health, testclient, wegwerpsecrets, inloggen via werkplek en
  portaal) en de CI-job `cluster` (keyless ondertekenen met de realm `bouw`, de policy-controller op de
  nieuwe digest). Pas mergen als beide groen zijn (LES-0003).

## Gevolgen

- Positief: open, standaard OIDC, lokaal te draaien.
- Negatief: Keycloak-configuratie moet ook als code (realm-export) in de repo.
- Omkeerbaarheid: hoog, zolang alleen standaard OIDC wordt gebruikt.
