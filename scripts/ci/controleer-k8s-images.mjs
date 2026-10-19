// Bewaakt dat postgres en Keycloak in infra/k8s hetzelfde image (tag plus digest) gebruiken als in
// compose. Dependabot werkt alleen compose bij; zonder deze controle blijft het cluster stil op
// een oud image staan (ADR-0021). Draait in pnpm controle.
import { readdirSync, readFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const imagesIn = (tekst) => [...tekst.matchAll(/^\s*image:\s*(\S+)/gm)].map((m) => m[1]);
const naam = (image) => image.split(/[:@]/)[0];

const compose = new Map(
  imagesIn(readFileSync(new URL('infra/compose/docker-compose.yml', root), 'utf8')).map((i) => [naam(i), i]),
);
const k8sMap = new URL('infra/k8s/base/', root);
const fouten = [];
let gecontroleerd = 0;

// Ook in de submappen (basis en platform, ADR-0023).
for (const bestand of readdirSync(k8sMap, { recursive: true }).filter((b) => b.endsWith('.yaml'))) {
  for (const image of imagesIn(readFileSync(new URL(bestand, k8sMap), 'utf8'))) {
    const verwacht = compose.get(naam(image));
    if (verwacht === undefined) continue; // eigen images (uitvoeringsplatform/*) staan niet in compose
    gecontroleerd += 1;
    if (image !== verwacht) fouten.push(`${bestand}: ${image} wijkt af van compose (${verwacht})`);
  }
}

if (gecontroleerd === 0) fouten.push('geen images uit compose gevonden in infra/k8s/base');
if (fouten.length > 0) {
  for (const fout of fouten) console.log(`FOUT: ${fout}`);
  process.exit(1);
}
console.log(`ok: ${gecontroleerd} images in infra/k8s gelijk aan compose`);
