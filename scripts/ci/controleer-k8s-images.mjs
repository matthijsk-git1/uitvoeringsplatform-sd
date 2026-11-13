// Bewaakt dat een image in infra/k8s precies hetzelfde is (tag plus digest) als in de
// compose-bestanden: infra/compose (postgres, Keycloak) en infra/kind/* (registry, Fulcio, TSA,
// socat). Dependabot werkt infra/compose en infra/k8s/base/basis samen bij, in één groep
// (controleer-dependabot-images.mjs, LES-0013); de rest van infra/k8s niet. Zonder deze controle
// blijft het cluster stil op een oud image staan (ADR-0021, ADR-0023). Ook twee compose-bestanden
// met hetzelfde image in een andere versie zijn een fout. Draait in pnpm controle.
// CONTROLE_ROOT: een andere map controleren (scripts/ci/test-controles.sh).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
// Zelfde herkenning van images als de scan van de images van anderen (ADR-0022).
import { imagesIn, naamVan as naam } from './images-van-anderen.mjs';

const root = process.env.CONTROLE_ROOT
  ? pathToFileURL(`${process.env.CONTROLE_ROOT}/`)
  : new URL('../../', import.meta.url);
const yamlIn = (map) =>
  existsSync(new URL(map, root))
    ? readdirSync(new URL(map, root), { recursive: true })
        .filter((pad) => /\.ya?ml$/.test(pad))
        .map((pad) => `${map}${pad}`)
    : [];

const composeBestanden = [
  'infra/compose/docker-compose.yml',
  ...yamlIn('infra/kind/').filter((pad) => /\/compose\.ya?ml$/.test(pad)),
].filter((pad) => existsSync(new URL(pad, root)));
const fouten = [];
const compose = new Map();
for (const bestand of composeBestanden) {
  for (const image of imagesIn(readFileSync(new URL(bestand, root), 'utf8'))) {
    const eerder = compose.get(naam(image));
    if (eerder && eerder.image !== image) {
      fouten.push(`${bestand}: ${image} wijkt af van ${eerder.bestand} (${eerder.image})`);
    }
    compose.set(naam(image), { image, bestand });
  }
}

let gecontroleerd = 0;
for (const bestand of yamlIn('infra/k8s/')) {
  for (const image of imagesIn(readFileSync(new URL(bestand, root), 'utf8'))) {
    const verwacht = compose.get(naam(image));
    if (verwacht === undefined) continue; // eigen images en de policy-controller staan niet in compose
    gecontroleerd += 1;
    if (image !== verwacht.image)
      fouten.push(`${bestand}: ${image} wijkt af van ${verwacht.bestand} (${verwacht.image})`);
  }
}

if (gecontroleerd === 0) fouten.push('geen images uit compose gevonden in infra/k8s');
if (fouten.length > 0) {
  for (const fout of fouten) console.log(`FOUT: ${fout}`);
  process.exit(1);
}
console.log(`ok: ${gecontroleerd} images in infra/k8s gelijk aan ${composeBestanden.length} compose-bestanden`);
