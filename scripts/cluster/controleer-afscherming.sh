#!/bin/bash
# Controleert in een draaiend lokaal cluster wat ADR-0021 en ADR-0022 beloven, en wat de
# rooktest niet ziet (review week 4):
#   - postgres weigert verbindingen zonder TLS (pg_hba.conf, M5);
#   - de objectopslag spreekt https en weigert zonder sleutel; alleen de API komt erbij, alleen op 8443
#     (ADR-0030);
#   - de NetworkPolicies laten alleen de bedoelde verbindingen door (alleen de werkplek bij de BFF
#     en alleen het portaal bij de BFF van het portaal, waarop VERTROUWDE_PROXY_HOPS rust, ADR-0026;
#     alleen de kennisgever bij Mailpit, en de kennisgever alleen naar postgres en Mailpit, ADR-0031);
#   - Mailpit spreekt SMTP alleen met TLS (ADR-0031);
#   - Pod Security restricted weigert een pod met meer rechten;
#   - de images zijn ondertekend door de bouwidentiteit, en cosign verify weigert een andere
#     identiteit of uitgever (ADR-0023);
#   - de policy-controller laat in de namespace alleen eigen images met een attestatie van de
#     bouwidentiteit toe, en images van anderen alleen op hun digest (ADR-0023).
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
# Van werkplek en portaal (alpine, met nc) en van API en de BFF's (distroless: alleen node).
vanuit_nginx() { # deployment, host, poort
  k -n "$NS" exec "deploy/$1" -c "$1" -- sh -c "nc -z -w 3 $2 $3" >/dev/null 2>&1 && echo open || echo dicht
}
vanuit_werkplek() { vanuit_nginx werkplek "$@"; }
vanuit_node() { # deployment, host, poort; de container van bff-portaal heet ook bff
  local container=$1
  [ "$1" = bff-portaal ] && container=bff
  k -n "$NS" exec "deploy/$1" -c "$container" -- /nodejs/bin/node -e '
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
verwacht "werkplek -> bff-portaal:3001" dicht "$(vanuit_werkplek bff-portaal 3001)"
verwacht "portaal -> bff-portaal:3001" open "$(vanuit_nginx portaal bff-portaal 3001)"
verwacht "portaal -> bff:3001" dicht "$(vanuit_nginx portaal bff 3001)"
verwacht "portaal -> api:3000" dicht "$(vanuit_nginx portaal api 3000)"
verwacht "portaal -> postgres:5432" dicht "$(vanuit_nginx portaal postgres 5432)"
verwacht "portaal -> keycloak:8443" dicht "$(vanuit_nginx portaal keycloak 8443)"
verwacht "portaal -> internet (1.1.1.1:443)" dicht "$(vanuit_nginx portaal 1.1.1.1 443)"
verwacht "bff -> api:3000" open "$(vanuit_node bff api 3000)"
verwacht "bff -> keycloak:8443" open "$(vanuit_node bff keycloak 8443)"
verwacht "bff -> postgres:5432" dicht "$(vanuit_node bff postgres 5432)"
verwacht "bff -> internet (1.1.1.1:443)" dicht "$(vanuit_node bff 1.1.1.1 443)"
verwacht "bff-portaal -> api:3000" open "$(vanuit_node bff-portaal api 3000)"
verwacht "bff-portaal -> keycloak:8443" open "$(vanuit_node bff-portaal keycloak 8443)"
verwacht "bff-portaal -> postgres:5432" dicht "$(vanuit_node bff-portaal postgres 5432)"
verwacht "bff-portaal -> internet (1.1.1.1:443)" dicht "$(vanuit_node bff-portaal 1.1.1.1 443)"
verwacht "api -> postgres:5432" open "$(vanuit_node api postgres 5432)"
verwacht "api -> keycloak:8443" open "$(vanuit_node api keycloak 8443)"
verwacht "api -> bff:3001" dicht "$(vanuit_node api bff 3001)"
verwacht "api -> internet (1.1.1.1:443)" dicht "$(vanuit_node api 1.1.1.1 443)"
# Alleen de werkplek bij de BFF en het portaal bij de BFF van het portaal: daarop rust
# VERTROUWDE_PROXY_HOPS=1 (dreigingsmodel D1).
verwacht "postgres -> bff:3001" dicht "$(vanuit_postgres bff 3001)"
verwacht "postgres -> bff-portaal:3001" dicht "$(vanuit_postgres bff-portaal 3001)"
verwacht "api -> bff-portaal:3001" dicht "$(vanuit_node api bff-portaal 3001)"
# De objectopslag (ADR-0030): alleen de API (en de migratie), alleen S3 over https. 8333 en 18333
# luisteren wel op de pod; de NetworkPolicy houdt ze dicht.
verwacht "api -> objectopslag:8443" open "$(vanuit_node api objectopslag 8443)"
verwacht "api -> objectopslag:8333 (S3 zonder TLS)" dicht "$(vanuit_node api objectopslag 8333)"
verwacht "api -> objectopslag:18333 (gRPC van S3)" dicht "$(vanuit_node api objectopslag 18333)"
verwacht "bff -> objectopslag:8443" dicht "$(vanuit_node bff objectopslag 8443)"
verwacht "bff-portaal -> objectopslag:8443" dicht "$(vanuit_node bff-portaal objectopslag 8443)"
verwacht "werkplek -> objectopslag:8443" dicht "$(vanuit_werkplek objectopslag 8443)"
verwacht "portaal -> objectopslag:8443" dicht "$(vanuit_nginx portaal objectopslag 8443)"
verwacht "postgres -> objectopslag:8443" dicht "$(vanuit_postgres objectopslag 8443)"
vanuit_objectopslag() { # host, poort; busybox nc in het image
  k -n "$NS" exec statefulset/objectopslag -c objectopslag -- sh -c "nc -w 3 $1 $2 </dev/null" >/dev/null 2>&1 &&
    echo open || echo dicht
}
verwacht "objectopslag -> internet (1.1.1.1:443)" dicht "$(vanuit_objectopslag 1.1.1.1 443)"
verwacht "objectopslag -> postgres:5432" dicht "$(vanuit_objectopslag postgres 5432)"
# De kennisgever en Mailpit (ADR-0031): de kennisgever is de enige met een weg naar een mailserver, en
# kan verder alleen bij postgres (als de eigen rol). Niemand anders bij Mailpit, en 8025 (de mail in de
# browser en de HTTP-API) voor niemand.
verwacht "kennisgever -> mailpit:1025" open "$(vanuit_node kennisgever mailpit 1025)"
verwacht "kennisgever -> postgres:5432" open "$(vanuit_node kennisgever postgres 5432)"
verwacht "kennisgever -> mailpit:8025" dicht "$(vanuit_node kennisgever mailpit 8025)"
verwacht "kennisgever -> api:3000" dicht "$(vanuit_node kennisgever api 3000)"
verwacht "kennisgever -> keycloak:8443" dicht "$(vanuit_node kennisgever keycloak 8443)"
verwacht "kennisgever -> objectopslag:8443" dicht "$(vanuit_node kennisgever objectopslag 8443)"
verwacht "kennisgever -> internet (1.1.1.1:443)" dicht "$(vanuit_node kennisgever 1.1.1.1 443)"
verwacht "kennisgever -> internet (1.1.1.1:25, SMTP)" dicht "$(vanuit_node kennisgever 1.1.1.1 25)"
verwacht "api -> mailpit:1025" dicht "$(vanuit_node api mailpit 1025)"
verwacht "bff -> mailpit:1025" dicht "$(vanuit_node bff mailpit 1025)"
verwacht "bff-portaal -> mailpit:1025" dicht "$(vanuit_node bff-portaal mailpit 1025)"
verwacht "werkplek -> mailpit:1025" dicht "$(vanuit_werkplek mailpit 1025)"
verwacht "portaal -> mailpit:1025" dicht "$(vanuit_nginx portaal mailpit 1025)"
verwacht "postgres -> mailpit:1025" dicht "$(vanuit_postgres mailpit 1025)"
verwacht "api -> mailpit:8025" dicht "$(vanuit_node api mailpit 8025)"
vanuit_mailpit() { # host, poort; busybox nc in het image (Alpine)
  k -n "$NS" exec deploy/mailpit -c mailpit -- sh -c "nc -w 3 $1 $2 </dev/null" >/dev/null 2>&1 &&
    echo open || echo dicht
}
verwacht "mailpit -> internet (1.1.1.1:443)" dicht "$(vanuit_mailpit 1.1.1.1 443)"
verwacht "mailpit -> internet (1.1.1.1:25, SMTP)" dicht "$(vanuit_mailpit 1.1.1.1 25)"
verwacht "mailpit -> postgres:5432" dicht "$(vanuit_mailpit postgres 5432)"

echo "== Mailpit: SMTP alleen met TLS (ADR-0031)"
# Vanuit de kennisgever: met TLS en de CA van het cluster (NODE_EXTRA_CA_CERTS) groet Mailpit met 220;
# zonder TLS zegt hij niets (hij wacht op een TLS-handshake).
smtp_groet() { # tls of tekst
  k -n "$NS" exec deploy/kennisgever -c kennisgever -- /nodejs/bin/node -e '
    const tls = process.argv[1] === "tls";
    const s = tls ? require("tls").connect({ host: "mailpit", port: 1025, servername: "mailpit" })
      : require("net").connect(1025, "mailpit");
    s.setTimeout(3000);
    s.once("data", (d) => { console.log(String(d).slice(0, 3)); process.exit(0); });
    s.on("timeout", () => { console.log("stil"); process.exit(0); });
    s.on("error", (f) => { console.log("fout " + (f.code ?? f.message)); process.exit(0); });
  ' "$1" 2>/dev/null || echo fout
}
verwacht "SMTP met TLS en een geldig certificaat" 220 "$(smtp_groet tls)"
verwacht "SMTP zonder TLS" stil "$(smtp_groet tekst)"

echo "== objectopslag: TLS en geen open toegang (ADR-0030)"
# Vanuit de API, met de CA van het cluster (NODE_EXTRA_CA_CERTS): https klopt, en zonder sleutel 403.
s3_anoniem=$(k -n "$NS" exec deploy/api -c api -- /nodejs/bin/node -e '
  fetch("https://objectopslag:8443/").then((a) => console.log(a.status), (f) => console.log("fout " + (f.cause?.code ?? f.message)));
' 2>/dev/null || echo "fout")
verwacht "objectopslag over https zonder sleutel" 403 "$s3_anoniem"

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

echo "== Policy-controller: wat het cluster in $NS toelaat (ADR-0023)"
# Pods die Pod Security restricted doorstaan, alleen via de server (admission, niets start). Een
# weigering telt alleen als de policy-controller hem geeft.
toegang() { # naam, image
  local overrides uit
  overrides=$(jq -cn --arg image "$2" '{spec: {securityContext: {runAsNonRoot: true, runAsUser: 65532,
    seccompProfile: {type: "RuntimeDefault"}}, containers: [{name: "proef", image: $image,
    securityContext: {allowPrivilegeEscalation: false, capabilities: {drop: ["ALL"]}}}]}}')
  if uit=$(k -n "$NS" run "$1" --image="$2" --restart=Never --dry-run=server --overrides="$overrides" -o name 2>&1); then
    echo toegelaten
  elif grep -q 'admission webhook "policy.sigstore.dev" denied' <<<"$uit"; then
    echo geweigerd
  else
    echo "fout: $(tail -1 <<<"$uit")"
  fi
}
proefimage() { # soort; een eigen image zonder attestatie, per run uniek
  local map
  map=$(mktemp -d "${tmp%/}/proefimage.XXXXXX")
  printf 'FROM scratch\nCOPY x /x\n' >"$map/Dockerfile"
  echo "$1 $(date +%s) $RANDOM" >"$map/x"
  docker build -q -t "localhost:5001/uitvoeringsplatform/proef:$1" "$map" >/dev/null
  docker push -q "localhost:5001/uitvoeringsplatform/proef:$1" >/dev/null
  rm -rf "$map"
  echo "localhost:5001/uitvoeringsplatform/proef@$(docker buildx imagetools inspect \
    "localhost:5001/uitvoeringsplatform/proef:$1" --format '{{json .Manifest}}' | jq -r .digest)"
}
tmp="${TMPDIR:-/tmp}"
verwacht "eigen image (API), attestatie van $BOUW_IDENTITEIT" toegelaten "$(toegang proef-eigen "$image")"
verwacht "eigen image zonder attestatie" geweigerd "$(toegang proef-zonder "$(proefimage zonder)")"

# Een tweede identiteit in dezelfde realm: Fulcio geeft haar een certificaat, het cluster niet.
geheim_uit() { k -n "$NS" get secret "$1" -o jsonpath="{.data.$2}" | base64 -d; }
beheertoken=$(keycloak_beheertoken "$(geheim_uit keycloak-beheer KEYCLOAK_ADMIN_USER)" "$(geheim_uit keycloak-beheer KEYCLOAK_ADMIN_PASSWORD)")
if [ -z "$(kc "$KEYCLOAK/admin/realms/bouw/clients?clientId=ander" | jq -r '.[0].id // empty')" ]; then
  kc -X POST "$KEYCLOAK/admin/realms/bouw/clients" -d '{"clientId":"ander","enabled":true,"publicClient":false,
    "serviceAccountsEnabled":true,"standardFlowEnabled":false,"protocolMappers":[{"name":"audience sigstore",
    "protocol":"openid-connect","protocolMapper":"oidc-audience-mapper",
    "config":{"included.client.audience":"sigstore","access.token.claim":"true"}}]}'
fi
ander=$(kc "$KEYCLOAK/admin/realms/bouw/clients?clientId=ander" | jq -r '.[0].id')
ander_geheim=$(kc -X POST "$KEYCLOAK/admin/realms/bouw/clients/$ander/client-secret" | jq -r .value)
ander_account=$(kc "$KEYCLOAK/admin/realms/bouw/clients/$ander/service-account-user" | jq -r .id)
kc -X PUT "$KEYCLOAK/admin/realms/bouw/users/$ander_account" -d '{"email":"ander@uitvoeringsplatform.test","emailVerified":true}'
ander_token=$(kc_curl -d grant_type=client_credentials -d client_id=ander --data-urlencode "client_secret=$ander_geheim" \
  "$BOUW_UITGEVER/protocol/openid-connect/token" | jq -r .access_token)
ref=$(proefimage ander)
cosign_lokaal attest --yes --identity-token "$ander_token" --signing-config "$SIGSTORE/signing-config.json" \
  --trusted-root "$SIGSTORE/trusted_root.json" --type cyclonedx --predicate "$STAAT/sbom/api.cdx.json" "$ref" >/dev/null 2>&1 ||
  fout "attestatie met de identiteit ander@uitvoeringsplatform.test"
verwacht "attestatie van een andere identiteit (ander@uitvoeringsplatform.test)" geweigerd "$(toegang proef-ander "$ref")"

# Een gewone sleutel, zonder Fulcio en zonder tijdstempel.
sleutels=$(mktemp -d "${tmp%/}/sleutels.XXXXXX")
(cd "$sleutels" && COSIGN_PASSWORD="" cosign generate-key-pair >/dev/null 2>&1)
jq '.caUrls = [] | .tsaUrls = []' "$SIGSTORE/signing-config.json" >"$sleutels/signing-config.json"
ref=$(proefimage sleutel)
cosign_lokaal attest --yes --key "$sleutels/cosign.key" --signing-config "$sleutels/signing-config.json" \
  --type cyclonedx --predicate "$STAAT/sbom/api.cdx.json" "$ref" >/dev/null 2>&1 || fout "attestatie met een gewone sleutel"
rm -rf "$sleutels"
verwacht "attestatie met een gewone sleutel" geweigerd "$(toegang proef-sleutel "$ref")"

# Onbekende images, op digest: geen passende ClusterImagePolicy.
registry=$(grep -m1 -E '^[[:space:]]*image:' infra/kind/registry/compose.yml | awk '{print $2}')
verwacht "onbekend image ($registry)" geweigerd "$(toegang proef-onbekend "$registry")"
verwacht "postgres op een andere digest" geweigerd \
  "$(toegang proef-postgres "postgres@sha256:$(printf 'a%.0s' $(seq 1 64))")"
verwacht "objectopslag op een andere digest" geweigerd \
  "$(toegang proef-objectopslag "chrislusf/seaweedfs@sha256:$(printf 'a%.0s' $(seq 1 64))")"
verwacht "Mailpit op een andere digest" geweigerd \
  "$(toegang proef-mailpit "axllent/mailpit@sha256:$(printf 'a%.0s' $(seq 1 64))")"
verwacht "Keycloak op een andere digest" geweigerd \
  "$(toegang proef-keycloak "quay.io/keycloak/keycloak@sha256:$(printf 'a%.0s' $(seq 1 64))")"

echo
if [ "$fouten" -gt 0 ]; then echo "$fouten controle(s) mislukt."; exit 1; fi
echo "Alle controles op de afscherming groen."
