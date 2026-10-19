// Bewaakt dat elke pod in infra/k8s zonder service links draait (LES-0004). Anders zet Kubernetes
// per Service variabelen als BFF_PORT=tcp://... in de omgeving, en die botsen met onze eigen
// configuratie. Draait in pnpm controle.
import { readdirSync, readFileSync } from 'node:fs';

const map = new URL('../../infra/k8s/base/', import.meta.url);
const metPod = new Set(['Deployment', 'StatefulSet', 'Job', 'CronJob', 'DaemonSet', 'Pod']);
const fouten = [];
let gecontroleerd = 0;

// Ook in de submappen (basis en platform, ADR-0023).
for (const bestand of readdirSync(map, { recursive: true }).filter((b) => b.endsWith('.yaml'))) {
  for (const document of readFileSync(new URL(bestand, map), 'utf8').split(/^---$/m)) {
    const soort = document.match(/^kind:\s*(\S+)/m)?.[1];
    if (soort === undefined || !metPod.has(soort)) continue;
    gecontroleerd += 1;
    const naam = document.match(/^metadata:\s*\n\s+name:\s*(\S+)/m)?.[1] ?? '?';
    if (!/^\s+enableServiceLinks:\s*false\s*$/m.test(document)) {
      fouten.push(`${bestand}: ${soort} ${naam} zonder enableServiceLinks: false`);
    }
  }
}

if (gecontroleerd === 0) fouten.push('geen pods gevonden in infra/k8s/base');
if (fouten.length > 0) {
  for (const fout of fouten) console.log(`FOUT: ${fout}`);
  process.exit(1);
}
console.log(`ok: ${gecontroleerd} pods in infra/k8s zonder service links`);
