#!/bin/bash
# Bouwt het lokale cluster van niets tot een werkend platform (ADR-0021, ADR-0022):
#   kind-cluster met een lokale registry, images bouwen, SBOM, scannen en ondertekenen,
#   wegwerpsecrets en certificaten, Flux vanaf een OCI-artefact van infra/, en een rooktest
#   die via de werkplek inlogt en de werkvoorraad ophaalt.
# Alleen het lokale kind-cluster: elke kubectl en flux krijgt de context kind-uitvoeringsplatform
# mee, en die moet naar 127.0.0.1 wijzen (CLAUDE.md).
#
# Geheimen, sleutels en certificaten staan alleen in $STAAT (standaard een tijdelijke map) en
# in het cluster, nooit in de repository. Wachtwoorden van de testgebruikers komen alleen op het
# scherm. Weggooien: pnpm cluster:af.
#
# Vereist Docker, kind v0.33.0, flux v2.9.6, cosign v3.1.3, kubectl, jq, openssl, curl en git,
# en de poorten 5001, 5173 en 8443 vrij.
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/cluster/gedeeld.sh

begin=$(date +%s)
REGISTRY=localhost:5001
GEMEENTEN=(vlietdorp heuvelstad)
WERKPLEK=https://localhost:5173
KEYCLOAK=https://keycloak.localhost:8443
DOELTIJD=900

stap() { echo; echo "== $1 ($(($(date +%s) - begin))s)"; }
hoofdletters() { echo "$1" | tr '[:lower:]' '[:upper:]'; }
geheim() { openssl rand -hex 24; }
# cosign mag niet naar buiten (geen Rekor, geen TUF): elke verbinding buiten localhost loopt
# vast op een proxy die niet bestaat (ADR-0022).
cosign_lokaal() {
  HTTPS_PROXY=http://127.0.0.1:9 HTTP_PROXY=http://127.0.0.1:9 NO_PROXY=localhost,127.0.0.1 \
    COSIGN_PASSWORD="" cosign "$@"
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
for poort in 5001 5173 8443; do
  if curl -s -o /dev/null --connect-timeout 1 "http://127.0.0.1:$poort/"; then
    fout "poort $poort is bezet (draait er nog een registry, devserver of Keycloak?)"
  fi
done
rm -rf "$STAAT"
mkdir -p "$STAAT/tls" "$STAAT/sbom"
chmod 700 "$STAAT"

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
certificaat keycloak "DNS:keycloak.localhost"
certificaat postgres "DNS:postgres,DNS:postgres.$NS.svc,DNS:postgres.$NS.svc.cluster.local"

stap "Images bouwen, SBOM en scan (ADR-0022)"
tag="lokaal-$(git rev-parse --short HEAD)-$(date +%Y%m%d%H%M%S)"
IMAGE_PREFIX="$REGISTRY/uitvoeringsplatform" IMAGE_TAG="$tag" SBOM_MAP="$STAAT/sbom" \
  bash scripts/ci/images.sh

stap "Images pushen, ondertekenen en controleren (cosign, sleutel per cluster)"
(cd "$STAAT" && COSIGN_PASSWORD="" cosign generate-key-pair >/dev/null 2>&1)
# Per app de digest in digest_<app> (bash 3.2 op macOS kent geen associatieve arrays).
for app in api bff werkplek; do
  image="$REGISTRY/uitvoeringsplatform/$app"
  docker push --quiet "$image:$tag" >/dev/null
  d=$(docker buildx imagetools inspect "$image:$tag" --format '{{json .Manifest}}' | jq -r .digest)
  [[ "$d" == sha256:* ]] || fout "geen digest voor $image:$tag"
  printf -v "digest_$app" '%s' "$d"
  ref="$image@$d"
  cosign_lokaal sign --yes --key "$STAAT/cosign.key" --signing-config infra/kind/cosign-signing-config.json \
    "$ref" >/dev/null 2>&1 || fout "ondertekenen van $ref"
  # De SBOM als attestatie naast het image in de registry.
  cosign_lokaal attest --yes --key "$STAAT/cosign.key" --signing-config infra/kind/cosign-signing-config.json \
    --type cyclonedx --predicate "$STAAT/sbom/$app.cdx.json" "$ref" >/dev/null 2>&1 ||
    fout "SBOM-attestatie bij $ref"
  cosign_lokaal verify --key "$STAAT/cosign.pub" --insecure-ignore-tlog=true "$ref" >/dev/null 2>&1 ||
    fout "handtekening van $ref klopt niet; geen uitrol"
  echo "ok: $app ondertekend en gecontroleerd ($d)"
done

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
gemeente_wachtwoorden=()
for gemeente in "${GEMEENTEN[@]}"; do
  gemeente_wachtwoorden+=("--from-literal=APP_$(hoofdletters "$gemeente")_PASSWORD=$(geheim)")
done
secret database-gemeenten "${gemeente_wachtwoorden[@]}"
keycloak_beheerder=beheer
keycloak_wachtwoord=$(geheim)
secret keycloak-beheer --from-literal=KEYCLOAK_ADMIN_USER="$keycloak_beheerder" \
  --from-literal=KEYCLOAK_ADMIN_PASSWORD="$keycloak_wachtwoord"
for naam in werkplek keycloak postgres; do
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

stap "Flux synchroniseert vanaf het artefact"
MANIFESTS_TAG="$tag" DIGEST_API="$digest_api" DIGEST_BFF="$digest_bff" DIGEST_WERKPLEK="$digest_werkplek" \
  flux envsubst --strict <infra/flux/lokaal.yaml | k apply -f - >/dev/null
k -n flux-system wait ocirepository/uitvoeringsplatform --for=condition=Ready --timeout=120s >/dev/null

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

stap "Keycloak: secret van de client werkplek en wachtwoorden van de testgebruikers"
kc_curl() { curl -sSf --cacert "$STAAT/tls/ca.crt" --connect-timeout 5 --max-time 30 "$@"; }
beheertoken=$(kc_curl -X POST "$KEYCLOAK/realms/master/protocol/openid-connect/token" \
  -d grant_type=password -d client_id=admin-cli \
  --data-urlencode "username=$keycloak_beheerder" --data-urlencode "password=$keycloak_wachtwoord" |
  jq -r '.access_token // empty') || fout "aanmelden als Keycloak-beheerder"
[ -n "$beheertoken" ] || fout "aanmelden als Keycloak-beheerder: geen token"
kc() { kc_curl -H "Authorization: Bearer $beheertoken" -H 'Content-Type: application/json' "$@"; }
client_secrets=()
aanmeldgegevens=""
for gemeente in "${GEMEENTEN[@]}"; do
  client=$(kc "$KEYCLOAK/admin/realms/$gemeente/clients?clientId=werkplek" | jq -r '.[0].id // empty')
  [ -n "$client" ] || fout "client werkplek ontbreekt in realm $gemeente"
  client_secret=$(kc -X POST "$KEYCLOAK/admin/realms/$gemeente/clients/$client/client-secret" | jq -r '.value // empty')
  [ -n "$client_secret" ] || fout "secret van de client werkplek in $gemeente"
  client_secrets+=("--from-literal=WERKPLEK_CLIENT_SECRET_$(hoofdletters "$gemeente")=$client_secret")

  gebruikers=$(kc "$KEYCLOAK/admin/realms/$gemeente/users?briefRepresentation=true" |
    jq -r '.[] | select(.username | startswith("service-account-") | not) | "\(.username) \(.id)"')
  while read -r gebruiker id; do
    [[ "$gebruiker" =~ ^[a-z]+$ && "$id" =~ ^[0-9a-f-]{36}$ ]] || fout "onverwachte gebruiker in $gemeente: $gebruiker $id"
    wachtwoord=$(openssl rand -base64 12 | tr -d '/+=')
    kc -X PUT "$KEYCLOAK/admin/realms/$gemeente/users/$id/reset-password" \
      -d "{\"type\":\"password\",\"value\":\"$wachtwoord\",\"temporary\":false}" >/dev/null ||
      fout "wachtwoord zetten voor $gebruiker in $gemeente"
    aanmeldgegevens="$aanmeldgegevens$(printf '  %-12s %-10s %s' "$gemeente" "$gebruiker" "$wachtwoord")"$'\n'
    if [ "$gemeente/$gebruiker" = vlietdorp/fatima ]; then rook_wachtwoord=$wachtwoord; fi
  done <<<"$gebruikers"
done
# De BFF wacht hierop (CreateContainerConfigError) en start daarna vanzelf.
secret werkplek-client "${client_secrets[@]}"

stap "Wachten tot Flux alles gezond meldt"
k -n flux-system wait kustomization/uitvoeringsplatform --for=condition=Ready --timeout=600s >/dev/null ||
  { k -n flux-system get kustomization uitvoeringsplatform; fout "Flux meldt het platform niet gezond"; }
k -n "$NS" wait job/migratie --for=condition=Complete --timeout=300s >/dev/null || fout "migratie mislukt"
k -n "$NS" get pods

stap "Rooktest: via de werkplek inloggen als fatima (vlietdorp) en de werkvoorraad ophalen"
[ -n "${rook_wachtwoord:-}" ] || fout "testgebruiker fatima ontbreekt in vlietdorp"
pot="$STAAT/rooktest.cookies"
rook() { curl -sSf --cacert "$STAAT/tls/ca.crt" --connect-timeout 5 --max-time 30 -b "$pot" -c "$pot" "$@"; }
headers=$(rook --retry 15 --retry-all-errors --retry-delay 2 -D - -o /dev/null "$WERKPLEK/") ||
  fout "werkplek niet bereikbaar op $WERKPLEK"
grep -qi "^content-security-policy: default-src 'self'" <<<"$headers" || fout "werkplek zonder CSP (M3)"
naar_keycloak=$(rook -o /dev/null -w '%{redirect_url}' "$WERKPLEK/auth/inloggen/vlietdorp")
[[ "$naar_keycloak" == "$KEYCLOAK/realms/vlietdorp/"* ]] || fout "inloggen stuurt niet door naar Keycloak: $naar_keycloak"
formulier=$(rook "$naar_keycloak" | grep -o 'id="kc-form-login"[^>]*action="[^"]*"' | sed 's/.*action="//; s/"$//; s/&amp;/\&/g')
[ -n "$formulier" ] || fout "geen inlogformulier van Keycloak"
terug=$(rook -o /dev/null -w '%{redirect_url}' --data-urlencode username=fatima \
  --data-urlencode "password=$rook_wachtwoord" "$formulier")
[[ "$terug" == "$WERKPLEK/auth/terug?"* ]] || fout "Keycloak stuurt niet terug naar de werkplek: ${terug%%\?*}"
rook -o /dev/null "$terug" || fout "de BFF rondt het inloggen niet af"
rook "$WERKPLEK/auth/ik" | jq -e '.gemeente == "vlietdorp"' >/dev/null || fout "geen sessie na inloggen"
rook "$WERKPLEK/api/werkvoorraad" | jq -e 'type == "array" or type == "object"' >/dev/null ||
  fout "werkvoorraad niet op te halen via BFF en API"
echo "ok: werkplek met CSP, inloggen via Keycloak, sessie in de BFF, werkvoorraad via de API"

duur=$(($(date +%s) - begin))
# Niet in de log van CI (GitHub zet CI): ook wegwerpwachtwoorden horen daar niet.
if [ -n "${CI:-}" ]; then aanmeldgegevens="  (niet getoond in CI)"$'\n'; fi
if [ "$duur" -le "$DOELTIJD" ]; then oordeel="binnen de doeltijd van $((DOELTIJD / 60)) minuten"; else oordeel="BOVEN de doeltijd van $((DOELTIJD / 60)) minuten"; fi
if node -e "require('dns').lookup('keycloak.localhost',e=>process.exit(e?1:0))" 2>/dev/null; then
  hosts=""
else
  hosts="
Let op: keycloak.localhost wijst op deze machine niet naar 127.0.0.1 voor andere programma's dan de
browser en curl. Nodig voor tests met Node tegen het cluster; zie infra/k8s/README.md.
"
fi

cat <<EOT

Klaar in $((duur / 60))m$((duur % 60))s, $oordeel.

Werkplek: $WERKPLEK  (Keycloak: $KEYCLOAK)
De certificaten zijn van een eigen CA; je browser waarschuwt daarom. Vertrouwen kan met:
  $STAAT/tls/ca.crt

Testgebruikers (wachtwoorden gelden voor dit cluster):
$aanmeldgegevens$hosts
Weggooien: pnpm cluster:af
EOT
