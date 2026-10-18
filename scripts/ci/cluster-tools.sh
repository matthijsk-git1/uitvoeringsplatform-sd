#!/bin/bash
# Installeert kind, flux, cosign en kubectl voor de job cluster, als release-binary met een
# vaste checksum (ADR-0021). Alleen Linux amd64 (de runner). Lokaal: Homebrew, zie ADR-0021.
# Gebruik: bash scripts/ci/cluster-tools.sh MAP; zet MAP ook in GITHUB_PATH als dat bestaat.
# Ophogen: versie en checksum samen, de checksum uit het checksumbestand van de release.
set -euo pipefail

map="${1:?gebruik: cluster-tools.sh MAP}"
mkdir -p "$map"
werk="$(mktemp -d)"
trap 'rm -rf "$werk"' EXIT

haal() { # url, sha256, bestand
  curl -fsSL --connect-timeout 10 --max-time 300 --retry 3 -o "$werk/$3" "$1"
  echo "$2  $werk/$3" | sha256sum -c --quiet - || { echo "FOUT: checksum van $3 klopt niet" >&2; exit 1; }
}

haal https://github.com/kubernetes-sigs/kind/releases/download/v0.33.0/kind-linux-amd64 \
  aee6151561422756b764a4ae28e7f44cda5af5a9eead3cc9985112b1de8d8e0d kind
haal https://github.com/fluxcd/flux2/releases/download/v2.9.6/flux_2.9.6_linux_amd64.tar.gz \
  b4d22673e9246cbd628881f1a9ef3b090085dced291e42d804555cee8e8d42c5 flux.tar.gz
haal https://github.com/sigstore/cosign/releases/download/v3.1.3/cosign-linux-amd64 \
  4629c757b7618056f8ddd7e2625ae9fdd94c0372a65049520bc7d9df9efc7f71 cosign
# Zelfde minor als het cluster (Kubernetes 1.37, infra/kind/cluster.yaml).
haal https://dl.k8s.io/release/v1.37.1/bin/linux/amd64/kubectl \
  65691ff77eb6fa44c908b77a1082c9f092c3b9733b5cefabec0d1104890e21a8 kubectl

tar -xzf "$werk/flux.tar.gz" -C "$werk" flux
install -m 0755 "$werk/kind" "$werk/flux" "$werk/cosign" "$werk/kubectl" "$map/"
if [ -n "${GITHUB_PATH:-}" ]; then echo "$map" >>"$GITHUB_PATH"; fi
echo "ok: kind, flux, cosign en kubectl in $map"
