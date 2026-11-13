#!/bin/bash
# Installeert kind, flux, cosign en kubectl voor de job cluster, als release-binary met een
# vaste checksum (ADR-0021). Alleen Linux amd64 (de runner). Lokaal: Homebrew, zie ADR-0021.
# Gebruik: bash scripts/ci/cluster-tools.sh MAP [PROGRAMMA...]; zet MAP ook in GITHUB_PATH als dat
# bestaat. Zonder PROGRAMMA alle vier; anders alleen die (zoals cosign voor de workflow
# images-van-anderen, ADR-0023 aanvulling 2026-11-13).
# Ophogen: versie en checksum samen, de checksum uit het checksumbestand van de release.
set -euo pipefail

map="${1:?gebruik: cluster-tools.sh MAP [kind|flux|cosign|kubectl ...]}"
shift
gevraagd=("$@")
[ ${#gevraagd[@]} -gt 0 ] || gevraagd=(kind flux cosign kubectl)
for programma in "${gevraagd[@]}"; do
  [[ " kind flux cosign kubectl " == *" $programma "* ]] || { echo "FOUT: onbekend programma $programma" >&2; exit 1; }
done
wil() { # programma: gevraagd?
  local p
  for p in "${gevraagd[@]}"; do
    if [ "$p" = "$1" ]; then return 0; fi
  done
  return 1
}
mkdir -p "$map"
werk="$(mktemp -d)"
trap 'rm -rf "$werk"' EXIT

haal() { # url, sha256, bestand
  curl -fsSL --connect-timeout 10 --max-time 300 --retry 3 -o "$werk/$3" "$1"
  echo "$2  $werk/$3" | sha256sum -c --quiet - || { echo "FOUT: checksum van $3 klopt niet" >&2; exit 1; }
}

if wil kind; then
  haal https://github.com/kubernetes-sigs/kind/releases/download/v0.33.0/kind-linux-amd64 \
    aee6151561422756b764a4ae28e7f44cda5af5a9eead3cc9985112b1de8d8e0d kind
fi
if wil flux; then
  haal https://github.com/fluxcd/flux2/releases/download/v2.9.6/flux_2.9.6_linux_amd64.tar.gz \
    b4d22673e9246cbd628881f1a9ef3b090085dced291e42d804555cee8e8d42c5 flux.tar.gz
  tar -xzf "$werk/flux.tar.gz" -C "$werk" flux
  rm -f "$werk/flux.tar.gz"
fi
if wil cosign; then
  haal https://github.com/sigstore/cosign/releases/download/v3.1.3/cosign-linux-amd64 \
    4629c757b7618056f8ddd7e2625ae9fdd94c0372a65049520bc7d9df9efc7f71 cosign
fi
if wil kubectl; then
  # Zelfde minor als het cluster (Kubernetes 1.37, infra/kind/cluster.yaml).
  haal https://dl.k8s.io/release/v1.37.1/bin/linux/amd64/kubectl \
    65691ff77eb6fa44c908b77a1082c9f092c3b9733b5cefabec0d1104890e21a8 kubectl
fi

for programma in "${gevraagd[@]}"; do
  install -m 0755 "$werk/$programma" "$map/"
done
if [ -n "${GITHUB_PATH:-}" ]; then echo "$map" >>"$GITHUB_PATH"; fi
echo "ok: ${gevraagd[*]} in $map"
