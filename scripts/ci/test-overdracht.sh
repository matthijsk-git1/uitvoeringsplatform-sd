#!/bin/bash
# Test zonder cluster wat back-up.sh en herstel.sh doen als kubectl een overdracht afkapt en toch met 0 eindigt, en of een
# beheertoken van Keycloak tussen twee wachtwoorden mag verlopen (LES-0029; ADR-0021, aanvulling 2026-12-24). Een nep-kubectl voert
# het commando voor de postgres-pod hier uit, met een nep-pg_dump, een nep-pg_restore en een nep-psql, en laat op verzoek het einde
# van de uitvoer weg. Getest wordt vooral wat moet falen (LES-0007):
#   - back-up: één keer afgekapt gaat goed bij de tweede poging; steeds afgekapt faalt en laat geen bestand achter;
#   - herstel: één keer afgekapt gaat goed bij de tweede poging, in een nieuwe pod; steeds afgekapt faalt; een andere weigering van
#     herstel-cli en een back-up die zelf geen slot heeft, geven één poging of geen;
#   - eindigt het commando in de postgres-pod voordat alles hier is, dan gaat het einde verloren (de oorzaak in LES-0029): back-up en
#     herstel zijn dan toch bij de eerste poging compleet, want het commando wacht op de ontvanger;
#   - in de postgres-pod blijft geen back-up of SQL staan.
# Vereist bash, jq en openssl.
set -euo pipefail
cd "$(dirname "$0")/../.."

tmp="${TMPDIR:-/tmp}"
map=$(mktemp -d "${tmp%/}/overdracht.XXXXXX")
trap 'rm -rf "$map"' EXIT
mkdir -p "$map/bin" "$map/pod-bin" "$map/pod" "$map/staat/tls"
export NEP_MAP="$map" STAAT="$map/staat"
export PATH="$map/bin:$PATH"
fouten=0
geval() { # omschrijving, uitkomst, verwacht
  if [ "$2" = "$3" ]; then echo "ok: $1"; else echo "FOUT: $1: $2, verwacht $3"; fouten=$((fouten + 1)); fi
}

# De back-up van de nep-pg_dump, en de SQL die de nep-pg_restore ervan maakt.
seq 1 20000 >"$map/dump"
{ printf -- '--\n-- PostgreSQL database dump\n--\n\n'; seq 1 20000; printf -- '\n--\n-- PostgreSQL database dump complete\n--\n\n'; } >"$map/sql"

cat >"$map/pod-bin/pg_dump" <<'EOF2'
#!/bin/bash
# Schrijft naar -f als dat er is, anders naar stdout, zoals pg_dump.
uit=/dev/stdout
while [ $# -gt 0 ]; do if [ "$1" = -f ]; then uit=$2; fi; shift; done
cat "$NEP_MAP/dump" >"$uit"
EOF2
cat >"$map/pod-bin/pg_restore" <<'EOF2'
#!/bin/bash
[ "$1" = -f ] || exit 2
cat >/dev/null
cat "$NEP_MAP/sql" >"$2"
EOF2
cat >"$map/pod-bin/psql" <<'EOF2'
#!/bin/bash
case "$*" in
  *pg_database*) echo 1 ;;
  *kysely_migration*) echo 0001-proef ;;
esac
EOF2
# Nep-kubectl: config, get, exec en run. Een teller in $NEP_MAP/kap-exec of kap-run zegt hoeveel overdrachten nog afgekapt worden.
# exec kapt alleen grote uitvoer af (de overdracht, geen stand of checksum), en eindigt altijd met 0, zoals kubernetes#124571.
# Bestaat $NEP_MAP/einde-weg, dan verliest exec ook het einde als het commando al klaar is voordat de uitvoer is doorgegeven.
cat >"$map/bin/kubectl" <<'EOF2'
#!/bin/bash
set -uo pipefail
nog() { # teller: is er nog een overdracht om af te kappen?
  local n
  n=$(cat "$NEP_MAP/$1" 2>/dev/null || echo 0)
  [ "$n" -gt 0 ] || return 1
  echo $((n - 1)) >"$NEP_MAP/$1"
}
argumenten=("$@")
while [ $# -gt 0 ]; do
  case "$1" in
    --context | -n) shift 2 ;;
    *) break ;;
  esac
done
actie=$1
shift
case "$actie" in
  config) case "${argumenten[*]}" in *proxy-url*) ;; *) echo https://127.0.0.1:6443 ;; esac ;;
  get)
    case "$*" in
      deploy/api*) echo "api@sha256:$(printf 'a%.0s' $(seq 64))" ;;
      job*) echo '{"spec":{"template":{"spec":{"containers":[{"envFrom":[]}]}}}}' ;;
    esac ;;
  exec)
    invoer=nee
    while [ "$1" != -- ]; do
      if [ "$1" = -i ]; then invoer=ja; fi
      shift
    done
    shift
    uit=$(mktemp "$NEP_MAP/uit.XXXXXX")
    # /tmp van de pod is hier een eigen map.
    doel=()
    for a in "$@"; do case "$a" in /tmp/*) doel+=("$NEP_MAP/pod/${a#/tmp/}") ;; *) doel+=("$a") ;; esac; done
    if [ "$invoer" = ja ]; then exec 3<&0; else exec 3</dev/null; fi
    POSTGRES_USER=beheer PATH="$NEP_MAP/pod-bin:$PATH" "${doel[@]}" <&3 >"$uit" &
    pid=$!
    # Klaar, of wacht het commando met alle uitvoer op stdin? Dan verandert het bestand niet meer.
    vorige=-1
    while kill -0 "$pid" 2>/dev/null; do
      grootte=$(wc -c <"$uit")
      if [ "$grootte" -gt 10000 ] && [ "$grootte" = "$vorige" ]; then break; fi
      vorige=$grootte
      sleep 0.1
    done
    weg=0
    if ! kill -0 "$pid" 2>/dev/null && [ -e "$NEP_MAP/einde-weg" ]; then weg=300; fi
    grootte=$(wc -c <"$uit")
    if [ "$grootte" -gt 10000 ] && nog kap-exec; then weg=300; fi
    if [ "$grootte" -gt 10000 ] && [ "$weg" -gt 0 ]; then
      head -c $((grootte - weg)) "$uit"
      kill "$pid" 2>/dev/null # de verbinding is weg
      rm -f "$uit"
      exit 0
    fi
    cat "$uit"
    wait "$pid"
    status=$?
    rm -f "$uit"
    exit "$status" ;;
  run)
    echo "$1" >>"$NEP_MAP/pods"
    invoer=$(cat)
    if nog kap-run; then invoer=${invoer%PostgreSQL*}; fi
    if [ -e "$NEP_MAP/weiger" ]; then echo "vlietdorp: herstel geweigerd, niets veranderd: de back-up is van een andere gemeente"; exit 1; fi
    if ! grep -qx -- '-- PostgreSQL database dump complete' <<<"$invoer"; then
      echo "vlietdorp: herstel geweigerd, niets veranderd: de SQL van de back-up is niet compleet: het slot ontbreekt"
      exit 1
    fi
    printf 'vlietdorp: %s\n' 'stand van de back-up 0001-proef' 'gemigreerd niets' 'bewaard 1' 'herstel klaar' ;;
  *) echo "nep-kubectl: onbekend: ${argumenten[*]}" >&2; exit 2 ;;
esac
EOF2
chmod +x "$map/bin/kubectl" "$map/pod-bin/"*

schoon() { rm -rf "$map/pods" "$map/kap-exec" "$map/kap-run" "$map/weiger" "$map/einde-weg" "$map/staat/back-ups"; }
in_de_pod() { find "$map/pod" -type f | wc -l | tr -d ' '; }

back_up() { # hoe vaak afgekapt; zet $status
  schoon
  echo "$1" >"$map/kap-exec"
  status=0
  bestand=$(bash scripts/cluster/back-up.sh vlietdorp 2>"$map/fout") || status=$?
}
heel() { if cmp -s "$bestand" "$map/dump"; then echo heel; else echo "niet heel"; fi; }
back_up 0
geval "back-up: compleet, zonder nieuwe poging" "$status $(heel) $(grep -c 'opnieuw' "$map/fout" || true)" "0 heel 0"
back_up 1
geval "back-up: één keer afgekapt, compleet bij de tweede poging" "$status $(heel) $(grep -c 'opnieuw' "$map/fout" || true)" "0 heel 1"
back_up 99
geval "back-up: steeds afgekapt faalt" "$status $(grep -c 'FOUT: .*niet compleet' "$map/fout" || true)" "1 1"
geval "back-up: steeds afgekapt laat geen bestand achter" "$(find "$map/staat/back-ups" -type f | wc -l | tr -d ' ')" 0
schoon
touch "$map/einde-weg"
status=0
bestand=$(bash scripts/cluster/back-up.sh vlietdorp 2>"$map/fout") || status=$?
geval "back-up: het commando in de pod wacht op de ontvanger, dus compleet bij de eerste poging" \
  "$status $(heel) $(grep -c 'opnieuw' "$map/fout" || true)" "0 heel 0"
rm "$map/einde-weg"
geval "back-up: niets blijft staan in de postgres-pod" "$(in_de_pod)" 0

herstel() { # hoe vaak exec en run afkappen; zet $status
  rm -f "$map/pods" "$map/kap-exec" "$map/kap-run"
  echo "$1" >"$map/kap-exec"
  echo "$2" >"$map/kap-run"
  status=0
  bash scripts/cluster/herstel.sh vlietdorp "$map/vlietdorp.dump" >"$map/uit" 2>"$map/fout" || status=$?
  touch "$map/pods"
  pods=$(sort -u "$map/pods" | wc -l | tr -d ' ')
}
schoon
cp "$map/dump" "$map/vlietdorp.dump"
herstel 0 0
geval "herstel: compleet, in één pod" "$status $pods" "0 1"
herstel 1 0
geval "herstel: afgekapt uit de postgres-pod, goed bij de tweede poging in een nieuwe pod" "$status $pods" "0 2"
geval "herstel: de melding zegt hoeveel er uit de postgres-pod kwam" \
  "$(grep -c "$(($(wc -c <"$map/sql") - 300)) van $(($(wc -c <"$map/sql"))) bytes" "$map/fout" || true)" 1
touch "$map/einde-weg"
herstel 0 0
geval "herstel: het commando in de pod wacht op de ontvanger, dus compleet bij de eerste poging" "$status $pods" "0 1"
rm "$map/einde-weg"
herstel 0 1
geval "herstel: afgekapt naar de herstelpod, goed bij de tweede poging in een nieuwe pod" "$status $pods" "0 2"
herstel 0 99
geval "herstel: steeds afgekapt faalt na drie pogingen" "$status $pods $(grep -c 'FOUT: .*niets veranderd' "$map/fout" || true)" "1 3 1"
touch "$map/weiger"
herstel 0 0
geval "herstel: een andere weigering krijgt geen tweede poging" "$status $pods" "1 1"
rm "$map/weiger"
mv "$map/sql" "$map/sql.heel"
head -c 5000 "$map/sql.heel" >"$map/sql"
herstel 0 0
geval "herstel: SQL die zelf geen slot heeft, start geen pod" "$status $pods" "1 0"
mv "$map/sql.heel" "$map/sql"
geval "herstel: niets blijft staan in de postgres-pod" "$(in_de_pod)" 0

# Een beheertoken van Keycloak leeft een minuut. De nep-curl laat het verlopen zodra $NEP_MAP/verlopen er komt.
cat >"$map/bin/curl" <<'EOF2'
#!/bin/bash
case "$*" in
  *openid-connect/token*) echo "t$RANDOM$RANDOM" >"$NEP_MAP/token"; echo "{\"access_token\":\"$(cat "$NEP_MAP/token")\"}"; exit 0 ;;
esac
if [[ "$*" != *"Bearer $(cat "$NEP_MAP/token" 2>/dev/null) "* ]] || [ -e "$NEP_MAP/verlopen.$(cat "$NEP_MAP/token")" ]; then
  echo "curl: (22) The requested URL returned error: 401" >&2
  exit 22
fi
case "$*" in *'users?exact=true'*) echo '[{"id":"00000000-0000-0000-0000-000000000001"}]' ;; esac
EOF2
chmod +x "$map/bin/curl"
twee_wachtwoorden() ( # een subshell: gedeeld.sh en geheim_uit blijven hierbinnen
  . scripts/cluster/gedeeld.sh
  geheim_uit() { echo synthetisch; }
  een=$(vers_wachtwoord vlietdorp fatima)
  touch "$map/verlopen.$(cat "$map/token")" # er gaat meer dan een minuut voorbij
  twee=$(vers_wachtwoord heuvelstad iris)
  [ -n "$een" ] && [ -n "$twee" ] && [ "$een" != "$twee" ] && echo twee
)
wachtwoorden=$(twee_wachtwoorden 2>"$map/fout" || true)
geval "wachtwoord: een verlopen beheertoken houdt het volgende wachtwoord niet tegen" "$wachtwoorden" twee
geval "oefen-uitval.sh bewaart geen beheertoken" "$(grep -c '^beheertoken=' scripts/cluster/oefen-uitval.sh || true)" 0

echo
[ "$fouten" -eq 0 ] || { echo "FOUT: $fouten geval(len) van de overdracht faalden."; exit 1; }
echo "Alle gevallen van de overdracht goed."
