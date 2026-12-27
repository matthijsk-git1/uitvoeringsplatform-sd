#!/bin/bash
# Test de NetworkPolicy-controles uit scripts/cluster/netwerkcontroles.sh zonder cluster. Een
# nep-kubectl in een tijdelijke PATH voert het commando voor de pod hier uit, met een nep-nc, een
# nep-timeout en een nep-net voor node. Per bron en doel geeft hij open of dicht, na een vertraging;
# of de exec zelf mislukt. Getest wordt vooral wat moet falen (LES-0007): een verbinding die open is
# maar dicht moet zijn, en omgekeerd, en een exec die mislukt. En dat de controles tegelijk lopen,
# hoogstens één exec per bron-pod, met de uitkomsten in de vaste volgorde. Aan het eind de uitkomst van de
# herstelpod: een doel dat open blijft en een pod zonder uitkomst falen. Vereist bash en node.
set -euo pipefail
cd "$(dirname "$0")/../.."
command -v node >/dev/null || { echo "FOUT: node vereist" >&2; exit 1; }

tmp="${TMPDIR:-/tmp}"
map=$(mktemp -d "${tmp%/}/netwerkcontroles.XXXXXX")
trap 'rm -rf "$map"' EXIT
mkdir -p "$map/bin" "$map/pod-bin" "$map/actief"
fouten=0

# De lijst zelf, voor de verwachte uitvoer.
. scripts/cluster/netwerkcontroles.sh

# Nep-kubectl: alleen exec. Leest bron en doel uit de argumenten, en zoekt de uitkomst op in
# $NEP_MAP/netwerk (regels "bron doel:poort open|dicht [kapot|eenmaal-kapot]"; de laatste regel telt).
# Zonder regel: dicht.
cat >"$map/bin/kubectl" <<'EOF'
#!/bin/bash
set -euf -o pipefail
bron=
cmd=()
while [ $# -gt 0 ]; do
  if [ "$1" = exec ]; then
    bron=$2
    shift 2
  elif [ "$1" = -- ]; then
    shift
    cmd=("$@")
    break
  else
    shift
  fi
done
bron=${bron#deploy/}
bron=${bron#statefulset/}
[ "$bron" = postgres-0 ] && bron=postgres
# Het doel: het laatste paar "host poort" in het commando, ook binnen sh -c "..." of /dev/tcp/host/poort.
doel=
vorige=
for a in "${cmd[@]}"; do
  for w in ${a//\// }; do
    if [[ " bff bff-portaal api postgres keycloak 1.1.1.1 objectopslag mailpit financieel-nagebootst " == *" $vorige "* && "$w" =~ ^[0-9]+$ ]]; then
      doel="$vorige:$w"
    fi
    vorige=$w
  done
done
[ -n "$bron" ] && [ -n "$doel" ] || { echo "nep-kubectl: geen bron of doel in: $*" >&2; exit 2; }

# Hoeveel execs vanuit deze bron lopen er nu?
touch "$NEP_MAP/actief/$bron.$$"
trap 'rm -f "$NEP_MAP/actief/$bron.$$"' EXIT
tegelijk=$(find "$NEP_MAP/actief" -name "$bron.*" | wc -l)
[ "$tegelijk" -le 1 ] || echo "$bron $tegelijk" >>"$NEP_MAP/tegelijk"

read -r uitkomst storing < <(awk -v b="$bron" -v d="$doel" '$1 == b && $2 == d { u = $3; s = $4 } END { print (u ? u : "dicht"), s }' "$NEP_MAP/netwerk")
if [ "$storing" = kapot ]; then
  echo "error: unable to upgrade connection: container not found" >&2
  exit 1
fi
if [ "$storing" = eenmaal-kapot ] && [ ! -e "$NEP_MAP/al-kapot.$bron.$doel" ]; then
  touch "$NEP_MAP/al-kapot.$bron.$doel"
  echo "error: unable to upgrade connection: pod not found" >&2
  exit 1
fi
export NEP_UITKOMST=$uitkomst
if [ "${cmd[0]}" = /nodejs/bin/node ]; then cmd=(node --require "$NEP_MAP/net.js" "${cmd[@]:1}"); fi
PATH="$NEP_MAP/pod-bin:$PATH" "${cmd[@]}"
EOF
# In de pod: nc en timeout zeggen alleen of de verbinding lukt (exitcode).
cat >"$map/pod-bin/nc" <<'EOF'
#!/bin/bash
sleep "$NEP_VERTRAGING"
[ "$NEP_UITKOMST" = open ]
EOF
cp "$map/pod-bin/nc" "$map/pod-bin/timeout"
cat >"$map/net.js" <<'EOF'
const net = require("net");
const { EventEmitter } = require("events");
net.connect = () => {
  const s = new EventEmitter();
  s.setTimeout = () => s;
  const gebeurtenis = process.env.NEP_UITKOMST === "open" ? "connect" : "timeout";
  setTimeout(() => s.emit(gebeurtenis), 1000 * Number(process.env.NEP_VERTRAGING));
  return s;
};
EOF
chmod +x "$map/bin/kubectl" "$map/pod-bin/nc" "$map/pod-bin/timeout"

netwerk() { # zet het netwerk zoals de lijst het verwacht, met extra regels erachter
  local i
  rm -f "$map"/al-kapot.* "$map/tegelijk"
  for i in "${!netwerk_wat[@]}"; do
    echo "${netwerk_bron[$i]} ${netwerk_host[$i]}:${netwerk_poort[$i]} ${netwerk_verwacht[$i]}"
  done >"$map/netwerk"
  printf '%s\n' "$@" >>"$map/netwerk"
}
verwachte_uitvoer() { # aantal fouten, [wat, regel]: de regel voor die controle in plaats van ok
  local i
  for i in "${!netwerk_wat[@]}"; do
    if [ "${netwerk_wat[$i]}" = "${2:-}" ]; then
      echo "$3"
    else
      echo "ok: ${netwerk_wat[$i]}: ${netwerk_verwacht[$i]}"
    fi
  done
  echo "fouten: $1"
}
duur_ms=0
draai() { # vertraging in seconden; schrijft de uitvoer naar $map/uit
  local begin=${EPOCHREALTIME/./}
  (
    export PATH="$map/bin:$PATH" NEP_MAP="$map" NEP_VERTRAGING="$1"
    . scripts/cluster/gedeeld.sh
    . scripts/cluster/netwerkcontroles.sh
    fouten=0
    netwerkcontroles
    echo "fouten: $fouten"
  ) >"$map/uit" 2>&1 || echo "(afgebroken met exitcode $?)" >>"$map/uit"
  # In twee stappen: Semgrep leest $((( niet (ADR-0017).
  local eind=${EPOCHREALTIME/./}
  duur_ms=$((eind - begin))
  duur_ms=$((duur_ms / 1000))
}
geval() { # omschrijving, vertraging, aantal fouten, [wat, regel]; vergelijkt de uitvoer met verwachte_uitvoer
  local omschrijving=$1 vertraging=$2
  shift 2
  verwachte_uitvoer "$@" >"$map/verwacht"
  draai "$vertraging"
  if ! diff -u "$map/verwacht" "$map/uit" >"$map/verschil"; then
    echo "FOUT: $omschrijving: andere uitvoer (- verwacht, + gekregen)"
    sed 's/^/    /' "$map/verschil"
    fouten=$((fouten + 1))
  elif [ -s "$map/tegelijk" ]; then
    echo "FOUT: $omschrijving: meer dan één exec tegelijk vanuit dezelfde pod:"
    sort -u "$map/tegelijk" | sed 's/^/    /'
    fouten=$((fouten + 1))
  else
    echo "ok: $omschrijving (${duur_ms} ms)"
  fi
}

aantal=${#netwerk_wat[@]}
[ "$aantal" -ge 50 ] || { echo "FOUT: maar $aantal controles in de lijst"; exit 1; }

netwerk
geval "alles zoals verwacht: elke regel ok, in de vaste volgorde" 0.05 0

netwerk "werkplek api:3000 open"
geval "open terwijl hij dicht moet zijn" 0.05 \
  1 "werkplek -> api:3000" "FOUT: werkplek -> api:3000: open, verwacht dicht"

netwerk "bff api:3000 dicht"
geval "dicht terwijl hij open moet zijn" 0.05 \
  1 "bff -> api:3000" "FOUT: bff -> api:3000: dicht, verwacht open"

# Een exec die mislukt (pod weg, API-server weigert) is geen uitkomst; ook niet "dicht".
netwerk "werkplek api:3000 dicht kapot"
geval "exec in werkplek (nc) mislukt bij een verbinding die dicht moet zijn" 0.05 \
  1 "werkplek -> api:3000" "FOUT: werkplek -> api:3000: geen uitkomst (exec mislukt), verwacht dicht"

netwerk "bff api:3000 open kapot"
geval "exec in bff (node) mislukt bij een verbinding die open moet zijn" 0.05 \
  1 "bff -> api:3000" "FOUT: bff -> api:3000: geen uitkomst (exec mislukt), verwacht open"

netwerk "bff postgres:5432 dicht kapot"
geval "exec in bff (node) mislukt bij een verbinding die dicht moet zijn" 0.05 \
  1 "bff -> postgres:5432" "FOUT: bff -> postgres:5432: geen uitkomst (exec mislukt), verwacht dicht"

netwerk "postgres bff:3001 dicht kapot"
geval "exec in postgres (bash) mislukt bij een verbinding die dicht moet zijn" 0.05 \
  1 "postgres -> bff:3001" "FOUT: postgres -> bff:3001: geen uitkomst (exec mislukt), verwacht dicht"

netwerk "mailpit postgres:5432 dicht kapot"
geval "exec in mailpit (nc) mislukt bij een verbinding die dicht moet zijn" 0.05 \
  1 "mailpit -> postgres:5432" "FOUT: mailpit -> postgres:5432: geen uitkomst (exec mislukt), verwacht dicht"

netwerk "bff api:3000 open eenmaal-kapot"
geval "exec mislukt één keer: de tweede poging geeft de uitkomst" 0.05 0

# Tegelijk: met 0,5 seconde per verbinding duurt alles na elkaar minstens het aantal keer 0,5.
netwerk
geval "met vertraging: zelfde uitvoer" 0.5 0
som_ms=$((aantal * 500))
if [ "$duur_ms" -lt $((som_ms / 2)) ]; then
  echo "ok: tegelijk: ${duur_ms} ms, na elkaar minstens ${som_ms} ms"
else
  echo "FOUT: niet tegelijk: ${duur_ms} ms, niet minder dan de helft van ${som_ms} ms (na elkaar)"
  fouten=$((fouten + 1))
fi

# De herstelpod (herstelpod_uitkomst): de uitkomst van de sonde uit de uitvoer van kubectl run. Vooral wat moet
# falen (LES-0007): een doel dat open blijft, en geen uitkomst. Zonder uitkomst staat erbij wat kubectl en de pod
# zeiden. De melding over meer rondes noemt de oorzaak alleen als vermoeden, en alleen als de uitkomst klopt.
herstel_geval() { # omschrijving, uitvoer van kubectl run, verwachte uitvoer
  local gekregen
  gekregen=$(
    fouten=0
    herstelpod_uitkomst "herstelpod -> a, b" "open dicht" "$2"
    echo "fouten: $fouten"
  ) || gekregen="(afgebroken met exitcode $?)"
  if [ "$gekregen" = "$3" ]; then
    echo "ok: $1"
  else
    echo "FOUT: $1: andere uitvoer (- verwacht, + gekregen)"
    diff -u <(echo "$3") <(echo "$gekregen") | sed 's/^/    /' || true
    fouten=$((fouten + 1))
  fi
}

herstel_geval "herstelpod: de verwachte uitkomst in één ronde" \
  $'sonde open dicht\nrondes 1' \
  $'ok: herstelpod -> a, b: open dicht\nfouten: 0'

herstel_geval "herstelpod: een waarschuwing van kubectl voor de uitkomst telt niet mee" \
  $'Warning: would violate PodSecurity\nsonde open dicht\nrondes 1' \
  $'ok: herstelpod -> a, b: open dicht\nfouten: 0'

herstel_geval "herstelpod: goed na meer rondes; de oorzaak staat er als vermoeden" \
  $'sonde open dicht\nrondes 3' \
  $'ok: herstelpod -> a, b: open dicht\n   de sonde had 3 rondes nodig; vermoedelijk was het beleid van de verse pod niet meteen actief (ADR-0021, [A])\nfouten: 0'

herstel_geval "herstelpod: een doel blijft open; de melding noemt geen oorzaak" \
  $'sonde open open\nrondes 3' \
  $'FOUT: herstelpod -> a, b: open open, verwacht open dicht\n   de sonde had 3 rondes nodig; de uitkomst bleef anders dan verwacht\nfouten: 1'

herstel_geval "herstelpod: geen uitkomst; wat kubectl zei, staat erbij" \
  'Error from server (BadRequest): admission webhook denied the request' \
  $'FOUT: herstelpod -> a, b: geen uitkomst van de sonde, verwacht open dicht\n   de laatste regels van kubectl en de pod:\n     Error from server (BadRequest): admission webhook denied the request\nfouten: 1'

herstel_geval "herstelpod: helemaal geen uitvoer" "" \
  $'FOUT: herstelpod -> a, b: geen uitkomst van de sonde, verwacht open dicht\n   de laatste regels van kubectl en de pod:\n     (geen uitvoer)\nfouten: 1'

if [ "$fouten" -gt 0 ]; then echo "$fouten geval(len) mislukt."; exit 1; fi
echo "NetworkPolicy-controles: alle gevallen goed."
