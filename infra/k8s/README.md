# infra/k8s

Het platform in Kubernetes, met Kustomize (ADR-0021). Alleen synthetische data.

- `base/`: postgres, Keycloak, de migratie, API, BFF, werkplek en de NetworkPolicies, in de
  namespace `uitvoeringsplatform` (Pod Security `restricted`).
- `overlays/lokaal/`: het lokale kind-cluster (`infra/kind/`). De werkplek op
  `https://localhost:5173` en Keycloak op `https://keycloak.localhost:8443`, via NodePort.

Opbouwen en weggooien: `pnpm cluster:op` en `pnpm cluster:af` (`scripts/cluster/`). Flux
synchroniseert vanaf een OCI-artefact van `infra/` in de lokale registry (`infra/flux/`).

## TLS

Aan de rand (werkplek en Keycloak) en naar postgres; binnen het cluster verder niet (ADR-0021,
M5 deels). Het script maakt per cluster een eigen CA (30 dagen geldig). API, BFF en migratie
vertrouwen die via `NODE_EXTRA_CA_CERTS`; naar postgres met `PGSSLMODE=verify-full`.

## Geheimen en certificaten

Staan nooit in git. Het script maakt ze per cluster aan, met wegwerpwaarden:

| Naam | Soort | Sleutels | Wie |
| --- | --- | --- | --- |
| `postgres-beheer` | Secret | `POSTGRES_ADMIN_USER`, `POSTGRES_ADMIN_PASSWORD` | postgres, migratie |
| `database-gemeenten` | Secret | `APP_<GEMEENTE>_PASSWORD` | postgres (init), migratie, API |
| `keycloak-beheer` | Secret | `KEYCLOAK_ADMIN_USER`, `KEYCLOAK_ADMIN_PASSWORD` | Keycloak |
| `werkplek-client` | Secret | `WERKPLEK_CLIENT_SECRET_<GEMEENTE>` | BFF |
| `werkplek-tls`, `keycloak-tls`, `postgres-tls` | Secret (TLS) | `tls.crt`, `tls.key` | werkplek, Keycloak, postgres |
| `platform-ca` | ConfigMap | `ca.crt` | API, BFF, migratie |

De sleutels, certificaten, cosign-sleutels en SBOM's staan daarnaast in de map die het script
noemt (standaard `$TMPDIR/uitvoeringsplatform-cluster`); `pnpm cluster:af` gooit die weg.

## Back-up en herstel

Per gemeente, met `pg_dump` in het eigen formaat en `pg_restore` (`scripts/cluster/`):

```
pnpm cluster:back-up vlietdorp            # pad op stdout, standaard in de map van het script
pnpm cluster:herstel vlietdorp <bestand>  # één transactie; vervangt alles in gemeente_vlietdorp
pnpm cluster:oefen-herstel vlietdorp      # merkteken, back-up, verlies, herstel, controle
```

- Een back-up bevat ook de audittrail; herstel zet die terug naar de stand van de back-up.
  Wat daarna is geschreven, ook auditregels, is weg. [Q] Wat dat voor M6 betekent.
- De rollen en de database zelf staan niet in de back-up (init-script), de grants wel.
- Back-up en herstel gaan als beheerrol buiten de API om en staan niet in de audittrail
  (ADR-0012). [A] Voor de PoC met synthetische data voldoende.

## Bouwen

De realm-exports (`infra/keycloak/realms/`) en het init-script van postgres
(`infra/compose/init/`) worden gedeeld met compose en staan buiten deze map. Flux laadt die
binnen het artefact; met kubectl kan het alleen zonder load restrictor:

```
kubectl kustomize --load-restrictor LoadRestrictionsNone infra/k8s/overlays/lokaal
```

## keycloak.localhost

In het cluster wijst `keycloak.localhost` via een rewrite in CoreDNS naar de Service `keycloak`,
zodat de issuer binnen en buiten het cluster gelijk is. Op de Mac lossen browsers en curl
`*.localhost` zelf op naar 127.0.0.1; andere programma's (Node, Python) niet. Voor tests met Node
tegen het cluster is één regel in `/etc/hosts` nodig (eenmalig, als beheerder):

```
echo "127.0.0.1 keycloak.localhost" | sudo tee -a /etc/hosts
```

## Bekend

- Keycloak draait in dev-modus met opslag in de pod: na een herstart zijn de realms opnieuw
  geïmporteerd en moeten het secret van de client `werkplek` en de wachtwoorden opnieuw gezet
  worden (`pnpm cluster:af` en `pnpm cluster:op`). [A]
- De images van postgres en Keycloak zijn gelijk aan die in compose; Dependabot werkt ze daar
  bij en `scripts/ci/controleer-k8s-images.mjs` bewaakt dat ze gelijk blijven. Het node-image
  in `infra/kind/cluster.yaml` kent Dependabot niet; ophogen samen met kind.
