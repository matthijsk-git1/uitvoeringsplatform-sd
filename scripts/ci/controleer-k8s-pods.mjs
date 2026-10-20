// Bewaakt dat elke pod in infra/k8s zonder service links draait (LES-0004). Anders zet Kubernetes
// per Service variabelen als BFF_PORT=tcp://... in de omgeving, en die botsen met onze eigen
// configuratie. Controleert de manifests zoals Flux ze uitrolt: elke overlay gerenderd met
// kubectl kustomize, dus met de patches (de policy-controller krijgt het via een patch,
// ADR-0023). Draait in pnpm controle; vereist kubectl.
// CONTROLE_ROOT: een andere map controleren (scripts/ci/test-controles.sh).
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const root = process.env.CONTROLE_ROOT
  ? pathToFileURL(`${process.env.CONTROLE_ROOT}/`)
  : new URL('../../', import.meta.url);
const metPod = new Set(['Deployment', 'StatefulSet', 'Job', 'CronJob', 'DaemonSet', 'Pod']);
const fouten = [];
let gecontroleerd = 0;

const overlays = readdirSync(new URL('infra/k8s/overlays/', root), { recursive: true })
  .filter((pad) => pad.endsWith('kustomization.yaml'))
  .map((pad) => `infra/k8s/overlays/${pad.replace(/\/?kustomization\.yaml$/, '')}`);

for (const overlay of overlays) {
  const gerenderd = execFileSync('kubectl', ['kustomize', '--load-restrictor', 'LoadRestrictionsNone', overlay], {
    cwd: root,
    encoding: 'utf8',
  });
  for (const document of gerenderd.split(/^---$/m)) {
    const soort = document.match(/^kind:\s*(\S+)/m)?.[1];
    if (soort === undefined || !metPod.has(soort)) continue;
    gecontroleerd += 1;
    const naam = document.match(/^metadata:\s*\n(?:\s+.*\n)*?\s+name:\s*(\S+)/m)?.[1] ?? '?';
    if (!/^\s+enableServiceLinks:\s*false\s*$/m.test(document)) {
      fouten.push(`${overlay}: ${soort} ${naam} zonder enableServiceLinks: false`);
    }
  }
}

if (gecontroleerd === 0) fouten.push('geen pods gevonden in infra/k8s/overlays');
if (fouten.length > 0) {
  for (const fout of fouten) console.log(`FOUT: ${fout}`);
  process.exit(1);
}
console.log(`ok: ${gecontroleerd} pods in ${overlays.length} overlays zonder service links`);
