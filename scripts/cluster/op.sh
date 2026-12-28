#!/bin/bash
# Bouwt het lokale cluster van niets tot een werkend platform (ADR-0021, ADR-0022):
#   kind-cluster met een lokale registry, images bouwen, SBOM en scannen, wegwerpsecrets en
#   certificaten, Flux vanaf een OCI-artefact van infra/ in twee delen, en een rooktest die via
#   de werkplek inlogt en de werkvoorraad ophaalt, en via het portaal (ADR-0026) de eigen meldingen.
# De volgorde (ADR-0021, aanvulling 2026-11-13):
#   1. Images bouwen, SBOM en scan lopen op de achtergrond, met de uitvoer in $STAAT/bouwen.log.
#      Daarvoor is geen cluster nodig.
#   2. Intussen op de voorgrond: registry en kind, certificaten, Sigstore-CA, CoreDNS, secrets,
#      Flux, het OCI-artefact en het fundament met Keycloak. De handtekening van de objectopslag
#      alleen met CONTROLEER_SEAWEEDFS=ja; anders geldt de digest (ADR-0023, aanvulling 2026-11-13).
#   3. Dan wacht het script op het bouwen, toont de log in één blok en pusht de images. Faalt het
#      bouwen, dan stopt het script met die log, ook al eerder, bij het begin van een stap.
#   4. Dan ondertekent het script de images keyless, met een eigen Fulcio en TSA en een token van
#      de realm bouw (ADR-0023), en pas daarna rolt Flux de apps uit.
# Stopt het script om een andere reden, dan stopt het ook het bouwen (trap). Getest zonder cluster
# in scripts/ci/test-cluster-op.sh.
# Alleen het lokale kind-cluster: elke kubectl en flux krijgt de context kind-uitvoeringsplatform
# mee, en die moet naar 127.0.0.1 wijzen (CLAUDE.md).
#
# Geheimen, sleutels en certificaten staan alleen in $STAAT (standaard een tijdelijke map) en
# in het cluster, nooit in de repository. Wachtwoorden van de testgebruikers komen alleen op het
# scherm. Weggooien: pnpm cluster:af.
#
# Vereist Docker, kind v0.33.0, flux v2.9.6, cosign v3.1.3, kubectl, jq, openssl, curl en git,
# en de poorten 3004, 5001, 5173, 5174, 5555 en 8443 vrij.
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/cluster/gedeeld.sh

begin=$(date +%s)
REGISTRY=localhost:5001
DOELTIJD=900

# Images bouwen, SBOM en scan op de achtergrond (scripts/ci/images.sh), in een eigen procesgroep
# (set -m), zodat bouwen_stoppen ook docker en Trivy stopt. Bash 3.2 op macOS kent geen wait -n; het
# bouwen schrijft daarom zelf zijn exitcode in $STAAT/bouwen.status, en de uitvoer in bouwen.log.
bouw_pid=
bouwen_starten() {
  set -m
  (
    bouw_begin=$(date +%s)
    if IMAGE_PREFIX="$REGISTRY/uitvoeringsplatform" IMAGE_TAG="$tag" SBOM_MAP="$STAAT/sbom" \
      bash scripts/ci/images.sh </dev/null >"$STAAT/bouwen.log" 2>&1; then
      code=0
    else
      code=$?
    fi
    echo "(klaar na $(($(date +%s) - bouw_begin))s, exitcode $code)" >>"$STAAT/bouwen.log"
    echo "$code" >"$STAAT/bouwen.status.nieuw"
    mv "$STAAT/bouwen.status.nieuw" "$STAAT/bouwen.status"
  ) &
  bouw_pid=$!
  set +m
}
bouwen_stoppen() { # de hele procesgroep, als het bouwen nog loopt
  if [ -n "$bouw_pid" ]; then
    kill -TERM -- "-$bouw_pid" 2>/dev/null || true
    wait "$bouw_pid" 2>/dev/null || true
    bouw_pid=
  fi
}
bouwen_afwachten() { # wacht op het bouwen, toont de log in één blok, en stopt als het mislukte
  local code
  wait "$bouw_pid" 2>/dev/null || true
  bouw_pid=
  code=$(cat "$STAAT/bouwen.status" 2>/dev/null || echo onbekend)
  echo; echo "== Uitvoer van images bouwen, SBOM en scan ($STAAT/bouwen.log)"
  cat "$STAAT/bouwen.log"
  [ "$code" = 0 ] || fout "images bouwen, SBOM of scan mislukt (exitcode $code); de log staat hierboven"
}
trap bouwen_stoppen EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

stap() {
  # Faalde het bouwen al, dan nu stoppen, met de log; niet pas als de images nodig zijn.
  if [ -n "$bouw_pid" ] && [ -s "$STAAT/bouwen.status" ] && [ "$(cat "$STAAT/bouwen.status")" != 0 ]; then
    bouwen_afwachten
  fi
  echo; echo "== $1 ($(($(date +%s) - begin))s)"
}
hoofdletters() { echo "$1" | tr '[:lower:]' '[:upper:]'; }
geheim() { openssl rand -hex 24; }
sigstore_compose() {
  STAAT="$STAAT" GEBRUIKER="$(id -u):$(id -g)" FULCIO_CA_WACHTWOORD="$(cat "$SIGSTORE/fulcio-ca.wachtwoord")" \
    docker compose -f infra/kind/sigstore/compose.yml "$@"
}

stap "Controles vooraf"
docker info >/dev/null 2>&1 || fout "Docker draait niet."
for programma in docker kind flux cosign kubectl jq openssl curl git; do
  command -v "$programma" >/dev/null || fout "$programma ontbreekt."
done
kind version | grep -q '^kind v0\.33\.0 ' || fout "kind v0.33.0 vereist (ADR-0021), gevonden: $(kind version)"
flux version --client | grep -q 'flux: v2\.9\.6$' || fout "flux v2.9.6 vereist (ADR-0021)"
cosign version 2>/dev/null | grep -q 'GitVersion: *v3\.1\.3$' || fout "cosign v3.1.3 vereist (ADR-0022)"
if kind get clusters 2>/dev/null | grep -qx "$NAAM"; then
  fout "cluster $NAAM bestaat al; eerst pnpm cluster:af"
fi
for poort in 3004 5001 5173 5174 5555 8443; do
  if curl -s -o /dev/null --connect-timeout 1 "http://127.0.0.1:$poort/"; then
    fout "poort $poort is bezet (draait er nog een registry, devserver, Keycloak, Fulcio of TSA?)"
  fi
done
wis_staat
mkdir -p "$STAAT/tls" "$STAAT/sbom" "$SIGSTORE"
chmod 700 "$STAAT"

stap "Images bouwen, SBOM en scan op de achtergrond (ADR-0022)"
tag="lokaal-$(git rev-parse --short HEAD)-$(date +%Y%m%d%H%M%S)"
bouwen_starten
echo "ok: $tag, de log in $STAAT/bouwen.log"

stap "Registry en kind-cluster"
docker compose -f infra/kind/registry/compose.yml up -d --wait --quiet-pull
kind create cluster --config infra/kind/cluster.yaml --wait 120s
controleer_context
docker network connect kind uitvoeringsplatform-registry 2>/dev/null || true
# containerd haalt localhost:5001 bij de registry op het Docker-netwerk.
for node in $(kind get nodes --name "$NAAM"); do
  docker exec "$node" sh -c 'mkdir -p /etc/containerd/certs.d/localhost:5001 &&
    printf "[host.\"http://uitvoeringsplatform-registry:5000\"]\n" > /etc/containerd/certs.d/localhost:5001/hosts.toml'
done

stap "Certificaten (CA per cluster, 30 dagen)"
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -days 30 \
  -subj "/CN=Uitvoeringsplatform lokaal $(date +%Y-%m-%d)" \
  -addext basicConstraints=critical,CA:TRUE -addext keyUsage=critical,keyCertSign,cRLSign \
  -keyout "$STAAT/tls/ca.key" -out "$STAAT/tls/ca.crt" 2>/dev/null
certificaat() { # naam, subjectAltName
  openssl req -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -subj "/CN=$1" \
    -keyout "$STAAT/tls/$1.key" -out "$STAAT/tls/$1.csr" 2>/dev/null
  printf 'subjectAltName=%s\nextendedKeyUsage=serverAuth\nbasicConstraints=critical,CA:FALSE\n' "$2" >"$STAAT/tls/$1.ext"
  openssl x509 -req -in "$STAAT/tls/$1.csr" -CA "$STAAT/tls/ca.crt" -CAkey "$STAAT/tls/ca.key" \
    -CAcreateserial -days 30 -extfile "$STAAT/tls/$1.ext" -out "$STAAT/tls/$1.crt" 2>/dev/null
}
certificaat werkplek "DNS:localhost,IP:127.0.0.1"
# Het portaal staat op dezelfde host, met een eigen sleutel (ADR-0026).
certificaat portaal "DNS:localhost,IP:127.0.0.1"
certificaat keycloak "DNS:keycloak.localhost"
# 127.0.0.1 voor de testgegevens via kubectl port-forward (scripts/cluster/specificaties.sh).
certificaat postgres "DNS:postgres,DNS:postgres.$NS.svc,DNS:postgres.$NS.svc.cluster.local,IP:127.0.0.1"
certificaat objectopslag "DNS:objectopslag,DNS:objectopslag.$NS.svc,DNS:objectopslag.$NS.svc.cluster.local"
# Mailpit (ADR-0031): SMTP met TLS voor de kennisgever.
certificaat mailpit "DNS:mailpit,DNS:mailpit.$NS.svc,DNS:mailpit.$NS.svc.cluster.local"

stap "Eigen Sigstore: CA voor Fulcio en sleutel voor de TSA, per cluster (ADR-0023)"
# Fulcio: een CA met een versleutelde sleutel (fileca). Het wachtwoord alleen in $SIGSTORE.
geheim >"$SIGSTORE/fulcio-ca.wachtwoord"
openssl ecparam -name prime256v1 -genkey -noout 2>/dev/null |
  openssl pkcs8 -topk8 -v2 aes-256-cbc -passout "file:$SIGSTORE/fulcio-ca.wachtwoord" -out "$SIGSTORE/fulcio-ca.key"
openssl req -x509 -new -key "$SIGSTORE/fulcio-ca.key" -passin "file:$SIGSTORE/fulcio-ca.wachtwoord" -days 30 \
  -subj "/O=Uitvoeringsplatform lokaal/CN=Fulcio $(date +%Y-%m-%d)" \
  -addext basicConstraints=critical,CA:TRUE,pathlen:0 -addext keyUsage=critical,keyCertSign,cRLSign \
  -out "$SIGSTORE/fulcio-ca.crt" 2>/dev/null
# TSA: een eigen root en een certificaat alleen voor tijdstempels. De sleutel van de root is daarna
# niet meer nodig.
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -days 30 \
  -subj "/O=Uitvoeringsplatform lokaal/CN=TSA-root $(date +%Y-%m-%d)" \
  -addext basicConstraints=critical,CA:TRUE,pathlen:0 -addext keyUsage=critical,keyCertSign,cRLSign \
  -keyout "$SIGSTORE/tsa-root.key" -out "$SIGSTORE/tsa-root.crt" 2>/dev/null
openssl req -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -subj "/O=Uitvoeringsplatform lokaal/CN=TSA" \
  -keyout "$SIGSTORE/tsa.key" -out "$SIGSTORE/tsa.csr" 2>/dev/null
printf 'basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\nextendedKeyUsage=critical,timeStamping\n' \
  >"$SIGSTORE/tsa.ext"
openssl x509 -req -in "$SIGSTORE/tsa.csr" -CA "$SIGSTORE/tsa-root.crt" -CAkey "$SIGSTORE/tsa-root.key" \
  -CAcreateserial -days 30 -extfile "$SIGSTORE/tsa.ext" -out "$SIGSTORE/tsa.crt" 2>/dev/null
rm -f "$SIGSTORE/tsa-root.key" "$SIGSTORE/tsa.csr" "$SIGSTORE/tsa.ext"
cat "$SIGSTORE/tsa.crt" "$SIGSTORE/tsa-root.crt" >"$SIGSTORE/tsa-keten.pem"
# Fulcio haalt de sleutels van Keycloak via https; alleen de uitgever bouw telt.
cp "$STAAT/tls/ca.crt" "$SIGSTORE/cluster-ca.crt"
cat >"$SIGSTORE/fulcio-config.yaml" <<EOF
oidc-issuers:
  $BOUW_UITGEVER:
    issuer-url: $BOUW_UITGEVER
    client-id: sigstore
    type: email
EOF
# Wat cosign en straks het cluster vertrouwen: deze CA en deze TSA, geen transparantielog.
der() { openssl x509 -in "$1" -outform der | base64 | tr -d '\n'; }
jq -n --arg fulcio "$(der "$SIGSTORE/fulcio-ca.crt")" --arg tsa "$(der "$SIGSTORE/tsa.crt")" \
  --arg tsaroot "$(der "$SIGSTORE/tsa-root.crt")" --arg van "$(date -u +%Y-%m-%dT%H:%M:%SZ)" '{
    mediaType: "application/vnd.dev.sigstore.trustedroot+json;version=0.1", tlogs: [], ctlogs: [],
    certificateAuthorities: [{subject: {organization: "Uitvoeringsplatform lokaal", commonName: "Fulcio"},
      uri: "http://127.0.0.1:5555", certChain: {certificates: [{rawBytes: $fulcio}]}, validFor: {start: $van}}],
    timestampAuthorities: [{subject: {organization: "Uitvoeringsplatform lokaal", commonName: "TSA"},
      uri: "http://127.0.0.1:3004", certChain: {certificates: [{rawBytes: $tsa}, {rawBytes: $tsaroot}]},
      validFor: {start: $van}}]}' >"$SIGSTORE/trusted_root.json"
jq -n --arg van "$(date -u +%Y-%m-%dT%H:%M:%SZ)" '{
    mediaType: "application/vnd.dev.sigstore.signingconfig.v0.2+json",
    caUrls: [{url: "http://127.0.0.1:5555", majorApiVersion: 1, validFor: {start: $van}, operator: "lokaal"}],
    oidcUrls: [], rekorTlogUrls: [],
    tsaUrls: [{url: "http://127.0.0.1:3004/api/v1/timestamp", majorApiVersion: 1, validFor: {start: $van}, operator: "lokaal"}],
    rekorTlogConfig: {selector: "ANY"}, tsaConfig: {selector: "ANY"}}' >"$SIGSTORE/signing-config.json"
echo "ok: CA voor Fulcio, sleutel en keten voor de TSA, trusted root en signing-config"

stap "CoreDNS: keycloak.localhost wijst in het cluster naar de Service keycloak"
k -n kube-system get configmap coredns -o json |
  jq --arg regel "    rewrite name exact keycloak.localhost keycloak.$NS.svc.cluster.local answer auto" \
    '.data.Corefile |= (if contains("keycloak.localhost") then . else sub("    ready\n"; "    ready\n\($regel)\n") end)' |
  k replace -f - >/dev/null
k -n kube-system rollout restart deployment coredns >/dev/null
k -n kube-system rollout status deployment coredns --timeout=120s >/dev/null

stap "Namespace, wegwerpsecrets en certificaten in het cluster"
k create namespace "$NS" >/dev/null
secret() { k -n "$NS" create secret generic "$@" >/dev/null; }
secret postgres-beheer --from-literal=POSTGRES_ADMIN_USER=beheer --from-literal=POSTGRES_ADMIN_PASSWORD="$(geheim)"
# Per databaserol een eigen Secret met een wachtwoord per gemeente (ADR-0012, ADR-0050), zodat een pod alleen de rollen krijgt die hij nodig heeft:
# database-gemeenten voor de app-rol, en database-<rol> voor elke andere.
# De lijst op 3, zodat een commando in de lus er niet uit leest. Geen mapfile: bash 3.2 op macOS (ADR-0021).
while read -r rol <&3; do
  wachtwoorden=()
  for gemeente in "${GEMEENTEN[@]}"; do
    wachtwoorden+=("--from-literal=$(hoofdletters "$rol")_$(hoofdletters "$gemeente")_PASSWORD=$(geheim)")
  done
  if [ "$rol" = app ]; then naam=database-gemeenten; else naam="database-$rol"; fi
  secret "$naam" "${wachtwoorden[@]}"
done 3<infra/compose/init/rollen-per-gemeente.txt
# Het nagebootste financiële systeem heeft een eigen database met één eigen rol (ADR-0049, optie 5A).
secret financieel-nagebootst --from-literal=FINANCIEEL_NAGEBOOTST_PASSWORD="$(geheim)"
# Het geheim waarmee de API de sleutel van een kind uitrekent (Jeugd, ADR-0043, optie 2A); alleen voor de API.
secret kindsleutel --from-literal=KINDSLEUTEL_GEHEIM="$(geheim)"
# De objectopslag (ADR-0030): de sleutel beheer voor de migratie en vernietig.sh, de sleutel register voor herstel.sh (alleen
# het vernietigingsregister lezen; ADR-0041), en per gemeente app_<gemeente> en inkomen_<gemeente> (ADR-0050).
secret objectopslag-beheer --from-literal=OBJECTOPSLAG_BEHEER_PASSWORD="$(geheim)"
secret objectopslag-register --from-literal=OBJECTOPSLAG_REGISTER_PASSWORD="$(geheim)"
objectopslag_geheimen=()
for gemeente in "${GEMEENTEN[@]}"; do
  objectopslag_geheimen+=("--from-literal=OBJECTOPSLAG_APP_$(hoofdletters "$gemeente")_PASSWORD=$(geheim)")
  objectopslag_geheimen+=("--from-literal=OBJECTOPSLAG_INKOMEN_$(hoofdletters "$gemeente")_PASSWORD=$(geheim)")
done
secret objectopslag-gemeenten "${objectopslag_geheimen[@]}"
keycloak_beheerder=beheer
keycloak_wachtwoord=$(geheim)
secret keycloak-beheer --from-literal=KEYCLOAK_ADMIN_USER="$keycloak_beheerder" \
  --from-literal=KEYCLOAK_ADMIN_PASSWORD="$keycloak_wachtwoord"
for naam in werkplek portaal keycloak postgres objectopslag mailpit; do
  k -n "$NS" create secret tls "$naam-tls" --cert="$STAAT/tls/$naam.crt" --key="$STAAT/tls/$naam.key" >/dev/null
done
k -n "$NS" create configmap platform-ca --from-file=ca.crt="$STAAT/tls/ca.crt" >/dev/null

stap "Flux installeren"
flux --context "$CONTEXT" install --components=source-controller,kustomize-controller >/dev/null 2>&1 ||
  fout "flux install"
flux --context "$CONTEXT" check >/dev/null 2>&1 || fout "flux check"
echo "ok: source-controller en kustomize-controller"

stap "Manifests als OCI-artefact naar de registry"
revisie="$(git rev-parse --abbrev-ref HEAD)@sha1:$(git rev-parse HEAD)"
[ -z "$(git status --porcelain -- infra)" ] || revisie="$revisie-gewijzigd"
flux push artifact "oci://$REGISTRY/uitvoeringsplatform/manifests:$tag" --path=infra \
  --source="$(git config --get remote.origin.url || echo lokaal)" --revision="$revisie" \
  --ignore-paths='**/.DS_Store' >/dev/null 2>&1 || fout "artefact pushen"
echo "ok: $REGISTRY/uitvoeringsplatform/manifests:$tag ($revisie)"

image_uit() { grep -m1 -E '^[[:space:]]*image:' "$1" | awk '{print $2}'; }
# De handtekening van SeaweedFS (publieke Sigstore) controleert de workflow images-van-anderen, op de
# pull request die het image wijzigt. Hier geldt de digest uit het manifest (ADR-0023, aanvulling
# 2026-11-13). Wie het toch wil: CONTROLEER_SEAWEEDFS=ja (een verbinding naar buiten).
if [ "${CONTROLEER_SEAWEEDFS:-}" = ja ]; then
  stap "Handtekening van de objectopslag: de release-workflow van SeaweedFS (publieke Sigstore, ADR-0030)"
  bash scripts/ci/images-van-anderen-handtekening.sh || fout "handtekening van de objectopslag niet bevestigd; geen uitrol"
fi

stap "Flux rolt de policy-controller uit, zijn regels en het fundament (ADR-0023)"
# Images van anderen: de digest uit de manifests, als patroon voor de controller (zonder tag, Docker
# Hub voluit).
patroon() { # image uit een manifest
  local naam="${1%%@*}" digest="${1#*@}"
  [[ "${naam##*/}" == *:* ]] && naam="${naam%:*}"
  case "${naam%%/*}" in
    *.* | *:* | localhost) ;;
    *) [[ "$naam" == */* ]] && naam="index.docker.io/$naam" || naam="index.docker.io/library/$naam" ;;
  esac
  echo "$naam@$digest"
}
kind_netwerk=$(docker network inspect kind -f '{{range .IPAM.Config}}{{.Subnet}} {{end}}' | tr ' ' '\n' | grep -m1 '\.')
[ -n "$kind_netwerk" ] || fout "geen IPv4-subnet van het Docker-netwerk kind"
basis64() { base64 <"$1" | tr -d '\n'; }
k -n flux-system create configmap beleid-waarden \
  --from-literal=KIND_NETWERK="$kind_netwerk" \
  --from-literal=FULCIO_KETEN="$(basis64 "$SIGSTORE/fulcio-ca.crt")" \
  --from-literal=TSA_KETEN="$(basis64 "$SIGSTORE/tsa-keten.pem")" \
  --from-literal=KEYCLOAK_IMAGE="$(patroon "$(image_uit infra/k8s/base/basis/keycloak.yaml)")" \
  --from-literal=POSTGRES_IMAGE="$(patroon "$(image_uit infra/k8s/base/basis/postgres.yaml)")" \
  --from-literal=OBJECTOPSLAG_IMAGE="$(patroon "$(image_uit infra/k8s/base/basis/objectopslag.yaml)")" \
  --from-literal=MAILPIT_IMAGE="$(patroon "$(image_uit infra/k8s/base/basis/mailpit.yaml)")" >/dev/null
MANIFESTS_TAG="$tag" flux envsubst --strict <infra/flux/lokaal-basis.yaml | k apply -f - >/dev/null
k -n flux-system wait ocirepository/uitvoeringsplatform --for=condition=Ready --timeout=120s >/dev/null
for deel in beleid beleid-regels; do
  k -n flux-system wait "kustomization/$deel" --for=condition=Ready --timeout=300s >/dev/null ||
    { k -n flux-system get kustomization; fout "Flux meldt $deel niet gezond"; }
done
echo "ok: policy-controller met regels voor de namespace $NS"

wacht_op_deployment() { # naam
  local i
  for i in $(seq 1 60); do
    k -n "$NS" get deployment "$1" >/dev/null 2>&1 && break
    sleep 2
  done
  k -n "$NS" rollout status deployment "$1" --timeout=300s >/dev/null || fout "$1 komt niet op"
}
wacht_op_deployment keycloak
# Gezond in Kubernetes is nog niet bereikbaar via de NodePort: het endpoint komt iets later in de
# regels van kube-proxy. Wachten tot Keycloak van buiten antwoordt.
# Elke poging hoogstens 10 seconden: zonder grens blijft een poging minuten hangen.
curl -sSf -o /dev/null --cacert "$STAAT/tls/ca.crt" --connect-timeout 5 --max-time 10 \
  --retry 30 --retry-all-errors --retry-delay 2 \
  "$KEYCLOAK/realms/master/.well-known/openid-configuration" || fout "Keycloak niet bereikbaar op $KEYCLOAK"
echo "ok: keycloak op $KEYCLOAK"

stap "Wachten op images bouwen, SBOM en scan (op de achtergrond sinds het begin)"
bouwen_afwachten

stap "Images pushen"
# Per app de digest in digest_<app> (bash 3.2 op macOS kent geen associatieve arrays).
for app in api bff werkplek portaal; do
  image="$REGISTRY/uitvoeringsplatform/$app"
  docker push --quiet "$image:$tag" >/dev/null
  d=$(docker buildx imagetools inspect "$image:$tag" --format '{{json .Manifest}}' | jq -r .digest)
  [[ "$d" == sha256:* ]] || fout "geen digest voor $image:$tag"
  printf -v "digest_$app" '%s' "$d"
  echo "ok: $image@$d"
done

stap "Keycloak: secrets van de clients werkplek en portaal en wachtwoorden van de testgebruikers"
beheertoken=$(keycloak_beheertoken "$keycloak_beheerder" "$keycloak_wachtwoord")
for app in werkplek portaal; do
  client_secrets=()
  for gemeente in "${GEMEENTEN[@]}"; do
    client=$(kc "$KEYCLOAK/admin/realms/$gemeente/clients?clientId=$app" | jq -r '.[0].id // empty')
    [ -n "$client" ] || fout "client $app ontbreekt in realm $gemeente"
    client_secret=$(kc -X POST "$KEYCLOAK/admin/realms/$gemeente/clients/$client/client-secret" | jq -r '.value // empty')
    [ -n "$client_secret" ] || fout "secret van de client $app in $gemeente"
    client_secrets+=("--from-literal=$(hoofdletters "$app")_CLIENT_SECRET_$(hoofdletters "$gemeente")=$client_secret")
  done
  secret "$app-client" "${client_secrets[@]}"
done
nieuwe_wachtwoorden

stap "Keycloak: de bouwidentiteit (realm bouw, client sigstore met service-account)"
# Een eigen realm, los van de gemeenten: API en BFF accepteren alleen tokens uit de realms in
# GEMEENTEN. Het token moet audience sigstore en een geverifieerd e-mailadres hebben (Fulcio).
kc -X POST "$KEYCLOAK/admin/realms" -d '{"realm":"bouw","enabled":true,"registrationAllowed":false}' ||
  fout "realm bouw aanmaken"
kc -X POST "$KEYCLOAK/admin/realms/bouw/clients" -d '{
  "clientId":"sigstore","enabled":true,"publicClient":false,"serviceAccountsEnabled":true,
  "standardFlowEnabled":false,"directAccessGrantsEnabled":false,"implicitFlowEnabled":false,
  "protocolMappers":[{"name":"audience sigstore","protocol":"openid-connect","protocolMapper":"oidc-audience-mapper",
    "config":{"included.client.audience":"sigstore","access.token.claim":"true","id.token.claim":"false"}}]}' ||
  fout "client sigstore aanmaken"
bouw_client=$(kc "$KEYCLOAK/admin/realms/bouw/clients?clientId=sigstore" | jq -r '.[0].id // empty')
[ -n "$bouw_client" ] || fout "client sigstore ontbreekt"
kc -X POST "$KEYCLOAK/admin/realms/bouw/clients/$bouw_client/client-secret" | jq -r '.value // empty' >"$SIGSTORE/bouw.secret"
[ -s "$SIGSTORE/bouw.secret" ] || fout "secret van de client sigstore"
bouw_account=$(kc "$KEYCLOAK/admin/realms/bouw/clients/$bouw_client/service-account-user" | jq -r '.id // empty')
kc -X PUT "$KEYCLOAK/admin/realms/bouw/users/$bouw_account" \
  -d "{\"email\":\"$BOUW_IDENTITEIT\",\"emailVerified\":true}" || fout "e-mailadres van de bouwidentiteit"
echo "ok: $BOUW_IDENTITEIT in $BOUW_UITGEVER"

stap "Eigen Sigstore starten: Fulcio en TSA op 127.0.0.1 (ADR-0023)"
sigstore_compose up -d --quiet-pull >/dev/null 2>&1 || fout "Fulcio en TSA starten"
curl -sSf -o /dev/null --connect-timeout 2 --max-time 5 --retry 30 --retry-all-errors --retry-delay 1 \
  http://127.0.0.1:5555/healthz || fout "Fulcio niet bereikbaar op 127.0.0.1:5555"
curl -sSf -o /dev/null --connect-timeout 2 --max-time 5 --retry 30 --retry-all-errors --retry-delay 1 \
  http://127.0.0.1:3004/ping || fout "TSA niet bereikbaar op 127.0.0.1:3004"
echo "ok: Fulcio en TSA"

stap "Images keyless ondertekenen en controleren (bouwidentiteit, ADR-0023)"
for app in api bff werkplek portaal; do
  digest="digest_$app"
  ref="$REGISTRY/uitvoeringsplatform/$app@${!digest}"
  # Gezond is Fulcio nog niet klaar: in CI weigerde hij het eerste token direct na de start
  # ("error processing the identity token", 2026-10-23 en 2026-10-24) [A: keycloak-door luisterde
  # nog niet]. Daarom hoogstens vijf pogingen, elk met een vers token (LES-0005).
  poging=1
  until token=$(bouwtoken) && cosign_lokaal sign --yes --identity-token "$token" \
    --signing-config "$SIGSTORE/signing-config.json" --trusted-root "$SIGSTORE/trusted_root.json" \
    "$ref" >/dev/null 2>&1; do
    [ "$poging" -lt 5 ] || fout "ondertekenen van $ref"
    echo "ondertekenen van $app: poging $poging mislukt, over 3 seconden opnieuw"
    poging=$((poging + 1))
    sleep 3
  done
  # De SBOM als attestatie naast het image; die controleert straks ook het cluster.
  cosign_lokaal attest --yes --identity-token "$token" --signing-config "$SIGSTORE/signing-config.json" \
    --trusted-root "$SIGSTORE/trusted_root.json" --type cyclonedx --predicate "$STAAT/sbom/$app.cdx.json" \
    "$ref" >/dev/null 2>&1 || fout "SBOM-attestatie bij $ref"
  cosign_controleer verify "$ref" >/dev/null 2>&1 || fout "handtekening van $ref klopt niet; geen uitrol"
  cosign_controleer verify-attestation "$ref" "$BOUW_IDENTITEIT" --type cyclonedx >/dev/null 2>&1 ||
    fout "SBOM-attestatie van $ref klopt niet; geen uitrol"
  echo "ok: $app ondertekend door $BOUW_IDENTITEIT en gecontroleerd"
done

stap "Flux rolt de apps uit: migratie, API, BFF's, werkplek, portaal, kennisgever, ketenverzender en betaalproces"
DIGEST_API="$digest_api" DIGEST_BFF="$digest_bff" DIGEST_WERKPLEK="$digest_werkplek" DIGEST_PORTAAL="$digest_portaal" \
  flux envsubst --strict <infra/flux/lokaal-platform.yaml | k apply -f - >/dev/null

stap "Wachten tot Flux alles gezond meldt"
for deel in beleid beleid-regels basis uitvoeringsplatform; do
  k -n flux-system wait "kustomization/$deel" --for=condition=Ready --timeout=600s >/dev/null ||
    { k -n flux-system get kustomization; fout "Flux meldt $deel niet gezond"; }
done
k -n "$NS" wait job/migratie --for=condition=Complete --timeout=300s >/dev/null || fout "migratie mislukt"
k -n "$NS" get pods

stap "Rooktest: werkplek als fatima en portaal als kees (vlietdorp), via Keycloak, BFF en API, en de kennisgeving"
[ -n "${rook_wachtwoord:-}" ] || fout "testgebruiker fatima ontbreekt in vlietdorp"
[ -n "${rook_wachtwoord_inwoner:-}" ] || fout "testinwoner kees ontbreekt in vlietdorp"
# Per app een eigen cookiepot: ook bij Keycloak een eigen sessie, zoals twee browsers.
rook() { curl -sSf --cacert "$STAAT/tls/ca.crt" --connect-timeout 5 --max-time 30 -b "$pot" -c "$pot" "$@"; }
rook_inloggen() { # naam, URL van de app, gebruiker, wachtwoord
  pot="$STAAT/rooktest-$1.cookies"
  local headers naar_keycloak formulier terug
  headers=$(rook --retry 15 --retry-all-errors --retry-delay 2 -D - -o /dev/null "$2/") ||
    fout "$1 niet bereikbaar op $2"
  grep -qi "^content-security-policy: default-src 'self'" <<<"$headers" || fout "$1 zonder CSP (M3)"
  naar_keycloak=$(rook -o /dev/null -w '%{redirect_url}' "$2/auth/inloggen/vlietdorp")
  [[ "$naar_keycloak" == "$KEYCLOAK/realms/vlietdorp/"* ]] || fout "$1: inloggen stuurt niet door naar Keycloak: $naar_keycloak"
  formulier=$(rook "$naar_keycloak" | grep -o 'id="kc-form-login"[^>]*action="[^"]*"' | sed 's/.*action="//; s/"$//; s/&amp;/\&/g')
  [ -n "$formulier" ] || fout "$1: geen inlogformulier van Keycloak"
  terug=$(rook -o /dev/null -w '%{redirect_url}' --data-urlencode "username=$3" \
    --data-urlencode "password=$4" "$formulier")
  [[ "$terug" == "$2/auth/terug?"* ]] || fout "Keycloak stuurt niet terug naar $1: ${terug%%\?*}"
  rook -o /dev/null "$terug" || fout "de BFF van $1 rondt het inloggen niet af"
  rook "$2/auth/ik" | jq -e '.gemeente == "vlietdorp"' >/dev/null || fout "$1: geen sessie na inloggen"
}
rook_inloggen werkplek "$WERKPLEK" fatima "$rook_wachtwoord"
rook "$WERKPLEK/api/werkvoorraad" | jq -e 'type == "array" or type == "object"' >/dev/null ||
  fout "werkvoorraad niet op te halen via BFF en API"
echo "ok: werkplek met CSP, inloggen via Keycloak, sessie in de BFF, werkvoorraad via de API"
rook_inloggen portaal "$PORTAAL" kees "$rook_wachtwoord_inwoner"
rook "$PORTAAL/api/portaal/meldingen" | jq -e 'type == "array"' >/dev/null ||
  fout "eigen meldingen niet op te halen via de BFF van het portaal en de API"
echo "ok: portaal met CSP, inloggen als inwoner via de client portaal, eigen meldingen via de API"

# De kennisgeving (ADR-0031): als kees een eigen adres opgeven (LES-0011) en melden met instemming; dan staat
# de mail binnen twee minuten in Mailpit. Zo is ook de weg kennisgever -> postgres en -> Mailpit (TLS) getoetst.
# Eerst een melding zonder instemming: in een vers cluster is kees nog geen persoon in de gemeente, en zonder
# persoon geen voorkeur (404). Zonder instemming ontstaat geen bericht, dus de kennisgever kan niet vóór de
# voorkeur een bericht afhandelen.
rook_adres="rooktest.$(date +%s)@example.org"
rook -o /dev/null -X POST -H 'X-Werkplek: 1' -H 'Content-Type: application/json' \
  -d '{"hulpvraag":"Rooktest, synthetisch","melding":{"voor":"zichzelf"}}' \
  "$PORTAAL/api/portaal/meldingen" || fout "melden via het portaal"
rook -o /dev/null -X PUT -H 'X-Werkplek: 1' -H 'Content-Type: application/json' \
  -d "{\"adres\":\"$rook_adres\",\"wilKennisgeving\":true}" "$PORTAAL/api/portaal/kennisgeving" ||
  fout "voorkeur voor de kennisgeving niet op te slaan via het portaal"
rook -o /dev/null -X POST -H 'X-Werkplek: 1' -H 'Content-Type: application/json' \
  -d '{"hulpvraag":"Rooktest, synthetisch","melding":{"voor":"zichzelf"},"instemmingPortaal":true}' \
  "$PORTAAL/api/portaal/meldingen" || fout "melden via het portaal"
mailpit_poort=$(node -e "const s=require('net').createServer().listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close()})")
k -n "$NS" port-forward deploy/mailpit "$mailpit_poort:8025" >/dev/null 2>&1 &
mailpit_pid=$!
aantal=0
for _ in $(seq 1 60); do
  aantal=$(curl -s --connect-timeout 2 --max-time 5 --get --data-urlencode "query=to:\"$rook_adres\"" \
    "http://127.0.0.1:$mailpit_poort/api/v1/search" | jq -r '.messages_count // 0' 2>/dev/null || echo 0)
  [ "$aantal" -ge 1 ] 2>/dev/null && break
  sleep 2
done
kill "$mailpit_pid" >/dev/null 2>&1 || true
[ "$aantal" -ge 1 ] 2>/dev/null || fout "geen mail van de kennisgever in Mailpit binnen twee minuten"
echo "ok: kennisgeving in Mailpit, via de kennisgever (eigen rol, TLS naar postgres en Mailpit)"

# De ketenverzender (ADR-0038): uitgerold, de probe ziet een verse hartslag, en de laatste rondes slaagden. Een ronde
# leest per gemeente de wachtrij als de eigen rol, met TLS: zo is de weg ketenverzender -> postgres getoetst. De hele
# weg van besluit tot retourbericht toetsen de specificaties (pnpm cluster:specificaties).
# De verzender start tegelijk met de migratie: een ronde van vóór migratie 0032 mislukt en de volgende probeert het
# opnieuw, dat is geen fout. De toets kijkt daarom naar de laatste twaalf seconden (minstens twee rondes per gemeente,
# een ronde per vijf seconden in deze overlay) en wacht hoogstens een minuut tot daar geen mislukte ronde meer in staat.
proces_controleren() { # naam van het proces: uitgerold, de probe ziet een verse hartslag, en de laatste rondes slaagden
  local proces=$1 levend=nee rondes=nee recent
  k -n "$NS" rollout status "deploy/$proces" --timeout=120s >/dev/null || fout "$proces komt niet op"
  for _ in $(seq 1 30); do
    if k -n "$NS" exec "deploy/$proces" -c "$proces" -- /nodejs/bin/node "/app/dist/$proces/probe.js" >/dev/null 2>&1; then
      levend=ja
      break
    fi
    sleep 2
  done
  [ "$levend" = ja ] || fout "$proces heeft binnen een minuut geen hartslag"
  for _ in $(seq 1 12); do
    if recent=$(k -n "$NS" logs "deploy/$proces" -c "$proces" --since=12s 2>/dev/null) &&
      ! grep -Eq 'ronde mislukt|verwerken mislukt' <<<"$recent"; then
      rondes=ja
      break
    fi
    sleep 5
  done
  if [ "$rondes" != ja ]; then
    # De log noemt alleen gemeenten, aantallen, kenmerken en de soort fout (KB-I3; R-072 van inkomen).
    k -n "$NS" logs "deploy/$proces" -c "$proces" --tail=20 >&2 || true
    fout "de rondes van $proces blijven mislukken (zie kubectl logs deploy/$proces)"
  fi
}
proces_controleren ketenverzender
echo "ok: ketenverzender uitgerold, hartslag vers, de laatste rondes geslaagd (eigen rol, TLS naar postgres)"
# Het betaalproces en het nagebootste financiële systeem (ADR-0049), op dezelfde manier. Er is nog geen betaalopdracht; de weg van het proces naar het
# systeem toetst controleer-afscherming.sh.
k -n "$NS" wait job/financieel-inrichten --for=condition=Complete --timeout=120s >/dev/null || fout "de database van het nagebootste financiële systeem is niet gemaakt"
k -n "$NS" rollout status deploy/financieel-nagebootst --timeout=120s >/dev/null || fout "het nagebootste financiële systeem komt niet op"
proces_controleren betaler
echo "ok: betaalproces en nagebootst financieel systeem uitgerold, hartslag vers, de laatste rondes geslaagd (eigen rol, TLS naar postgres)"

duur=$(($(date +%s) - begin))
if [ "$duur" -le "$DOELTIJD" ]; then oordeel="binnen de doeltijd van $((DOELTIJD / 60)) minuten"; else oordeel="BOVEN de doeltijd van $((DOELTIJD / 60)) minuten"; fi
if node -e "require('dns').lookup('keycloak.localhost',e=>process.exit(e?1:0))" 2>/dev/null; then
  hosts=""
else
  hosts="
Let op: keycloak.localhost wijst op deze machine niet naar 127.0.0.1 voor andere programma's dan de
browser en curl. Nodig voor pnpm cluster:specificaties; zie infra/k8s/README.md.
"
fi

cat <<EOT

Klaar in $((duur / 60))m$((duur % 60))s, $oordeel.

Werkplek: $WERKPLEK  Portaal: $PORTAAL  (Keycloak: $KEYCLOAK)
De certificaten zijn van een eigen CA; je browser waarschuwt daarom. Vertrouwen kan met:
  $STAAT/tls/ca.crt

Testgebruikers (wachtwoorden gelden voor dit cluster):
$aanmeldgegevens$hosts
De mail van de kennisgever (Mailpit): kubectl --context $CONTEXT -n $NS port-forward deploy/mailpit 8025
en dan http://127.0.0.1:8025
Weggooien: pnpm cluster:af
EOT
