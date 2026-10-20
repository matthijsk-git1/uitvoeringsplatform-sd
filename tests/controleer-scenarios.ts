// Elk scenario in de specificaties staat in scenarios.ts: uitgevoerd, of uitgesteld met reden
// (ADR-0016). Zo blijft er geen scenario stilletjes liggen. Draait in pnpm controle.
// CONTROLE_ROOT: een andere map controleren (scripts/ci/test-controles.sh).
import { readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const hier = process.env.CONTROLE_ROOT
  ? pathToFileURL(`${process.env.CONTROLE_ROOT}/tests/`)
  : new URL('./', import.meta.url);
const map = new URL('specificaties/', hier);

const inSpecificaties = readdirSync(map)
  .filter((naam) => naam.endsWith('.feature'))
  .flatMap((naam) =>
    [...readFileSync(new URL(naam, map), 'utf8').matchAll(/^\s*(?:Abstract )?Scenario:\s*(.+?)\s*$/gm)].map(
      (m) => m[1] ?? '',
    ),
  );

let lijsten: {
  UITGEVOERD: readonly string[];
  UITGESTELD: Readonly<Record<string, string>>;
  ALLEEN_VIA_DE_API: Readonly<Record<string, string>>;
};
try {
  lijsten = await import(new URL('scenarios.ts', hier).href);
} catch (fout) {
  console.log(`FOUT: tests/scenarios.ts ontbreekt of is ongeldig (${(fout as Error).message})`);
  process.exit(1);
}

const uitgevoerd = new Set(lijsten.UITGEVOERD);
const uitgesteld = lijsten.UITGESTELD;
const fouten: string[] = [];

for (const scenario of inSpecificaties) {
  if (!uitgevoerd.has(scenario) && !(scenario in uitgesteld)) {
    fouten.push(`scenario staat niet in scenarios.ts: "${scenario}"`);
  }
}
for (const [scenario, reden] of Object.entries(uitgesteld)) {
  if (!reden.trim()) fouten.push(`uitgesteld scenario zonder reden: "${scenario}"`);
  if (uitgevoerd.has(scenario)) fouten.push(`scenario staat in beide lijsten: "${scenario}"`);
}
// Alleen via de API: altijd uitgevoerd, altijd met reden (aanvulling op ADR-0006).
for (const [scenario, reden] of Object.entries(lijsten.ALLEEN_VIA_DE_API)) {
  if (!reden.trim()) fouten.push(`scenario alleen via de API zonder reden: "${scenario}"`);
  if (!uitgevoerd.has(scenario)) fouten.push(`scenario alleen via de API staat niet bij uitgevoerd: "${scenario}"`);
}
for (const scenario of [...uitgevoerd, ...Object.keys(uitgesteld)]) {
  if (!inSpecificaties.includes(scenario))
    fouten.push(`scenarios.ts noemt een scenario dat niet bestaat: "${scenario}"`);
}

if (fouten.length > 0) {
  for (const fout of fouten) console.log(`FOUT: ${fout}`);
  process.exit(1);
}
console.log(`ok: ${uitgevoerd.size} scenario's uitgevoerd, ${Object.keys(uitgesteld).length} uitgesteld`);
for (const [scenario, reden] of Object.entries(uitgesteld)) console.log(`  uitgesteld: "${scenario}" (${reden})`);
const alleenApi = Object.keys(lijsten.ALLEEN_VIA_DE_API).length;
if (alleenApi > 0) console.log(`  waarvan ${alleenApi} alleen via de API (de browserrun slaat ze over)`);
