#!/bin/bash
# Controleert de handtekening van het image van de objectopslag (SeaweedFS) uit infra/k8s/base/basis,
# tegen de publieke Sigstore (ADR-0030 punt 4; ADR-0023, aanvulling 2026-11-13). Het image moet keyless
# ondertekend zijn door de release-workflow van seaweedfs/seaweedfs, op precies de tag uit het manifest,
# met de uitgever van GitHub Actions. Een andere identiteit, een andere tag of een andere uitgever:
# geweigerd.
#
# Draait in de job images-van-anderen van ci.yml, op een pull request die een image van anderen wijzigt
# (en met de hand, in de workflow images-van-anderen). Dus op het moment dat het image verandert; cluster:op vertrouwt daarna de digest.
# Lokaal: bash scripts/ci/images-van-anderen-handtekening.sh, of CONTROLEER_SEAWEEDFS=ja pnpm cluster:op.
#
# Dit is een verbinding naar buiten: cosign haalt de trusted root via TUF en zoekt in de openbare
# transparantielog. Er gaan geen gegevens van ons mee, alleen de naam van het image.
#
# Vereist node en cosign v3.1.3 (in CI uit scripts/ci/cluster-tools.sh, zelfde checksum).
# CONTROLE_ROOT: een andere map lezen (scripts/ci/test-images-van-anderen-handtekening.sh).
set -euo pipefail
cd "$(dirname "$0")/../.."

UITGEVER=https://token.actions.githubusercontent.com
WORKFLOW=https://github.com/seaweedfs/seaweedfs/.github/workflows/container_release_unified.yml

fout() { echo "FOUT: $1" >&2; exit 1; }

command -v cosign >/dev/null || fout "cosign v3.1.3 vereist (ADR-0022)"
cosign version 2>/dev/null | grep -q 'GitVersion: *v3\.1\.3$' || fout "cosign v3.1.3 vereist (ADR-0022)"

# Dezelfde lijst als de scan: uit de manifests, op tag plus digest.
lijst=$(node scripts/ci/images-van-anderen.mjs lijst) || fout "de lijst van images van anderen"
image=$(awk -F '\t' '$1 == "seaweedfs" { print $2 }' <<<"$lijst")
[ -n "$image" ] || fout "geen image van SeaweedFS in infra/k8s/base/basis"
[ "$(wc -l <<<"$image")" -eq 1 ] || fout "meer dan één image van SeaweedFS"

# Tag en digest uit het image; allebei verplicht.
naam_tag=${image%@*}
digest=${image#*@}
[ "$naam_tag" != "$image" ] || fout "$image: zonder digest"
[[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]] || fout "$image: geen geldige digest"
tag=${naam_tag##*/}
[[ "$tag" == *:* ]] || fout "$image: zonder tag"
tag=${tag##*:}
# De tag komt in de identiteit; alleen gewone tekens, zodat hij niets anders kan betekenen.
[[ "$tag" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]] || fout "$image: tag met vreemde tekens"
[ "$tag" != latest ] || fout "$image: tag latest heeft geen release"

identiteit="$WORKFLOW@refs/tags/$tag"
uit=$(mktemp "${TMPDIR:-/tmp}/handtekening.XXXXXX")
trap 'rm -f "$uit"' EXIT

# Precies die identiteit (geen regexp), op de digest.
echo "== $image: handtekening van $identiteit"
if ! cosign verify "$image" --certificate-oidc-issuer "$UITGEVER" --certificate-identity "$identiteit" \
  >"$uit" 2>&1; then
  sed 's/^/    /' "$uit" >&2
  # Ook een storing bij Sigstore komt hier: dan is de handtekening niet bevestigd, dus geen groen.
  fout "handtekening van $image niet bevestigd (verwacht $identiteit, uitgever $UITGEVER); zie hierboven"
fi
echo "ok: $image ondertekend door seaweedfs/seaweedfs op refs/tags/$tag"
