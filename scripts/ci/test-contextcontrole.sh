#!/bin/bash
# Test controleer_context uit scripts/cluster/gedeeld.sh: de grens "nooit kubectl apply naar iets
# buiten de lokale omgeving" (CLAUDE.md). Elk geval is een nep-kubeconfig in een tijdelijke map;
# er wordt geen cluster benaderd. Vereist kubectl.
set -euo pipefail
cd "$(dirname "$0")/../.."
command -v kubectl >/dev/null || { echo "FOUT: kubectl vereist" >&2; exit 1; }

tmp="${TMPDIR:-/tmp}"
map=$(mktemp -d "${tmp%/}/contextcontrole.XXXXXX")
trap 'rm -rf "$map"' EXIT
fouten=0

# Schrijft een kubeconfig met twee clusters (lokaal en elders) en een context die naar een van
# beide wijst. Argumenten: server van het cluster kind-uitvoeringsplatform, cluster van de context,
# current-context, en optioneel de naam van de context en een proxy-url.
kubeconfig() {
  cat >"$map/config" <<EOF
apiVersion: v1
kind: Config
clusters:
  - name: kind-uitvoeringsplatform
    cluster: { server: "$1"${5:+, proxy-url: "$5"} }
  - name: elders
    cluster: { server: "https://k8s.example.org:6443" }
contexts:
  - name: "${4:-kind-uitvoeringsplatform}"
    context: { cluster: "$2", user: u }
  - name: elders
    context: { cluster: elders, user: u }
users:
  - name: u
    user: {}
current-context: "$3"
EOF
}

geval() { # omschrijving, verwacht (toegelaten|geweigerd); gebruikt de laatst geschreven kubeconfig
  local uitkomst=geweigerd
  if (export KUBECONFIG="$map/config"; . scripts/cluster/gedeeld.sh; controleer_context) >/dev/null 2>&1; then
    uitkomst=toegelaten
  fi
  if [ "$uitkomst" = "$2" ]; then echo "ok: $1: $uitkomst"; else echo "FOUT: $1: $uitkomst, verwacht $2"; fouten=$((fouten + 1)); fi
}

lokaal=https://127.0.0.1:6443
kind=kind-uitvoeringsplatform

kubeconfig "$lokaal" "$kind" "$kind"
geval "lokaal cluster" toegelaten
kubeconfig "$lokaal" "$kind" elders
geval "lokaal cluster, current-context elders (k() kiest de context zelf)" toegelaten
kubeconfig https://k8s.example.org:6443 "$kind" "$kind"
geval "context wijst naar een server elders" geweigerd
kubeconfig "$lokaal" elders "$kind"
geval "context wijst naar een ander cluster dan het cluster met dezelfde naam" geweigerd
kubeconfig "$lokaal@k8s.example.org" "$kind" "$kind"
geval "127.0.0.1 alleen als gebruikersnaam in de URL" geweigerd
kubeconfig "$lokaal/../k8s" "$kind" "$kind"
geval "pad achter de poort" geweigerd
kubeconfig http://127.0.0.1:6443 "$kind" "$kind"
geval "zonder TLS" geweigerd
kubeconfig "$lokaal" "$kind" "$kind" "$kind" http://proxy.example.org:3128
geval "lokaal adres via een proxy elders" geweigerd
kubeconfig "$lokaal" "$kind" ander ander
geval "geen context kind-uitvoeringsplatform" geweigerd

if [ "$fouten" -gt 0 ]; then echo "$fouten geval(len) mislukt."; exit 1; fi
echo "Contextcontrole: alle gevallen goed."
