#!/bin/bash
# Controleert in een draaiend lokaal cluster wat ADR-0021 en ADR-0022 beloven, en wat de
# rooktest niet ziet (review week 4):
#   - postgres weigert verbindingen zonder TLS (pg_hba.conf, M5);
#   - de NetworkPolicies laten alleen de bedoelde verbindingen door (en alleen de werkplek bij de
#     BFF, waarop VERTROUWDE_PROXY_HOPS rust);
#   - Pod Security restricted weigert een pod met meer rechten;
#   - de images zijn ondertekend door de bouwidentiteit, en cosign verify weigert een andere
#     identiteit of uitgever (ADR-0023).
# Elke controle meldt ok of FOUT; aan het eind het aantal fouten. Gebruik:
#   bash scripts/cluster/controleer-afscherming.sh   (na pnpm cluster:op)
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/cluster/gedeeld.sh

controleer_context
fouten=0
ok() { echo "ok: $1"; }
nok() { echo "FOUT: $1"; fouten=$((fouten + 1)); }

echo "== postgres en TLS"
# Met het juiste wachtwoord, zodat alleen TLS verschilt met de controle hierna.
if in_postgres sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" psql "host=127.0.0.1 sslmode=disable user=$POSTGRES_USER dbname=beheer" -tAc "select 1"' >/dev/null 2>&1; then
  nok "postgres accepteert een verbinding zonder TLS"
else
  ok "postgres weigert een verbinding zonder TLS"
fi
ssl=$(in_postgres sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" psql "host=127.0.0.1 sslmode=require user=$POSTGRES_USER dbname=beheer" -tAc "select ssl from pg_stat_ssl where pid = pg_backend_pid()"' 2>/dev/null || true)
if [ "$ssl" = t ]; then ok "postgres accepteert een verbinding met TLS"; else nok "geen verbinding met TLS (kreeg: ${ssl:-niets})"; fi

echo "== NetworkPolicies (open of dicht, gezien vanuit de pod)"
# Van de werkplek (alpine, met nc) en van API en BFF (distroless: alleen node).
vanuit_werkplek() { # host, poort
  k -n "$NS" exec deploy/werkplek -c werkplek -- sh -c "nc -z -w 3 $1 $2" >/dev/null 2>&1 && echo open || echo dicht
}
vanuit_node() { # deployment, host, poort
  k -n "$NS" exec "deploy/$1" -c "$1" -- /nodejs/bin/node -e '
    const s = require("net").connect(Number(process.argv[2]), process.argv[1]);
    s.setTimeout(3000);
    s.on("connect", () => { console.log("open"); process.exit(0); });
    for (const e of ["timeout", "error"]) s.on(e, () => { console.log("dicht"); process.exit(0); });
  ' "$2" "$3" 2>/dev/null || echo dicht
}
vanuit_postgres() { # host, poort; postgres (Debian) heeft bash, maar geen nc
  in_postgres timeout 3 bash -c "</dev/tcp/$1/$2" >/dev/null 2>&1 && echo open || echo dicht
}
verwacht() { # wat, verwacht, gekregen
  if [ "$2" = "$3" ]; then ok "$1: $3"; else nok "$1: $3, verwacht $2"; fi
}
verwacht "werkplek -> bff:3001" open "$(vanuit_werkplek bff 3001)"
verwacht "werkplek -> api:3000" dicht "$(vanuit_werkplek api 3000)"
verwacht "werkplek -> postgres:5432" dicht "$(vanuit_werkplek postgres 5432)"
verwacht "werkplek -> keycloak:8443" dicht "$(vanuit_werkplek keycloak 8443)"
verwacht "werkplek -> internet (1.1.1.1:443)" dicht "$(vanuit_werkplek 1.1.1.1 443)"
verwacht "bff -> api:3000" open "$(vanuit_node bff api 3000)"
verwacht "bff -> keycloak:8443" open "$(vanuit_node bff keycloak 8443)"
verwacht "bff -> postgres:5432" dicht "$(vanuit_node bff postgres 5432)"
verwacht "bff -> internet (1.1.1.1:443)" dicht "$(vanuit_node bff 1.1.1.1 443)"
verwacht "api -> postgres:5432" open "$(vanuit_node api postgres 5432)"
verwacht "api -> keycloak:8443" open "$(vanuit_node api keycloak 8443)"
verwacht "api -> bff:3001" dicht "$(vanuit_node api bff 3001)"
verwacht "api -> internet (1.1.1.1:443)" dicht "$(vanuit_node api 1.1.1.1 443)"
# Alleen de werkplek bij de BFF: daarop rust VERTROUWDE_PROXY_HOPS=1 (dreigingsmodel D1).
verwacht "postgres -> bff:3001" dicht "$(vanuit_postgres bff 3001)"

echo "== Pod Security restricted"
if k -n "$NS" run afscherming-proef --image=busybox --restart=Never --privileged --dry-run=server -o name >/dev/null 2>&1; then
  nok "een pod met --privileged wordt toegelaten"
else
  ok "een pod met --privileged wordt geweigerd"
fi

echo "== cosign (keyless, eigen Fulcio en TSA, ADR-0023)"
image=$(k -n flux-system get kustomization "$NAAM" -o jsonpath='{.spec.images[?(@.name=="uitvoeringsplatform/api")].newName}@{.spec.images[?(@.name=="uitvoeringsplatform/api")].digest}')
[[ "$image" == localhost:5001/*@sha256:* ]] || fout "geen image van de API in de Kustomization van Flux"
if cosign_controleer verify "$image" >/dev/null 2>&1; then
  ok "handtekening van de API is van $BOUW_IDENTITEIT"
else
  nok "handtekening van de API is niet van $BOUW_IDENTITEIT"
fi
if cosign_controleer verify-attestation "$image" "$BOUW_IDENTITEIT" --type cyclonedx >/dev/null 2>&1; then
  ok "SBOM-attestatie van de API is van $BOUW_IDENTITEIT"
else
  nok "SBOM-attestatie van de API is niet van $BOUW_IDENTITEIT"
fi
if cosign_controleer verify "$image" iemand@anders.test >/dev/null 2>&1; then
  nok "cosign verify accepteert een andere identiteit"
else
  ok "cosign verify weigert een andere identiteit"
fi
if cosign_lokaal verify --trusted-root "$SIGSTORE/trusted_root.json" --certificate-identity "$BOUW_IDENTITEIT" \
  --certificate-oidc-issuer "$KEYCLOAK/realms/vlietdorp" --use-signed-timestamps --insecure-ignore-sct \
  --insecure-ignore-tlog=true "$image" >/dev/null 2>&1; then
  nok "cosign verify accepteert een andere uitgever"
else
  ok "cosign verify weigert een andere uitgever"
fi

echo
if [ "$fouten" -gt 0 ]; then echo "$fouten controle(s) mislukt."; exit 1; fi
echo "Alle controles op de afscherming groen."
