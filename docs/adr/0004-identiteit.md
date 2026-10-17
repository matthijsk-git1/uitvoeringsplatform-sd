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

## Gevolgen

- Positief: open, standaard OIDC, lokaal te draaien.
- Negatief: Keycloak-configuratie moet ook als code (realm-export) in de repo.
- Omkeerbaarheid: hoog, zolang alleen standaard OIDC wordt gebruikt.
