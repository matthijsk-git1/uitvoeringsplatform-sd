# Gedeeld door de scripts in scripts/cluster (ADR-0021). Alleen het lokale kind-cluster: elke
# kubectl gaat via k() met de context kind-uitvoeringsplatform, en die moet naar 127.0.0.1 wijzen.
# shellcheck shell=bash

NAAM=uitvoeringsplatform
CONTEXT="kind-$NAAM"
NS=uitvoeringsplatform
tmp="${TMPDIR:-/tmp}"
STAAT="${STAAT:-${tmp%/}/uitvoeringsplatform-cluster}"

GEMEENTEN=(vlietdorp heuvelstad)
WERKPLEK=https://localhost:5173
PORTAAL=https://localhost:5174
KEYCLOAK=https://keycloak.localhost:8443

fout() { echo "FOUT: $1" >&2; exit 1; }

# Maakt $STAAT leeg voor af.sh en op.sh: sleutels, certificaten, geheimen en SBOM's weg. Een back-up wist hij nooit (AUD-008):
# die staat standaard in $STAAT/back-ups, en met het cluster weg is hij het enige wat er van de gegevens over is.
# rmdir haalt alleen een lege map weg; blijft er iets staan, ook een symlink, dan blijft het staan. Getest in
# scripts/ci/test-cluster-af.sh.
wis_staat() {
  rmdir "$STAAT/back-ups" 2>/dev/null || true
  if [ -e "$STAAT/back-ups" ]; then
    find "$STAAT/" -mindepth 1 -maxdepth 1 ! -name back-ups -exec rm -rf {} +
    echo "LET OP: de back-ups in $STAAT/back-ups blijven staan. Ze bevatten alle gegevens van een gemeente en zijn niet"
    echo "        versleuteld. Niet meer nodig? Gooi ze zelf weg: rm -r '$STAAT/back-ups'"
  else
    rm -rf "$STAAT"
  fi
}
k() { kubectl --context "$CONTEXT" "$@"; }

# Keycloak-beheer via de Admin REST API, met de CA van het cluster. kc gebruikt $beheertoken.
kc_curl() { curl -sSf --cacert "$STAAT/tls/ca.crt" --connect-timeout 5 --max-time 30 "$@"; }
kc() { kc_curl -H "Authorization: Bearer $beheertoken" -H 'Content-Type: application/json' "$@"; }
keycloak_beheertoken() { # gebruiker, wachtwoord
  local token
  token=$(kc_curl -X POST "$KEYCLOAK/realms/master/protocol/openid-connect/token" \
    -d grant_type=password -d client_id=admin-cli \
    --data-urlencode "username=$1" --data-urlencode "password=$2" | jq -r '.access_token // empty') ||
    fout "aanmelden als Keycloak-beheerder"
  [ -n "$token" ] || fout "aanmelden als Keycloak-beheerder: geen token"
  echo "$token"
}

geheim_uit() { k -n "$NS" get secret "$1" -o jsonpath="{.data.$2}" | base64 -d; } # secret, sleutel
# Een vers wachtwoord voor een testgebruiker, voor een oefening. Vraagt elke keer een nieuw beheertoken: dat is een minuut
# geldig, en tussen twee wachtwoorden kan een script op de inloglimiet wachten.
vers_wachtwoord() { # gemeente, gebruiker
  local beheertoken id wachtwoord
  beheertoken=$(keycloak_beheertoken "$(geheim_uit keycloak-beheer KEYCLOAK_ADMIN_USER)" "$(geheim_uit keycloak-beheer KEYCLOAK_ADMIN_PASSWORD)")
  id=$(kc "$KEYCLOAK/admin/realms/$1/users?exact=true&username=$2" | jq -r '.[0].id // empty')
  [ -n "$id" ] || fout "testgebruiker $2 ontbreekt in $1"
  wachtwoord=$(openssl rand -base64 12 | tr -d '/+=')
  kc -X PUT "$KEYCLOAK/admin/realms/$1/users/$id/reset-password" \
    -d "{\"type\":\"password\",\"value\":\"$wachtwoord\",\"temporary\":false}" >/dev/null || fout "wachtwoord zetten voor $2"
  echo "$wachtwoord"
}

# Eigen Sigstore (ADR-0023): Fulcio en de TSA naast het cluster, op 127.0.0.1. Wie ondertekent,
# bewijst dat met een token van de realm bouw in Keycloak (client sigstore, service-account).
SIGSTORE="$STAAT/sigstore"
BOUW_UITGEVER="$KEYCLOAK/realms/bouw"
BOUW_IDENTITEIT=bouw@uitvoeringsplatform.test
# cosign mag niet naar buiten (geen Rekor, geen TUF): elke verbinding buiten localhost loopt
# vast op een proxy die niet bestaat (ADR-0022).
cosign_lokaal() {
  HTTPS_PROXY=http://127.0.0.1:9 HTTP_PROXY=http://127.0.0.1:9 NO_PROXY=localhost,127.0.0.1 \
    COSIGN_PASSWORD="" cosign "$@"
}
bouwtoken() { # een vers token van de bouwidentiteit (5 minuten geldig)
  local token
  token=$(kc_curl -d grant_type=client_credentials -d client_id=sigstore \
    --data-urlencode "client_secret=$(cat "$SIGSTORE/bouw.secret")" \
    "$BOUW_UITGEVER/protocol/openid-connect/token" | jq -r '.access_token // empty') || fout "token van de bouwidentiteit"
  [ -n "$token" ] || fout "token van de bouwidentiteit: leeg"
  echo "$token"
}
# Controleert handtekening of attestatie van een image op identiteit en uitgever, met de eigen
# trusted root: certificaat van onze Fulcio, tijdstempel van onze TSA, geen transparantielog.
cosign_controleer() { # verify | verify-attestation, image@digest, [identiteit], [extra opties...]
  local soort="$1" ref="$2" identiteit="${3:-$BOUW_IDENTITEIT}"
  shift 3 2>/dev/null || shift $#
  cosign_lokaal "$soort" --trusted-root "$SIGSTORE/trusted_root.json" --certificate-identity "$identiteit" \
    --certificate-oidc-issuer "$BOUW_UITGEVER" --use-signed-timestamps --insecure-ignore-sct \
    --insecure-ignore-tlog=true "$@" "$ref"
}

# Een vers wachtwoord voor elke testgebruiker in elke gemeente. Vult $aanmeldgegevens (een regel
# per gebruiker, voor op het scherm; niet in CI), $rook_wachtwoord (fatima in vlietdorp) en
# $rook_wachtwoord_inwoner (kees in vlietdorp, voor het portaal).
nieuwe_wachtwoorden() {
  local gemeente gebruikers gebruiker id wachtwoord
  aanmeldgegevens=""
  rook_wachtwoord=""
  rook_wachtwoord_inwoner=""
  for gemeente in "${GEMEENTEN[@]}"; do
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
      if [ "$gemeente/$gebruiker" = vlietdorp/kees ]; then rook_wachtwoord_inwoner=$wachtwoord; fi
    done <<<"$gebruikers"
  done
  # Niet in de log van CI (GitHub zet CI): ook wegwerpwachtwoorden horen daar niet.
  if [ -n "${CI:-}" ]; then aanmeldgegevens="  (niet getoond in CI)"$'\n'; fi
}

# Het cluster waar de context naar wijst (--minify), niet het cluster met dezelfde naam; precies
# https://127.0.0.1:<poort>, zonder pad of gebruikersnaam, en zonder proxy. Getest in
# scripts/ci/test-contextcontrole.sh.
controleer_context() {
  local server proxy
  server=$(kubectl --context "$CONTEXT" config view --minify -o jsonpath='{.clusters[0].cluster.server}' 2>/dev/null) || server=
  proxy=$(kubectl --context "$CONTEXT" config view --minify -o jsonpath='{.clusters[0].cluster.proxy-url}' 2>/dev/null) || proxy=
  [[ "$server" =~ ^https://127\.0\.0\.1:[0-9]+$ ]] || fout "context $CONTEXT wijst niet naar het lokale cluster: ${server:-onbekend}"
  [ -z "$proxy" ] || fout "context $CONTEXT gaat via een proxy: $proxy"
}

# Een commando in de postgres-pod, als beheerrol via de socket (ADR-0012). in_postgres_invoer
# geeft stdin door (pg_restore, psql met SQL).
in_postgres() { k -n "$NS" exec postgres-0 -c postgres -- "$@"; }
in_postgres_invoer() { k -n "$NS" exec -i postgres-0 -c postgres -- "$@"; }

# kubectl exec kan het einde van de uitvoer weglaten, met of zonder fout, als het commando in de pod klaar is terwijl er nog gegevens
# onderweg zijn (LES-0029). Daarom eindigt het commando hier pas als alles binnen is. Bij elke overdracht van gegevens hoort toch
# een controle, en een nieuwe poging: hoogstens zo vaak.
POGINGEN=3
stroom_uit_postgres() { # pad in de pod, grootte in bytes: naar stdout; de aanroeper controleert of het compleet is
  local map status=0
  map=$(mktemp -d "${TMPDIR:-/tmp}/stroom.XXXXXX") || return 1
  # De tweede cat in de pod wacht op het einde van stdin, en dat komt als head alle bytes heeft of als de verbinding wegvalt.
  while [ ! -e "$map/klaar" ]; do sleep 0.1; done |
    in_postgres_invoer sh -c 'cat "$1" && cat >/dev/null' _ "$1" |
    { head -c "$2"; touch "$map/klaar"; } || status=$?
  rm -rf "$map"
  return "$status"
}
sha_van_stdin() { openssl dgst -sha256 -r | cut -d' ' -f1; }
haal_uit_postgres() { # pad in de pod, bestand hier: met dezelfde SHA-256 als in de pod, anders faalt het en blijft er niets staan
  local poging sha grootte
  sha=$(in_postgres sh -c 'sha256sum <"$1"' _ "$1" | cut -d' ' -f1) || return 1
  [[ "$sha" =~ ^[0-9a-f]{64}$ ]] || { echo "LET OP: geen checksum uit de postgres-pod" >&2; return 1; }
  grootte=$(in_postgres sh -c 'wc -c <"$1"' _ "$1" | tr -d ' ') || return 1
  [[ "$grootte" =~ ^[0-9]+$ ]] || { echo "LET OP: geen grootte uit de postgres-pod" >&2; return 1; }
  for ((poging = 1; poging <= POGINGEN; poging++)); do
    stroom_uit_postgres "$1" "$grootte" >"$2" || true # de checksum beslist, niet de exitcode
    [ "$(sha_van_stdin <"$2")" != "$sha" ] || return 0
    echo "LET OP: poging $poging van $POGINGEN: niet compleet uit de postgres-pod ($(wc -c <"$2" | tr -d ' ') van $grootte bytes); opnieuw" >&2
  done
  rm -f "$2"
  return 1
}

controleer_gemeente() { # naam; na de regex veilig in SQL
  [[ "$1" =~ ^[a-z][a-z0-9_]*$ ]] || fout "ongeldige gemeente: $1"
  in_postgres sh -c "psql -U \"\$POSTGRES_USER\" -d beheer -tAc \"select 1 from pg_database where datname = 'gemeente_$1'\"" |
    grep -qx 1 || fout "geen database voor gemeente $1"
}

# Modus en eigenaar (uid) van een pad, zoals "drwx------ 501". Uit ls -ldn, niet uit stat: dat werkt
# met GNU (Linux) en BSD (macOS) op dezelfde manier. Een symlink geeft de link zelf.
rechten() { ls -ldn -- "$1" | awk '{ print $1, $3 }'; }

# De map voor een back-up (dreigingsmodel verslag, I7 en VS3): maakt hem met 700 en weigert een map die
# niet van de gebruiker is, of ruimer dan 700, of een symlink, of met een ACL (+ achter de modus). Een
# punt achter de modus (SELinux) mag. Getest in scripts/ci/test-back-upmap.sh.
# Een @ achter de modus (macOS: extended attributes, zoals com.apple.provenance, dat macOS zet op een map die een
# script maakt) mag ook: een extended attribute geeft niemand rechten. Maar macOS toont bij extended attributes én een ACL alleen de @,
# niet de + (man ls: "Otherwise, if the file or directory has extended security information"). Bij een @ leest
# ls -lde daarom de ACL apart: elke regel na de eerste is een ACL-regel, en dan weigeren. GNU ls toont nooit een @.
controleer_back_upmap() { # map
  local r modus eigenaar
  [ ! -L "$1" ] || fout "de map voor de back-up is een symlink: $1; kies een gewone map"
  mkdir -p -m 700 -- "$1" || fout "de map voor de back-up is niet te maken: $1"
  r=$(rechten "$1")
  modus=${r%% *}
  eigenaar=${r#* }
  [ "$eigenaar" = "$(id -u)" ] || fout "de map voor de back-up is niet van jou (uid $eigenaar): $1; kies een eigen map"
  [[ "$modus" =~ ^d...------[.@]?$ ]] || fout "de map voor de back-up is ruimer dan 700 ($modus): $1; eerst chmod 700 op die map"
  if [[ "$modus" == *@ ]]; then
    local regels
    regels=$(ls -lden -- "$1" | wc -l) || fout "de ACL van de map voor de back-up is niet te lezen: $1"
    [ "$regels" -eq 1 ] || fout "de map voor de back-up heeft een ACL: $1; eerst chmod -N op die map"
  fi
}

# De kortlevende herstelpod (ADR-0021, aanvulling 2026-11-14). Het image van deploy/api, op digest; de pod krijgt de
# secrets, de volumes en de securityContext van de Job migratie (beheerrol, ADR-0012), maar niet de sleutel beheer
# van de objectopslag: een herstel zet alleen de database terug (ADR-0030). Wel de sleutel die alleen het
# vernietigingsregister leest (ADR-0041, aanvulling 2026-12-24). Met enableServiceLinks: false (LES-0004) en het label
# app.kubernetes.io/name: herstel voor de NetworkPolicy: alleen naar postgres en de objectopslag.
api_image() { # het image van deploy/api, alleen op digest
  local image
  image=$(k -n "$NS" get deploy/api -o jsonpath='{.spec.template.spec.containers[?(@.name=="api")].image}') ||
    fout "geen deploy/api"
  [[ "$image" =~ @sha256:[0-9a-f]{64}$ ]] || fout "het image van deploy/api staat niet op digest: $image"
  echo "$image"
}
herstelpod_overrides() { # podnaam, image, argumenten als JSON-lijst; geeft de pod als JSON voor kubectl run --overrides
  k -n "$NS" get job migratie -o json | jq -c --arg naam "$1" --arg image "$2" --argjson args "$3" '
    .spec.template.spec as $s | ($s.containers[0]) as $c | {
      apiVersion: "v1", kind: "Pod",
      metadata: { labels: { "app.kubernetes.io/name": "herstel" } },
      spec: ($s | del(.containers) | .restartPolicy = "Never" | .enableServiceLinks = false
        | .automountServiceAccountToken = false
        | .containers = [ $c | .name = $naam | .image = $image | .args = $args
          | .envFrom = [ .envFrom[] | select(.secretRef.name != "objectopslag-beheer") ]
          | .env = [ { name: "OBJECTOPSLAG_REGISTER_PASSWORD",
              valueFrom: { secretKeyRef: { name: "objectopslag-register", key: "OBJECTOPSLAG_REGISTER_PASSWORD" } } } ]
          | .stdin = true | .stdinOnce = true | .tty = false ])
    }' || fout "geen Job migratie om de herstelpod op te baseren"
}

# De kortlevende pod van vernietig.sh (R-036; ADR-0041, opties 3A, 4A en 6A). Het image van deploy/api, op digest,
# met de volumes en de securityContext van de Job migratie, maar zonder haar geheimen: de pod krijgt alleen het
# wachtwoord van vernietiger_<gemeente> van de ene gemeente, en alleen bij een echte run de sleutel beheer van de
# objectopslag. Niet de beheerrol van postgres en niet de wachtwoorden van de app. Met enableServiceLinks: false
# (LES-0004) en het label app.kubernetes.io/name: vernietig voor de NetworkPolicy: alleen naar postgres en de
# objectopslag.
vernietigpod_overrides() { # podnaam, image, argumenten als JSON-lijst, gemeente, ja of nee: met de sleutel van de objectopslag
  local groot
  groot=$(echo "$4" | tr '[:lower:]' '[:upper:]')
  k -n "$NS" get job migratie -o json | jq -c --arg naam "$1" --arg image "$2" --argjson args "$3" \
    --arg wachtwoord "VERNIETIGER_${groot}_PASSWORD" --arg sleutel "$5" '
    .spec.template.spec as $s | ($s.containers[0]) as $c | {
      apiVersion: "v1", kind: "Pod",
      metadata: { labels: { "app.kubernetes.io/name": "vernietig" } },
      spec: ($s | del(.containers) | .restartPolicy = "Never" | .enableServiceLinks = false
        | .automountServiceAccountToken = false
        | .containers = [ $c | .name = $naam | .image = $image | .args = $args
          | .envFrom = [ .envFrom[] | select(.configMapRef != null) ]
          | .env = ([ { name: $wachtwoord,
                valueFrom: { secretKeyRef: { name: "database-vernietiger", key: $wachtwoord } } } ]
              + (if $sleutel == "ja" then [ { name: "OBJECTOPSLAG_BEHEER_PASSWORD",
                valueFrom: { secretKeyRef: { name: "objectopslag-beheer", key: "OBJECTOPSLAG_BEHEER_PASSWORD" } } } ]
                else [] end))
          | .stdin = true | .stdinOnce = true | .tty = false ])
    }' || fout "geen Job migratie om de pod van vernietig.sh op te baseren"
}

# Draait een kortlevende pod tot hij klaar is en geeft zijn log. Zonder `run -i`: een opdracht van node is in een oogwenk
# klaar, en dan kan kubectl de uitvoer missen voordat het zich aan de pod hangt (PR 511: de tweede pod gaf niets). Dus
# starten, wachten tot hij klaar is en de log lezen.
pod_uitvoer() { # naam van de pod, zijn overrides als JSON (herstelpod_overrides of vernietigpod_overrides)
  local pod="$1" uitvoer fase
  k -n "$NS" run "$pod" --restart=Never --image="$(api_image)" --override-type=strategic \
    --overrides="$(jq -c '.spec.containers[0] |= (.stdin = false | .stdinOnce = false)' <<<"$2")" >/dev/null 2>&1 || true
  k -n "$NS" wait --for=jsonpath='{.status.phase}'=Succeeded "pod/$pod" --timeout=60s >/dev/null 2>&1 || true
  uitvoer=$(k -n "$NS" logs "pod/$pod" 2>&1 || true)
  fase=$(k -n "$NS" get pod "$pod" -o jsonpath='{.status.phase}' 2>&1 || true)
  k -n "$NS" delete pod "$pod" --wait=false >/dev/null 2>&1 || true
  if [ "$fase" != Succeeded ] || [ -z "$uitvoer" ]; then
    echo "  (pod $pod; fase: $fase; log: $(printf '%s' "$uitvoer" | tail -n 3 | tr '\n' ' '))" >&2
  fi
  printf '%s\n' "$uitvoer"
}
