#!/bin/bash
# Test scripts/ci/images-van-anderen-handtekening.sh vooral op wat het moet weigeren (LES-0007): een
# andere identiteit, een andere tag, een andere uitgever, een storing, en een image dat niet past. Een
# nep-cosign voorin de PATH speelt de publieke Sigstore na: hij kent één handtekening (identiteit en
# uitgever in het certificaat, en de digest) en zegt alleen ja als het script precies die vraagt. Het
# manifest komt uit een synthetische map via CONTROLE_ROOT. Dat op.sh de controle standaard niet meer
# doet, toetst scripts/ci/test-cluster-op.sh. Vereist bash en node; geen netwerk.
set -euo pipefail
cd "$(dirname "$0")/../.."
repo=$(pwd)
command -v node >/dev/null || { echo "FOUT: node vereist" >&2; exit 1; }

tmp="${TMPDIR:-/tmp}"
werk=$(mktemp -d "${tmp%/}/handtekening.XXXXXX")
trap 'rm -rf "$werk"' EXIT
mkdir -p "$werk/bin"
fouten=0

WORKFLOW=https://github.com/seaweedfs/seaweedfs/.github/workflows/container_release_unified.yml
GITHUB=https://token.actions.githubusercontent.com
DIGEST=sha256:57877e32bb90073b37dc109b438ba66e84fd5ed9ced5f5c04f56444ef243ce59

# Nep-cosign. De handtekening: NEP_IDENTITEIT, NEP_UITGEVER en NEP_DIGEST. Elke aanroep komt in
# $NEP_LOG. Een regexp voor de identiteit of uitgever weigert hij: het script moet precies vragen.
cat >"$werk/bin/cosign" <<'EOF'
#!/bin/bash
echo "$*" >>"$NEP_LOG"
if [ "$1" = version ]; then echo "GitVersion:    ${NEP_VERSIE:-v3.1.3}"; exit 0; fi
[ "$1" = verify ] || exit 1
shift
ref= identiteit= uitgever=
while [ $# -gt 0 ]; do
  case "$1" in
    --certificate-identity) identiteit=$2; shift 2 ;;
    --certificate-oidc-issuer) uitgever=$2; shift 2 ;;
    --certificate-identity-regexp* | --certificate-oidc-issuer-regexp*) echo "Error: regexp" >&2; exit 1 ;;
    -*) echo "Error: onbekende optie $1" >&2; exit 1 ;;
    *) ref=$1; shift ;;
  esac
done
if [ -n "${NEP_STORING:-}" ]; then echo "Error: getting rekor public keys: Forbidden" >&2; exit 1; fi
if [[ "$ref" != *"@$NEP_DIGEST" ]]; then echo "Error: no signatures found for $ref" >&2; exit 1; fi
if [ "$identiteit" != "$NEP_IDENTITEIT" ] || [ "$uitgever" != "$NEP_UITGEVER" ]; then
  echo "Error: no matching signatures: none of the expected identities matched" >&2
  exit 1
fi
echo '[{"critical":{}}]'
EOF
chmod +x "$werk/bin/cosign"

map=
manifest() { # image (leeg: geen SeaweedFS), in een verse map
  map=$(mktemp -d "$werk/geval.XXXXXX")
  mkdir -p "$map/infra/k8s/base/basis"
  printf 'spec:\n  containers:\n    - name: postgres\n      image: postgres:18.7@sha256:%s\n' \
    "$(printf 'a%.0s' $(seq 64))" >"$map/infra/k8s/base/basis/postgres.yaml"
  if [ -n "$1" ]; then
    printf 'spec:\n  containers:\n    - name: s3\n      image: %s\n' "$1" >"$map/infra/k8s/base/basis/objectopslag.yaml"
  fi
}
# omschrijving, verwacht (ok|fout), tekst in de uitvoer (of leeg), cosign verify aangeroepen (ja|nee),
# daarna NAAM=waarde voor de nep (de handtekening).
geval() {
  local omschrijving="$1" verwacht="$2" melding="$3" aangeroepen="$4" uitkomst=fout uit
  shift 4
  : >"$werk/log"
  if uit=$(cd "$repo" && env NEP_IDENTITEIT="$WORKFLOW@refs/tags/4.52" NEP_UITGEVER="$GITHUB" NEP_DIGEST="$DIGEST" \
    "$@" NEP_LOG="$werk/log" PATH="$werk/bin:$PATH" CONTROLE_ROOT="$map" \
    bash scripts/ci/images-van-anderen-handtekening.sh 2>&1); then uitkomst=ok; fi
  local verify=nee
  if grep -q '^verify ' "$werk/log"; then verify=ja; fi
  if [ "$uitkomst" != "$verwacht" ]; then
    echo "FOUT: $omschrijving: $uitkomst, verwacht $verwacht"
  elif [ -n "$melding" ] && ! grep -qF -- "$melding" <<<"$uit"; then
    echo "FOUT: $omschrijving: melding mist \"$melding\""
  elif [ "$verify" != "$aangeroepen" ]; then
    echo "FOUT: $omschrijving: cosign verify aangeroepen: $verify, verwacht $aangeroepen"
  else
    echo "ok: $omschrijving: $uitkomst"
    return 0
  fi
  echo "$uit" | sed 's/^/    /'
  fouten=$((fouten + 1))
}

echo "== Handtekening van SeaweedFS (ADR-0023, aanvulling 2026-11-13)"
manifest "chrislusf/seaweedfs:4.52@$DIGEST"
geval "ondertekend door de release-workflow op de tag" ok "ok: chrislusf/seaweedfs:4.52@$DIGEST" ja
if ! grep -qF "verify chrislusf/seaweedfs:4.52@$DIGEST " "$werk/log"; then
  echo "FOUT: cosign verify kreeg niet het image op de digest"; sed 's/^/    /' "$werk/log"; fouten=$((fouten + 1))
fi

# Wat geweigerd moet worden: de handtekening is van iemand of iets anders.
geval "een andere repository" fout "niet bevestigd" ja \
  NEP_IDENTITEIT="https://github.com/aanvaller/seaweedfs/.github/workflows/container_release_unified.yml@refs/tags/4.52"
geval "een andere workflow in seaweedfs/seaweedfs" fout "niet bevestigd" ja \
  NEP_IDENTITEIT="https://github.com/seaweedfs/seaweedfs/.github/workflows/test.yml@refs/tags/4.52"
geval "een andere tag (4.51 ondertekend, 4.52 in het manifest)" fout "niet bevestigd" ja \
  NEP_IDENTITEIT="$WORKFLOW@refs/tags/4.51"
geval "een branch in plaats van de tag" fout "niet bevestigd" ja NEP_IDENTITEIT="$WORKFLOW@refs/heads/master"
geval "een andere uitgever" fout "niet bevestigd" ja NEP_UITGEVER="https://accounts.google.com"
geval "een andere digest ondertekend" fout "niet bevestigd" ja NEP_DIGEST="sha256:$(printf 'b%.0s' $(seq 64))"
geval "een storing bij Sigstore: niet groen" fout "niet bevestigd" ja NEP_STORING=ja
geval "een andere versie van cosign" fout "cosign v3.1.3 vereist" nee NEP_VERSIE=v3.0.2

# Wat geweigerd moet worden voordat cosign iets vraagt: het image zelf past niet.
manifest "chrislusf/seaweedfs:4.51@$DIGEST"
geval "een andere tag in het manifest dan ondertekend" fout "niet bevestigd" ja
manifest "chrislusf/seaweedfs@$DIGEST"
geval "image zonder tag" fout "zonder tag" nee
manifest "chrislusf/seaweedfs:latest@$DIGEST"
geval "tag latest" fout "tag latest" nee
manifest 'chrislusf/seaweedfs:4.5*@'"$DIGEST"
geval "tag met vreemde tekens" fout "vreemde tekens" nee
manifest "chrislusf/seaweedfs:4.52@sha256:abc"
geval "geen geldige digest" fout "geen geldige digest" nee
manifest "chrislusf/seaweedfs:4.52"
geval "image zonder digest" fout "zonder digest" nee
manifest ""
geval "geen SeaweedFS in base/basis" fout "geen image van SeaweedFS" nee

if [ "$fouten" -gt 0 ]; then echo "$fouten geval(len) mislukt."; exit 1; fi
echo "Handtekening van SeaweedFS: alle gevallen goed."
