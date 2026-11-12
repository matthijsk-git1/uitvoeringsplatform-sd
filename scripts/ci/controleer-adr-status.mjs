// Bewaakt dat de tabel in docs/adr/README.md dezelfde status noemt als de regel "- Status:" in elk
// ADR-bestand. Ook een ADR-bestand zonder rij en een rij zonder bestand zijn een fout. Zonder deze
// controle bleef ADR-0023 in de tabel op "voorgesteld" staan terwijl hij al besloten was (#99).
// Draait in pnpm controle.
// CONTROLE_ROOT: een andere map controleren (scripts/ci/test-controles.sh).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const root = process.env.CONTROLE_ROOT
  ? pathToFileURL(`${process.env.CONTROLE_ROOT}/`)
  : new URL('../../', import.meta.url);
const map = 'docs/adr/';
const readme = `${map}README.md`;
const fouten = [];

// Een ADR-bestand: vier cijfers, een streepje en een naam. Het sjabloon (0000) hoort niet in de tabel.
const adrBestanden = readdirSync(new URL(map, root))
  .filter((naam) => /^\d{4}-.+\.md$/.test(naam) && !naam.startsWith('0000-'))
  .sort();

// Een rij in de tabel: | [NNNN](bestand.md) | onderwerp | status |
const rijen = new Map();
for (const regel of readFileSync(new URL(readme, root), 'utf8').split('\n')) {
  const rij = regel.match(/^\|\s*\[(\d{4})\]\(([^)]+)\)\s*\|.*\|\s*([^|]*?)\s*\|\s*$/);
  if (rij === null) continue;
  const [, nummer, bestand, status] = rij;
  if (rijen.has(bestand)) fouten.push(`${readme}: ${bestand} staat twee keer in de tabel`);
  if (!bestand.startsWith(`${nummer}-`)) fouten.push(`${readme}: rij ${nummer} linkt naar ${bestand}`);
  rijen.set(bestand, status);
}

for (const [bestand, status] of rijen) {
  if (!existsSync(new URL(`${map}${bestand}`, root))) {
    fouten.push(`${readme}: rij voor ${bestand}, maar dat bestand bestaat niet`);
    continue;
  }
  const regel = readFileSync(new URL(`${map}${bestand}`, root), 'utf8').match(/^- Status:\s*(.*?)\s*$/m);
  if (regel === null) {
    fouten.push(`${map}${bestand}: geen regel "- Status:"`);
  } else if (regel[1] !== status) {
    fouten.push(`${map}${bestand}: status "${regel[1]}", maar ${readme} zegt "${status}"`);
  }
}
for (const bestand of adrBestanden) {
  if (!rijen.has(bestand)) fouten.push(`${map}${bestand}: staat niet in de tabel van ${readme}`);
}

if (rijen.size === 0) fouten.push(`geen ADR-rijen gevonden in ${readme}`);
if (fouten.length > 0) {
  for (const fout of fouten) console.log(`FOUT: ${fout}`);
  process.exit(1);
}
console.log(`ok: ${rijen.size} ADR's, de status in ${readme} gelijk aan het bestand`);
