# infra/k8s

Het platform in Kubernetes, met Kustomize (ADR-0021). Alleen synthetische data.

- `base/`: postgres, Keycloak, de migratie, API, BFF, werkplek en de NetworkPolicies, in de
  namespace `uitvoeringsplatform` (Pod Security `restricted`).
- `overlays/lokaal/`: het lokale kind-cluster. De werkplek op `localhost:5173` en Keycloak op
  poort 8080, via NodePort.

## Geheimen

Staan nooit in git. Het script maakt ze per cluster aan, met wegwerpwaarden:

| Secret | Sleutels | Wie |
| --- | --- | --- |
| `postgres-beheer` | `POSTGRES_ADMIN_USER`, `POSTGRES_ADMIN_PASSWORD` | postgres, migratie |
| `database-gemeenten` | `APP_<GEMEENTE>_PASSWORD` | postgres (init), migratie, API |
| `keycloak-beheer` | `KEYCLOAK_ADMIN_USER`, `KEYCLOAK_ADMIN_PASSWORD` | Keycloak |
| `werkplek-client` | `WERKPLEK_CLIENT_SECRET_<GEMEENTE>` | BFF |

## Bouwen

De realm-exports (`infra/keycloak/realms/`) en het init-script van postgres
(`infra/compose/init/`) worden gedeeld met compose en staan buiten deze map:

```
kubectl kustomize --load-restrictor LoadRestrictionsNone infra/k8s/overlays/lokaal
```

## Bekend

- Keycloak draait in dev-modus met opslag in de pod: na een herstart zijn de realms opnieuw
  geïmporteerd en moet het secret van de client `werkplek` opnieuw gezet worden. [A]
- De BFF praat alleen via https met Keycloak, behalve naar loopback. In het cluster werkt
  inloggen dus pas met TLS voor Keycloak (ADR-0021, M5).
- De images van postgres en Keycloak zijn gelijk aan die in compose; Dependabot werkt ze daar
  bij en `scripts/ci/controleer-k8s-images.mjs` bewaakt dat ze gelijk blijven.
