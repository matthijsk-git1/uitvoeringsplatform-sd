# ADR-0004: Identiteit: Keycloak lokaal, gemeente en rollen in het token

- Status: besloten
- Datum: 2026-10-15
- Beslisser: Matthijs

## Context

De PoC heeft authenticatie nodig met rollen en een gemeente per gebruiker, zonder afhankelijkheid van een commerciele dienst. Later kan de Centric-IdP of een andere OIDC-provider aansluiten. [P]

## Besluit

Keycloak als OIDC-provider in de lokale omgeving. Eén realm per fictieve gemeente of één realm met een gemeenteclaim (keuze in week 3). De backend accepteert alleen OIDC-tokens en leest de gemeente uit een claim. Geen Keycloak-specifieke code buiten één adapter.

## Gevolgen

- Positief: open, standaard OIDC, lokaal te draaien.
- Negatief: Keycloak-configuratie moet ook als code (realm-export) in de repo.
- Omkeerbaarheid: hoog, zolang alleen standaard OIDC wordt gebruikt.
