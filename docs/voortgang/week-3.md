# Stand week 3: security en twee gemeenten

Stand 2026-10-17, ten opzichte van het PoC-plan (week 3). Gemerged: PR #46 t/m #53.

**Klaar als:** alle negatieve tests slagen, en dezelfde functie werkt bij beide gemeenten zonder
dat de ene iets van de andere ziet. Dat klopt: elke PR is groen, ook de job `omgeving`.

| Punt uit het plan | Stand |
| --- | --- |
| Inloggen via Keycloak, rollen consulent en teamleider, gemeente in het token | Klaar. Een realm per gemeente (ADR-0014); inloggen via de BFF (ADR-0018, al in week 2) |
| Tenantcontext uit het token, verbinding per gemeente | Klaar. Eigen database en eigen app-rol per gemeente, zonder pad naar een andere (ADR-0012) |
| Autorisatie op toewijzing; teamleider ziet het team | Klaar. Teams in de gemeentedatabase, `GET /teamwerkvoorraad`, teamleider per team (ADR-0020) |
| Audittrail append-only: wie, wat, wanneer, waarom | Klaar. Regel per getoonde melding, en nu ook bij elke weigering, ook bij een verkeerde rol (404 met auditregel) |
| Negatieve tests: zonder toewijzing, andere gemeente, verlopen token, gemanipuleerde gemeente | Klaar. Een verlopen token wordt in een unittest gecontroleerd, maar die controle geldt voor alle routes |
| Dreigingsmodel in `docs/` | Klaar. `docs/dreigingsmodel/werkvoorraad.md`; de kleine acties M1 (brute force) en M4 (grenzen aan inlogpogingen) zijn uitgevoerd |

## In cijfers

- 23 scenario's uitgevoerd en 0 uitgesteld. Alle 23 via de API, 11 ook via de browser.
- API: 135 unittests en 58 integratietests. BFF: 60 tests.
- ADR-0020 is nieuw; ADR-0004 en ADR-0006 hebben een aanvulling.

## Bewust nog niet gedaan

- Geen scherm voor de teamleider in de werkplek (besluiten-teamleider T7). Daarom draaien 12
  scenario's alleen via de API (`ALLEEN_VIA_DE_API`, ADR-0006).
- Toewijzen, herverdelen en teams beheren zijn niet gebouwd. Teams bestaan alleen in de
  testgegevens en de demo.

## Kanttekeningen

- B-019 (HvJ EU C-579/21) en B-020 (AVG) staan in het bronregister, maar zijn nog niet
  nagelezen. Er rust nog geen regel op.
- In de testdatabase blijven lidmaatschappen uit eerdere scenario's staan; de controles kijken
  alleen naar het eigen scenario.
- Het tempo blijft hoog: acht PR's op één dag. De reviewtijd blijft het grootste risico uit het
  plan.

## Open uit het dreigingsmodel

- M2 (de `testclient` uit de gewone realm-export) vóór week 4, voordat een realm in een cluster
  komt.
- M3 (securityheaders) en M5 (TLS) bij de uitrol in week 4.
- M6 (integriteit van de audit) en M7 (signalen uit de audit) na de PoC.

## Volgende stap: week 4

Lokaal cluster (kind of k3s) met Kustomize en Flux; containerscan, SBOM en signing; back-up en
herstel van één gemeentedatabase; de omgeving weggooien en opnieuw opbouwen, met de tijd erbij;
en de review van wat bewezen is en wat niet.
