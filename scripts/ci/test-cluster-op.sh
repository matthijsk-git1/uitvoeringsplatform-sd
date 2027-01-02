#!/bin/bash
# Test de volgorde van scripts/cluster/op.sh zonder cluster en zonder Docker (ADR-0021, aanvulling
# 2026-11-13). Nep-docker, -kind, -kubectl, -flux, -cosign en -curl staan voorin een tijdelijke PATH;
# scripts/ci/images.sh draait echt, met de nep-docker. Elke nep schrijft wat hij doet in
# $NEP_MAP/gebeurtenissen. De nep-Keycloak geeft geen beheertoken: daar stopt elke run, na het pushen.
#
# Getest:
#   1. een fout in het bouwen laat op.sh falen, met de log van het bouwen in één blok, en zonder push;
#   2. het bouwen loopt tegelijk met het cluster: nep-kind wacht tot het bouwen begint, en het bouwen
#      wacht tot kind begint (hoogstens 5 seconden; na elkaar lukt dat dus niet);
#   3. pushen begint pas als het bouwen klaar is, ook als de clusterstappen eerder klaar zijn;
#   4. faalt een clusterstap terwijl het bouwen loopt, dan stopt het bouwen ook (geen weesproces);
#   5. standaard controleert op.sh de handtekening van SeaweedFS niet (geen cosign verify, geen
#      verbinding naar buiten); met CONTROLEER_SEAWEEDFS=ja wel, en een weigering stopt de uitrol;
#   6. een image van de API zonder de juiste programmaversie gaat niet naar het cluster
#      (ADR-0023, aanvulling 2026-11-13).
# Vereist bash, git, jq, node, openssl en python3 (voor de proefzip met de XSD's van iWmo).
set -euo pipefail
cd "$(dirname "$0")/../.."
for programma in git jq node openssl python3; do
  command -v "$programma" >/dev/null || { echo "FOUT: $programma vereist" >&2; exit 1; }
done

tmp="${TMPDIR:-/tmp}"
map=$(mktemp -d "${tmp%/}/cluster-op.XXXXXX")
trap 'rm -rf "$map"' EXIT
mkdir -p "$map/bin"
fouten=0

# Gedeeld door de nep-programma's.
cat >"$map/bin/nep.sh" <<'EOF'
gebeurtenis() { echo "$1" >>"$NEP_MAP/gebeurtenissen"; }
wacht_op() { # bestand in $NEP_MAP; hoogstens 5 seconden
  local i
  for i in $(seq 1 50); do
    [ -e "$NEP_MAP/$1" ] && return 0
    sleep 0.1
  done
  return 1
}
slaap() { # seconden; het proces-ID in $NEP_MAP/pids, zodat de test kan zien of het nog loopt
  sleep "$1" &
  echo "$!" >>"$NEP_MAP/pids"
  wait "$!"
}
EOF

cat >"$map/bin/docker" <<'EOF'
#!/bin/bash
set -u
. "$(dirname "$0")/nep.sh"
alles=" $* "
if [ "$1" = build ]; then
  doel=
  while [ $# -gt 0 ]; do
    if [ "$1" = --target ]; then doel=$2; fi
    if [[ "$1" == PROGRAMMAVERSIE=* ]]; then echo "${1#*=}" >"$NEP_MAP/programmaversie"; fi
    shift
  done
  echo "$$" >>"$NEP_MAP/pids"
  echo "$PPID" >>"$NEP_MAP/pids"
  gebeurtenis "bouwen $doel begint"
  if [ "$doel" = api ]; then
    touch "$NEP_MAP/bouwen-begonnen"
    wacht_op kind-begonnen || gebeurtenis "bouwen api: kind begon niet"
  fi
  if [ "${NEP_BOUWFOUT:-}" = "$doel" ]; then
    echo "ERROR: nep-bouwfout in $doel" >&2
    exit 1
  fi
  slaap "${NEP_BOUWTIJD:-0}"
  echo "sha256:nep-$doel"
  gebeurtenis "bouwen $doel klaar"
elif [[ "$alles" == *" scripts/ci/trivy/compose.yml "* ]]; then
  if [[ "$alles" == *" sbom "* ]]; then
    app=${@: -1}
    app=${app##*/}
    app=${app%.cdx.json}
    if [ "$app" = "${NEP_TRAAG:-}" ]; then slaap "${NEP_SCANTIJD:-0}"; fi
    gebeurtenis "scan $app klaar"
  fi
elif [ "$1" = run ] && [ "${@: -1}" = --version ]; then
  # De Node-versie in een distroless-image (images.sh, controleer-node-versie.mjs).
  echo "v24.0.0"
elif [ "$1" = run ] && [ "${@: -1}" = process.env.PROGRAMMAVERSIE ]; then
  echo "${NEP_VERSIE_IN_IMAGE:-$(cat "$NEP_MAP/programmaversie")}"
elif [ "$1" = push ]; then
  gebeurtenis "push ${@: -1}"
elif [ "$1" = buildx ]; then
  echo '{"digest":"sha256:0000000000000000000000000000000000000000000000000000000000000000"}'
elif [ "$1" = network ] && [ "${2:-}" = inspect ]; then
  echo "172.18.0.0/16 fc00:f853:ccd:e793::/64 "
fi
exit 0
EOF

cat >"$map/bin/kind" <<'EOF'
#!/bin/bash
set -u
. "$(dirname "$0")/nep.sh"
if [ "$1" = version ]; then
  echo "kind v0.33.0 go1.25.0 linux/amd64"
elif [ "${1:-}" = create ] && [ "${2:-}" = cluster ]; then
  gebeurtenis "kind begint"
  touch "$NEP_MAP/kind-begonnen"
  wacht_op bouwen-begonnen || gebeurtenis "kind: het bouwen begon niet"
  gebeurtenis "kind klaar"
elif [ "${1:-}" = get ] && [ "${2:-}" = nodes ]; then
  echo uitvoeringsplatform-control-plane
fi
exit 0
EOF

cat >"$map/bin/kubectl" <<'EOF'
#!/bin/bash
set -u
alles=" $* "
if [[ "$alles" == *" config view "* ]]; then
  if [[ "$alles" == *"cluster.server"* ]]; then printf 'https://127.0.0.1:6443'; fi
elif [[ "$alles" == *" get configmap coredns "* ]]; then
  printf '{"data":{"Corefile":".:53 {\\n    ready\\n}\\n"}}\n'
elif [[ "$alles" == *" -f - "* ]]; then
  cat >/dev/null
fi
exit 0
EOF

cat >"$map/bin/flux" <<'EOF'
#!/bin/bash
set -u
alles=" $* "
if [[ "$alles" == *" version "* ]]; then
  echo "flux: v2.9.6"
elif [[ "$alles" == *" install "* ]] && [ -n "${NEP_FLUX_FOUT:-}" ]; then
  echo "nep-flux: install mislukt" >&2
  exit 1
elif [[ "$alles" == *" envsubst "* ]]; then
  cat
fi
exit 0
EOF

cat >"$map/bin/cosign" <<'EOF'
#!/bin/bash
. "$(dirname "$0")/nep.sh"
if [ "$1" = version ]; then echo "GitVersion:    v3.1.3"; fi
if [ "$1" = verify ]; then
  gebeurtenis "cosign verify $2"
  if [ -n "${NEP_COSIGN_WEIGERT:-}" ]; then
    echo "Error: none of the expected identities matched" >&2
    exit 1
  fi
fi
exit 0
EOF

# Nep-curl: de poorten zijn vrij, Keycloak antwoordt, maar geeft geen beheertoken.
cat >"$map/bin/curl" <<'EOF'
#!/bin/bash
url=
for a in "$@"; do
  if [[ "$a" == http* ]]; then url=$a; fi
done
if [[ "$url" =~ ^http://127\.0\.0\.1:[0-9]+/$ ]]; then exit 7; fi
if [[ "$url" == */protocol/openid-connect/token ]]; then
  echo "curl: (22) The requested URL returned error: 401" >&2
  exit 22
fi
exit 0
EOF
chmod +x "$map/bin/docker" "$map/bin/kind" "$map/bin/kubectl" "$map/bin/flux" "$map/bin/cosign" "$map/bin/curl"

# images.sh haalt eerst de XSD's van iWmo op (ADR-0039). Hier geen netwerk: een proefzip die er al ligt, met haar
# eigen checksum, zodat scripts/ci/iwmo-xsd.sh niets ophaalt en buiten de repository uitpakt.
mkdir -p "$map/iwmo-bron" "$map/iwmo-xsd"
for b in Basisschema.xsd WMO301.xsd WMO302.xsd; do echo "<proef/>" >"$map/iwmo-bron/$b"; done
(cd "$map/iwmo-bron" && python3 -m zipfile -c "$map/iwmo-xsd/iwmo-3.2-xsd.zip" Basisschema.xsd WMO301.xsd WMO302.xsd)
# Voor iJw (ADR-0044) hetzelfde: vijf bestanden die er al liggen.
mkdir -p "$map/ijw-xsd"
for b in basisschema.xsd JW301.xsd JW302.xsd JW315.xsd JW316.xsd; do echo "<proef/>" >"$map/ijw-xsd/$b"; done
ijw_sha=$(for b in basisschema.xsd JW301.xsd JW302.xsd JW315.xsd JW316.xsd; do
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$map/ijw-xsd/$b"; else shasum -a 256 "$map/ijw-xsd/$b"; fi | cut -d' ' -f1
done)
iwmo_sha=$(if command -v sha256sum >/dev/null 2>&1; then sha256sum "$map/iwmo-xsd/iwmo-3.2-xsd.zip"; else shasum -a 256 "$map/iwmo-xsd/iwmo-3.2-xsd.zip"; fi | cut -d' ' -f1)

duur=0
draai() { # omgeving voor de nep (NAAM=waarde ...); de uitvoer in $map/uit, de exitcode in $map/code
  rm -rf "$map/staat" "$map/tmp" "$map/gebeurtenissen" "$map/pids" "$map/bouwen-begonnen" "$map/kind-begonnen"
  mkdir -p "$map/tmp"
  touch "$map/gebeurtenissen" "$map/pids"
  local begin=$SECONDS code=0
  # Geen netwerk voor de releases van Node: een lege lijst, dus geen beveiligingsrelease die mist.
  echo '[]' >"$map/node-releases.json"
  env "$@" PATH="$map/bin:$PATH" NEP_MAP="$map" STAAT="$map/staat" TMPDIR="$map/tmp" CI=ja \
    NODE_RELEASES="$map/node-releases.json" IWMO_XSD_MAP="$map/iwmo-xsd" IWMO_XSD_SHA256="$iwmo_sha" \
    IJW_XSD_MAP="$map/ijw-xsd" IJW_XSD_SHA256="$ijw_sha" \
    bash scripts/cluster/op.sh </dev/null >"$map/uit" 2>&1 || code=$?
  echo "$code" >"$map/code"
  duur=$((SECONDS - begin))
}
regel() { # tekst: het eerste regelnummer in de gebeurtenissen, of 0
  local n
  n=$(grep -n -F -x -m1 "$1" "$map/gebeurtenissen" | cut -d: -f1 || true)
  echo "${n:-0}"
}
nok() {
  echo "FOUT: $1"
  echo "    uitvoer van op.sh (laatste 25 regels):"
  tail -n 25 "$map/uit" | sed 's/^/      /'
  echo "    gebeurtenissen:"
  sed 's/^/      /' "$map/gebeurtenissen"
  fouten=$((fouten + 1))
}
loopt_nog() { # proces-ID: draait het nog (een zombie telt niet)
  local stat
  stat=$(ps -o stat= -p "$1" 2>/dev/null) || return 1
  [ -n "$stat" ] && [[ "$stat" != Z* ]]
}

# 1. Een fout in het bouwen.
draai NEP_BOUWFOUT=bff
blok_begin=$(grep -n -m1 '^== localhost:5001/uitvoeringsplatform/api:' "$map/uit" | cut -d: -f1 || true)
blok_eind=$(grep -n -m1 '^ERROR: nep-bouwfout in bff$' "$map/uit" | cut -d: -f1 || true)
if [ "$(cat "$map/code")" = 0 ]; then
  nok "bouwfout: op.sh slaagt toch"
elif [ -z "$blok_begin" ] || [ -z "$blok_eind" ]; then
  nok "bouwfout: de log van het bouwen staat niet in de uitvoer"
elif sed -n "${blok_begin},${blok_eind}p" "$map/uit" | grep -qE '^== .*\([0-9]+s\)$'; then
  nok "bouwfout: de log van het bouwen staat niet in één blok (een stap van op.sh ertussen)"
elif grep -q '^push ' "$map/gebeurtenissen"; then
  nok "bouwfout: op.sh pusht toch"
else
  echo "ok: een fout in het bouwen laat op.sh falen, met de log in één blok en zonder push"
fi

# 2 en 3. Alles gaat goed; het bouwen is pas klaar na de laatste scan (2 seconden), ruim na de
# clusterstappen.
draai NEP_TRAAG=portaal NEP_SCANTIJD=2
if ! grep -q '^FOUT: aanmelden als Keycloak-beheerder' "$map/uit"; then
  nok "geen bouwfout: op.sh komt niet tot Keycloak (exitcode $(cat "$map/code"))"
elif [ "$(regel "bouwen api begint")" -gt "$(regel "kind klaar")" ] ||
  [ "$(regel "kind begint")" -gt "$(regel "bouwen api klaar")" ]; then
  nok "het bouwen loopt niet tegelijk met het cluster"
else
  echo "ok: het bouwen loopt tegelijk met het cluster (${duur}s)"
fi
eerste_push=$(grep -n -m1 '^push ' "$map/gebeurtenissen" | cut -d: -f1 || true)
if [ -z "$eerste_push" ]; then
  nok "geen bouwfout: op.sh pusht niet"
elif [ "$(regel "scan portaal klaar")" = 0 ] || [ "$eerste_push" -lt "$(regel "scan portaal klaar")" ]; then
  nok "pushen begint voordat het bouwen klaar is"
elif ! grep -q '^Images gebouwd en gescand\.$' "$map/uit"; then
  nok "de log van het bouwen staat niet in de uitvoer"
else
  echo "ok: pushen begint pas als het bouwen en de scan klaar zijn"
fi
# 5a. Zelfde run: standaard geen handtekening van SeaweedFS. op.sh kwam tot Keycloak, dus voorbij de
# plek waar die controle stond.
if grep -q '^cosign verify ' "$map/gebeurtenissen" || grep -q 'images-van-anderen-handtekening' "$map/uit"; then
  nok "standaard controleert op.sh de handtekening van SeaweedFS nog (verbinding naar buiten)"
else
  echo "ok: standaard geen cosign verify van SeaweedFS in op.sh; de digest geldt"
fi

# 4. Een clusterstap faalt terwijl het bouwen nog loopt (20 seconden per image).
draai NEP_BOUWTIJD=20 NEP_FLUX_FOUT=ja
weg=nee
for _ in $(seq 1 30); do
  weg=ja
  for pid in $(cat "$map/pids"); do
    if loopt_nog "$pid"; then weg=nee; fi
  done
  [ "$weg" = nee ] || break
  sleep 0.1
done
if ! grep -q '^FOUT: flux install$' "$map/uit"; then
  nok "clusterfout: op.sh stopt niet bij flux install (exitcode $(cat "$map/code"))"
elif [ "$(regel "bouwen api begint")" = 0 ] || [ "$(regel "bouwen api klaar")" != 0 ]; then
  nok "clusterfout: het bouwen liep niet meer toen de clusterstap faalde"
elif [ "$weg" = nee ]; then
  nok "clusterfout: het bouwen loopt nog na het einde van op.sh (weesproces)"
  for pid in $(cat "$map/pids"); do kill "$pid" 2>/dev/null || true; done
elif [ "$duur" -ge 15 ]; then
  nok "clusterfout: op.sh wachtte ${duur}s op het bouwen in plaats van het te stoppen"
else
  echo "ok: faalt een clusterstap, dan stopt ook het bouwen (${duur}s)"
fi

# 5b. Met CONTROLEER_SEAWEEDFS=ja wel, en een weigering stopt op.sh vóór Flux.
draai CONTROLEER_SEAWEEDFS=ja NEP_COSIGN_WEIGERT=ja
if ! grep -q '^cosign verify chrislusf/seaweedfs:' "$map/gebeurtenissen"; then
  nok "CONTROLEER_SEAWEEDFS=ja: op.sh roept cosign verify niet aan voor SeaweedFS"
elif [ "$(cat "$map/code")" = 0 ] || ! grep -q '^FOUT: handtekening van de objectopslag niet bevestigd; geen uitrol$' "$map/uit"; then
  nok "CONTROLEER_SEAWEEDFS=ja: een geweigerde handtekening stopt op.sh niet (exitcode $(cat "$map/code"))"
elif grep -q 'Flux rolt de policy-controller' "$map/uit"; then
  nok "CONTROLEER_SEAWEEDFS=ja: op.sh rolt toch uit na een geweigerde handtekening"
else
  echo "ok: met CONTROLEER_SEAWEEDFS=ja stopt een geweigerde handtekening de uitrol"
fi

# 6. Een image van de API dat de commit niet draagt: elk besluit zou dan `onbekend` vastleggen (AUD-073).
draai NEP_VERSIE_IN_IMAGE=onbekend
if [ "$(cat "$map/code")" = 0 ] || ! grep -q '^FOUT: het image van de API zegt versie onbekend, verwacht ' "$map/uit"; then
  nok "een image zonder programmaversie laat op.sh niet falen (exitcode $(cat "$map/code"))"
elif grep -q '^push ' "$map/gebeurtenissen"; then
  nok "een image zonder programmaversie: op.sh pusht toch"
else
  echo "ok: een image zonder programmaversie gaat niet naar het cluster"
fi

if [ "$fouten" -gt 0 ]; then echo "$fouten geval(len) mislukt."; exit 1; fi
echo "Volgorde van cluster:op: alle gevallen goed."
