#!/bin/bash
# Maakt infra/k8s/base/beleid/policy-controller.yaml opnieuw uit de Helm-chart van de Sigstore
# policy-controller (ADR-0023). Flux draait hier zonder helm-controller, dus de manifests staan
# vast in de repository; Dependabot kent ze niet. Bijwerken: versies en checksums hieronder
# ophogen, dit script draaien en de diff nakijken.
#
# Wat dit script doet:
#   - de chart downloaden en tegen de checksum controleren;
#   - renderen met helm in een container, met Pod Security restricted op podniveau;
#   - de Helm-hooks weglaten (een opruimjob met een image op tag, die met Flux meteen zou draaien);
#   - de controller geen secrets laten lezen: dat is alleen voor pull secrets, en die gebruikt het
#     platform niet (zo staat het ook in de chart).
# Wat Trivy (job kwetsbaarheden) in dit bestand ziet, moet dus al kloppen. De overige aanpassingen
# (service links, instellingen) staan als patch in infra/k8s/base/beleid/kustomization.yaml.
# Vereist Docker, curl en node.
set -euo pipefail
cd "$(dirname "$0")/../.."

CHART_VERSIE=0.10.8
CHART_SHA256=71ecc9f1168dd7ad04b2f7456c2d492b5ca3e09a31883bb71f6369213ceeb814
# policy-controller v0.15.1; de chart noemt zelf v0.13.1.
IMAGE_DIGEST=sha256:0492bb264fb1d9bdc8e3f343ef542cc85b7dd7c7fd8d9524b453c2bd31a1d128
# alpine/helm 3.19.0
HELM=alpine/helm@sha256:aef9b56f64e866207d9591d0abd8f6d767b36aadd12edf68f8a719716d9d29c9
UIT=infra/k8s/base/beleid/policy-controller.yaml

tmp="${TMPDIR:-/tmp}"
werk=$(mktemp -d "${tmp%/}/policy-controller.XXXXXX")
trap 'rm -rf "$werk"' EXIT

curl -sSfL --connect-timeout 10 --max-time 60 -o "$werk/chart.tgz" \
  "https://github.com/sigstore/helm-charts/releases/download/policy-controller-$CHART_VERSIE/policy-controller-$CHART_VERSIE.tgz"
echo "$CHART_SHA256  $werk/chart.tgz" | shasum -a 256 -c - >/dev/null || { echo "FOUT: checksum van de chart klopt niet" >&2; exit 1; }

docker run --rm -v "$werk:/werk" "$HELM" template policy-controller /werk/chart.tgz \
  --namespace cosign-system \
  --set "webhook.image.version=$IMAGE_DIGEST" \
  --set-string 'webhook.extraArgs.disable-tuf=true' \
  --set webhook.securityContext.enabled=true \
  --set webhook.securityContext.runAsNonRoot=true \
  --set webhook.securityContext.runAsUser=65532 \
  --set webhook.securityContext.runAsGroup=65532 \
  --set webhook.securityContext.seccompProfile.type=RuntimeDefault >"$werk/gerenderd.yaml"

node - "$werk/gerenderd.yaml" "$UIT" "$CHART_VERSIE" <<'JS'
const { readFileSync, writeFileSync } = require('node:fs');
const [bron, doel, versie] = process.argv.slice(2);
const documenten = readFileSync(bron, 'utf8')
  .split(/^---\s*$/m)
  .map((d) => d.trim())
  .filter((d) => d.length > 0 && !d.split('\n').every((r) => r.startsWith('#')));
const geenPullSecrets = (d) => {
  const oud = 'resources: ["serviceaccounts", "secrets"]';
  if (!d.includes(oud)) return d;
  return d.replace(oud, 'resources: ["serviceaccounts"]');
};
const zonderHooks = documenten.filter((d) => !d.includes('helm.sh/hook')).map(geenPullSecrets);
if (!zonderHooks.some((d) => d.includes('resources: ["serviceaccounts"]'))) {
  console.error('FOUT: de regel voor pull secrets staat niet meer in de chart; nakijken');
  process.exit(1);
}
const kop = [
  `# Gegenereerd door scripts/cluster/maak-policy-controller.sh uit chart policy-controller ${versie}`,
  '# (ADR-0023). Niet met de hand aanpassen: aanpassingen als patch in kustomization.yaml.',
];
writeFileSync(doel, `${kop.join('\n')}\n---\n${zonderHooks.join('\n---\n')}\n`);
console.log(`ok: ${zonderHooks.length} documenten (${documenten.length - zonderHooks.length} Helm-hooks weggelaten) in ${doel}`);
JS
