#!/bin/bash
# Controleert in een draaiend lokaal cluster wat ADR-0021 en ADR-0022 beloven, en wat de
# rooktest niet ziet (review week 4):
#   - postgres weigert verbindingen zonder TLS (pg_hba.conf, M5);
#   - de objectopslag spreekt https en weigert zonder sleutel; alleen de API komt erbij, alleen op 8443
#     (ADR-0030);
#   - de NetworkPolicies laten alleen de bedoelde verbindingen door (alleen de werkplek bij de BFF
#     en alleen het portaal bij de BFF van het portaal, waarop VERTROUWDE_PROXY_HOPS rust, ADR-0026;
#     alleen de kennisgever bij Mailpit, en de kennisgever alleen naar postgres en Mailpit, ADR-0031;
#     de ketenverzender alleen naar postgres, ADR-0038;
#     de herstelpod van herstel.sh alleen naar postgres, ADR-0021, aanvulling 2026-11-14);
#   - de pod van vernietig.sh komt alleen bij postgres en de objectopslag en krijgt alleen het wachtwoord van de rol
#     vernietiger_<gemeente> van de ene gemeente en, bij een echte run, de sleutel beheer van de objectopslag
#     (ADR-0041, opties 3A, 4A en 6A);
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
. scripts/cluster/netwerkcontroles.sh # ook ok, nok en verwacht

controleer_context
fouten=0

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
# De lijst en de sondes staan in netwerkcontroles.sh: tegelijk per bron-pod, de uitkomsten in de vaste
# volgorde (getest in scripts/ci/test-netwerkcontroles.sh).
netwerkcontroles

echo "== De herstelpod: alleen naar postgres (ADR-0021, aanvulling 2026-11-14)"
# Een pod zoals herstel.sh hem start (gedeeld.sh), met een sonde in plaats van herstel-cli. Hij leeft alleen zo
# lang als de sonde. Per doel open of dicht, op één regel. Het beleid voor uitgaand verkeer van een verse pod is niet
# meteen actief [A]: de sonde (herstel-sonde.mjs) herhaalt de ronde tot de uitkomst klopt en meldt daarna wat er is.
# Na tien seconden begint ze geen nieuwe ronde meer; ze is na hoogstens ongeveer veertien seconden klaar. Blijft een
# doel open, dan faalt de controle (ADR-0021, aanvulling 2026-12-02; getest in scripts/ci/test-herstel-sonde.mjs).
# herstelpod_uitkomst (netwerkcontroles.sh) leest de uitvoer; zonder uitkomst toont ze wat kubectl en de pod zeiden.
herstel_sonde=$(cat scripts/cluster/herstel-sonde.mjs)
herstel_verwacht="open dicht dicht dicht"
herstel_pod="herstel-sonde-$(od -An -N4 -tx1 /dev/urandom | tr -d ' \n')"
herstel_log=$(k -n "$NS" run "$herstel_pod" -i --rm --quiet --restart=Never --image="$(api_image)" \
  --override-type=strategic --overrides="$(herstelpod_overrides "$herstel_pod" "$(api_image)" \
  "$(jq -cn --arg c "$herstel_sonde" --arg v "$herstel_verwacht" \
    '["-e", $c, $v, "postgres:5432", "keycloak:8443", "objectopslag:8443", "api:3000"]')")" \
  </dev/null 2>&1 || true)
herstelpod_uitkomst "herstelpod -> postgres:5432, keycloak:8443, objectopslag:8443, api:3000" "$herstel_verwacht" \
  "$herstel_log"

echo "== De pod die vernietigt: alleen naar postgres en de objectopslag, met alleen de eigen geheimen (ADR-0041)"
# Een pod zoals vernietig.sh hem start (gedeeld.sh), met dezelfde sonde als de herstelpod in plaats van het commando.
vernietig_verwacht="open dicht open dicht"
vernietig_pod="vernietig-sonde-$(od -An -N4 -tx1 /dev/urandom | tr -d ' \n')"
vernietig_log=$(k -n "$NS" run "$vernietig_pod" -i --rm --quiet --restart=Never --image="$(api_image)" \
  --override-type=strategic --overrides="$(vernietigpod_overrides "$vernietig_pod" "$(api_image)" \
  "$(jq -cn --arg c "$herstel_sonde" --arg v "$vernietig_verwacht" \
    '["-e", $c, $v, "postgres:5432", "keycloak:8443", "objectopslag:8443", "api:3000"]')" vlietdorp ja)" \
  </dev/null 2>&1 || true)
herstelpod_uitkomst "pod die vernietigt -> postgres:5432, keycloak:8443, objectopslag:8443, api:3000" \
  "$vernietig_verwacht" "$vernietig_log"
# Welke geheimen de pod krijgt, alleen op naam: bij een echte run het wachtwoord van de rol van deze ene gemeente en
# de sleutel beheer van de objectopslag; bij een proef alleen het wachtwoord. Nooit de beheerrol van postgres, de
# wachtwoorden van de app of die van een andere gemeente.
vernietig_geheimen() { # ja of nee: met de sleutel van de objectopslag
  # Zonder `run -i`: de regel van node is in een oogwenk klaar, en dan kan kubectl de uitvoer missen voordat het zich
  # aan de pod hangt (PR 511: de tweede pod gaf niets). Dus starten, wachten tot hij klaar is en de log lezen.
  local pod uitvoer fase
  pod="vernietig-omgeving-$(od -An -N4 -tx1 /dev/urandom | tr -d ' \n')"
  k -n "$NS" run "$pod" --restart=Never --image="$(api_image)" \
    --override-type=strategic --overrides="$(vernietigpod_overrides "$pod" "$(api_image)" \
    '["-e","console.log(\"geheimen \" + Object.keys(process.env).filter((n) => /PASSWORD|SECRET|GEHEIM/.test(n)).sort().join(\",\"))"]' \
    vlietdorp "$1" | jq -c '.spec.containers[0] |= (.stdin = false | .stdinOnce = false)')" >/dev/null 2>&1 || true
  k -n "$NS" wait --for=jsonpath='{.status.phase}'=Succeeded "pod/$pod" --timeout=60s >/dev/null 2>&1 || true
  uitvoer=$(k -n "$NS" logs "pod/$pod" 2>&1 || true)
  fase=$(k -n "$NS" get pod "$pod" -o jsonpath='{.status.phase}' 2>&1 || true)
  k -n "$NS" delete pod "$pod" --wait=false >/dev/null 2>&1 || true
  if ! printf '%s\n' "$uitvoer" | grep -q '^geheimen '; then
    echo "  (pod $pod zonder uitvoer; fase: $fase; log: $(printf '%s' "$uitvoer" | tail -n 3 | tr '\n' ' '))" >&2
  fi
  printf '%s\n' "$uitvoer" | sed -n 's/^geheimen //p'
}
verwacht "de pod die vernietigt krijgt bij een echte run alleen de eigen rol en de sleutel beheer van de objectopslag" \
  "OBJECTOPSLAG_BEHEER_PASSWORD,VERNIETIGER_VLIETDORP_PASSWORD" "$(vernietig_geheimen ja)"
verwacht "de pod die vernietigt krijgt bij een proef alleen de eigen rol" \
  "VERNIETIGER_VLIETDORP_PASSWORD" "$(vernietig_geheimen nee)"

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
# De client ander blijft niet staan: Fulcio zou hem anders na de controle nog een certificaat geven (dreigingsmodel
# cluster.md, CL1 en actie CLA1). Ook als de controle hierna stopt. Met een vers beheertoken: dat van hierboven
# kan na het ondertekenen verlopen zijn.
ruim_ander_op() {
  beheertoken=$(keycloak_beheertoken "$(geheim_uit keycloak-beheer KEYCLOAK_ADMIN_USER)" "$(geheim_uit keycloak-beheer KEYCLOAK_ADMIN_PASSWORD)")
  kc -X DELETE "$KEYCLOAK/admin/realms/bouw/clients/$ander" >/dev/null
}
trap 'ruim_ander_op || echo "FOUT: de client ander staat nog in de realm bouw" >&2' EXIT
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
trap - EXIT
# Een mislukt verzoek is geen bewijs dat de client weg is: weghalen en nakijken moeten allebei slagen.
if ! ruim_ander_op; then
  nok "de client ander kon niet worden weggehaald uit de realm bouw"
elif ! over=$(kc "$KEYCLOAK/admin/realms/bouw/clients?clientId=ander" | jq -er '[.[] | .id] | length'); then
  nok "niet na te gaan of de client ander weg is uit de realm bouw"
elif [ "$over" -ne 0 ]; then
  nok "de client ander staat nog in de realm bouw"
else
  ok "de client ander is weer weg uit de realm bouw"
fi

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
