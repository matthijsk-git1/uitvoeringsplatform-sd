// Elk scenario in de specificaties staat in scenarios.ts: uitgevoerd, of uitgesteld met reden
// (ADR-0016). Zo blijft er geen scenario stilletjes liggen. Draait in pnpm controle.
// CONTROLE_ROOT: een andere map controleren (scripts/ci/test-controles.sh).
import { readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const hier = process.env.CONTROLE_ROOT
  ? pathToFileURL(`${process.env.CONTROLE_ROOT}/tests/`)
  : new URL('./', import.meta.url);
const map = new URL('specificaties/', hier);

const perSpecificatie = new Map(
  readdirSync(map)
    .filter((naam) => naam.endsWith('.feature'))
    .sort()
    .map((naam): [string, string[]] => [
      naam,
      [...readFileSync(new URL(naam, map), 'utf8').matchAll(/^\s*(?:Abstract )?Scenario:\s*(.+?)\s*$/gm)].map(
        (m) => m[1] ?? '',
      ),
    ]),
);
const inSpecificaties = [...perSpecificatie.values()].flat();
// Hoeveel scenario's een specificatie hoogstens in de selectie voor het cluster heeft: anders groeit de selectie
// ongemerkt terug naar alles (ADR-0021, aanvulling 2026-12-12).
const HOOGSTENS_IN_HET_CLUSTER = 2;

let lijsten: {
  UITGEVOERD: readonly string[];
  UITGESTELD: Readonly<Record<string, string>>;
  ALLEEN_VIA_DE_API: Readonly<Record<string, string>>;
  IN_HET_CLUSTER: readonly string[];
};
try {
  lijsten = await import(new URL('scenarios.ts', hier).href);
} catch (fout) {
  console.log(`FOUT: tests/scenarios.ts ontbreekt of is ongeldig (${(fout as Error).message})`);
  process.exit(1);
}
if (!Array.isArray(lijsten.IN_HET_CLUSTER)) {
  console.log('FOUT: tests/scenarios.ts heeft geen lijst IN_HET_CLUSTER');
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

// De selectie voor het cluster (ADR-0006 en ADR-0021, aanvullingen 2026-12-12): alleen scenario's die via de browser
// lopen, en per specificatie met zo'n scenario minstens een en hoogstens twee.
const viaDeBrowser = (scenario: string) => uitgevoerd.has(scenario) && !(scenario in lijsten.ALLEEN_VIA_DE_API);
const inHetCluster = new Set(lijsten.IN_HET_CLUSTER);
if (inHetCluster.size !== lijsten.IN_HET_CLUSTER.length) {
  for (const scenario of inHetCluster) {
    if (lijsten.IN_HET_CLUSTER.filter((naam) => naam === scenario).length > 1)
      fouten.push(`scenario staat dubbel in IN_HET_CLUSTER: "${scenario}"`);
  }
}
for (const scenario of inHetCluster) {
  if (!inSpecificaties.includes(scenario))
    fouten.push(`IN_HET_CLUSTER noemt een scenario dat niet bestaat: "${scenario}"`);
  else if (!uitgevoerd.has(scenario))
    fouten.push(`scenario in IN_HET_CLUSTER staat niet bij uitgevoerd: "${scenario}"`);
  else if (scenario in lijsten.ALLEEN_VIA_DE_API)
    fouten.push(`scenario in IN_HET_CLUSTER loopt alleen via de API en draait dus nooit in het cluster: "${scenario}"`);
}
for (const [specificatie, scenarios] of perSpecificatie) {
  const gekozen = scenarios.filter((scenario) => inHetCluster.has(scenario) && viaDeBrowser(scenario));
  if (scenarios.some(viaDeBrowser) && gekozen.length === 0)
    fouten.push(`${specificatie} heeft geen scenario in IN_HET_CLUSTER: kies er een dat via de browser loopt`);
  if (gekozen.length > HOOGSTENS_IN_HET_CLUSTER)
    fouten.push(
      `${specificatie} heeft ${gekozen.length} scenario's in IN_HET_CLUSTER, hoogstens ${HOOGSTENS_IN_HET_CLUSTER}`,
    );
}

if (fouten.length > 0) {
  for (const fout of fouten) console.log(`FOUT: ${fout}`);
  process.exit(1);
}
console.log(`ok: ${uitgevoerd.size} scenario's uitgevoerd, ${Object.keys(uitgesteld).length} uitgesteld`);
for (const [scenario, reden] of Object.entries(uitgesteld)) console.log(`  uitgesteld: "${scenario}" (${reden})`);
const alleenApi = Object.keys(lijsten.ALLEEN_VIA_DE_API).length;
if (alleenApi > 0) console.log(`  waarvan ${alleenApi} alleen via de API (de browserrun slaat ze over)`);
console.log(
  `  in het cluster op een pull request: ${inHetCluster.size} van de ${uitgevoerd.size - alleenApi} via de browser`,
);
