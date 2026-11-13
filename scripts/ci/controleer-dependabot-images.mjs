// Bewaakt dat Dependabot een image van anderen overal tegelijk bijwerkt (LES-0013). Staat een image in
// infra/k8s en ook in een compose-bestand, dan moet .github/dependabot.yml beide mappen bijwerken in
// dezelfde multi-ecosystem-group: compose met `docker-compose`, de map van het manifest met `docker`.
// Anders komen er twee pull requests, en faalt elk op controleer-k8s-images.mjs tot de ander gemerged
// is. Die controle blijft het vangnet; deze voorkomt dat het gat weer ontstaat (ADR-0009, aanvulling
// 2026-11-13).
//
// Dependabot leest per map alleen de bestanden in die map zelf, en in een manifest alleen een veld
// `image` in een Kubernetes-resource. Een image in tekst (zoals een JSON-patch in een kustomization)
// ziet hij niet. Zo'n bestand staat hieronder in MET_DE_HAND, met de reden. Staat er in zo'n bestand
// geen image uit compose meer, dan faalt de controle: dan hoort het niet meer in de lijst.
//
// Leest dependabot.yml zonder YAML-bibliotheek (geen nieuwe dependency): alleen de vorm die Prettier
// schrijft, met de lijst `updates` op twee spaties en de sleutels van een item op vier.
// CONTROLE_ROOT: een andere map controleren (scripts/ci/test-controles.sh).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { imagesIn, naamVan as naam } from './images-van-anderen.mjs';

const MET_DE_HAND = new Map([
  [
    'infra/k8s/overlays/lokaal/beleid/kustomization.yaml',
    'socat staat in een JSON-patch als tekst; ophogen met de hand samen met infra/kind/sigstore (ADR-0023)',
  ],
]);

const root = process.env.CONTROLE_ROOT
  ? pathToFileURL(`${process.env.CONTROLE_ROOT}/`)
  : new URL('../../', import.meta.url);
const lees = (pad) => readFileSync(new URL(pad, root), 'utf8');
const yamlIn = (map) =>
  existsSync(new URL(map, root))
    ? readdirSync(new URL(map, root), { recursive: true })
        .filter((pad) => /\.ya?ml$/.test(pad))
        .map((pad) => `${map}${pad}`)
    : [];
const fouten = [];

// Een waarde zonder aanhalingstekens en zonder commentaar erachter.
const schoon = (waarde) =>
  waarde
    .replace(/\s+#.*$/, '')
    .trim()
    .replace(/^(['"])(.*)\1$/, '$2');
const lijstVan = (waarde) =>
  waarde
    .replace(/^\[|\]$/g, '')
    .split(',')
    .map(schoon)
    .filter(Boolean);

function leesDependabot() {
  const pad = '.github/dependabot.yml';
  if (!existsSync(new URL(pad, root))) {
    fouten.push(`${pad} ontbreekt`);
    return { updates: [], groepen: new Set() };
  }
  const updates = [];
  const groepen = new Set();
  let sectie = '';
  let item;
  let lijstSleutel;
  for (const regel of lees(pad).split('\n')) {
    if (/^\s*(#.*)?$/.test(regel)) continue;
    const top = regel.match(/^([\w-]+):/);
    if (top) {
      sectie = top[1];
      continue;
    }
    if (sectie === 'multi-ecosystem-groups') {
      const groep = regel.match(/^ {2}([\w-]+):/);
      if (groep) groepen.add(groep[1]);
      continue;
    }
    if (sectie !== 'updates') continue;
    const sleutel = regel.match(/^(?: {2}- | {4})([\w-]+):\s*(.*)$/);
    if (regel.startsWith('  - ')) {
      item = {};
      updates.push(item);
    }
    if (sleutel && item) {
      item[sleutel[1]] = sleutel[2].startsWith('[') ? lijstVan(sleutel[2]) : schoon(sleutel[2]);
      lijstSleutel = sleutel[2] === '' ? sleutel[1] : undefined;
      if (lijstSleutel) item[lijstSleutel] = [];
      continue;
    }
    const element = regel.match(/^ {6}- (.*)$/);
    if (element && item && lijstSleutel && Array.isArray(item[lijstSleutel]))
      item[lijstSleutel].push(schoon(element[1]));
  }
  return { updates, groepen };
}

// Een map in dependabot.yml: /infra/compose. `directories` mag globs hebben (* en **).
const alsRegex = (patroon) =>
  new RegExp(
    `^${patroon
      .replace(/\/+$/, '')
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\*\*/g, '\0')
      .replace(/\*/g, '[^/]*')
      .replace(/\0/g, '.*')}$`,
  );
const dekt = (item, map) =>
  [item.directory, ...(Array.isArray(item.directories) ? item.directories : [])]
    .filter((d) => typeof d === 'string' && d !== '')
    .some((d) => alsRegex(d).test(map));
const vind = (updates, ecosysteem, map) =>
  updates.find((item) => item['package-ecosystem'] === ecosysteem && dekt(item, map));

const { updates, groepen } = leesDependabot();

// Elke groep die een item noemt, bestaat; elk item in een groep heeft patterns (docs: verplicht).
for (const item of updates) {
  const groep = item['multi-ecosystem-group'];
  if (groep === undefined) continue;
  const waar = `${item['package-ecosystem']} ${item.directory ?? item.directories}`;
  if (!groepen.has(groep)) fouten.push(`dependabot.yml: ${waar}: multi-ecosystem-group ${groep} staat niet bovenaan`);
  if (!Array.isArray(item.patterns) || item.patterns.length === 0)
    fouten.push(`dependabot.yml: ${waar}: patterns ontbreekt (verplicht in een multi-ecosystem-group)`);
}

const composeBestanden = [
  'infra/compose/docker-compose.yml',
  ...yamlIn('infra/kind/').filter((pad) => /\/compose\.ya?ml$/.test(pad)),
].filter((pad) => existsSync(new URL(pad, root)));
const compose = new Map();
for (const bestand of composeBestanden) {
  for (const image of imagesIn(lees(bestand))) compose.set(naam(image), bestand);
}

let gedekt = 0;
const handGebruikt = new Set();
for (const bestand of yamlIn('infra/k8s/')) {
  for (const image of imagesIn(lees(bestand))) {
    const composeBestand = compose.get(naam(image));
    if (composeBestand === undefined) continue; // eigen images en de policy-controller
    if (MET_DE_HAND.has(bestand)) {
      handGebruikt.add(bestand);
      continue;
    }
    const mapK8s = `/${dirname(bestand)}`;
    const mapCompose = `/${dirname(composeBestand)}`;
    const k8s = vind(updates, 'docker', mapK8s);
    const viaCompose = vind(updates, 'docker-compose', mapCompose);
    const groep = k8s?.['multi-ecosystem-group'];
    if (groep === undefined || groep !== viaCompose?.['multi-ecosystem-group']) {
      fouten.push(
        `${bestand}: ${naam(image)} staat ook in ${composeBestand}, maar dependabot.yml werkt ${mapK8s} (docker) ` +
          `en ${mapCompose} (docker-compose) niet bij in dezelfde multi-ecosystem-group (LES-0013)`,
      );
      continue;
    }
    gedekt += 1;
  }
}

for (const [bestand, reden] of MET_DE_HAND) {
  if (handGebruikt.has(bestand)) console.log(`met de hand: ${bestand}: ${reden}`);
  else if (existsSync(new URL(bestand, root)))
    fouten.push(`${bestand} staat in MET_DE_HAND, maar heeft geen image uit compose meer`);
}
if (fouten.length > 0) {
  for (const fout of fouten) console.log(`FOUT: ${fout}`);
  process.exit(1);
}
console.log(`ok: ${gedekt} images in infra/k8s werkt Dependabot samen met compose bij`);
