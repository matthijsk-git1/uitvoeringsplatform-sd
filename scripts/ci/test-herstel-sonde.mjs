// Test de sonde van de herstelpod (scripts/cluster/herstel-sonde.mjs) zonder cluster, tegen poorten op 127.0.0.1:
// ze wacht begrensd op een doel dat dicht moet worden, maar meldt "open" als het open blijft, zodat de controle in
// controleer-afscherming.sh dan faalt (LES-0007: toets een veiligheidscontrole op wat hij moet weigeren). De sonde
// loopt zoals in de pod, met `node -e`. In pnpm controle; vereist node.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import net from 'node:net';
import { promisify } from 'node:util';

const sonde = readFileSync(new URL('../cluster/herstel-sonde.mjs', import.meta.url), 'utf8');
const voerUit = promisify(execFile);
// Korte tijden, zodat de test snel is: hoogstens anderhalve seconde wachten, een ronde per 100 ms.
const omgeving = { ...process.env, SONDE_MAX_MS: '1500', SONDE_TIMEOUT_MS: '300', SONDE_PAUZE_MS: '100' };

/** Een poort op 127.0.0.1 die luistert; `sluit` maakt hem dicht. */
async function openPoort() {
  const server = net.createServer((socket) => socket.destroy());
  await new Promise((klaar) => server.listen(0, '127.0.0.1', klaar));
  const { port } = server.address();
  return { doel: `127.0.0.1:${port}`, sluit: () => new Promise((klaar) => server.close(klaar)) };
}

/** Een poort waar niets luistert: even open geweest, nu dicht. */
async function dichtePoort() {
  const poort = await openPoort();
  await poort.sluit();
  return poort.doel;
}

async function draai(verwacht, doelen) {
  const { stdout } = await voerUit(process.execPath, ['-e', sonde, verwacht, ...doelen], { env: omgeving });
  return {
    uitkomst: /^sonde (.*)$/m.exec(stdout)?.[1],
    rondes: Number(/^rondes (\d+)$/m.exec(stdout)?.[1]),
  };
}

let fouten = 0;
function geval(naam, klopt, gekregen) {
  if (klopt) {
    console.log(`ok: ${naam}`);
  } else {
    console.log(`FOUT: ${naam} (kreeg ${JSON.stringify(gekregen)})`);
    fouten += 1;
  }
}

const open = await openPoort();
const blijftOpen = await openPoort();
const wordtDicht = await openPoort();
const dicht = await dichtePoort();

// 1. Alles is meteen zoals verwacht: één ronde.
let gekregen = await draai('open dicht', [open.doel, dicht]);
geval('meteen goed: één ronde', gekregen.uitkomst === 'open dicht' && gekregen.rondes === 1, gekregen);

// 2. Een doel dat dicht moet zijn, blijft open: de sonde meldt "open" na de wachttijd. De controle faalt dan.
gekregen = await draai('open dicht', [open.doel, blijftOpen.doel]);
geval(
  'blijft open: de sonde meldt open, na meer dan één ronde',
  gekregen.uitkomst === 'open open' && gekregen.rondes > 1,
  gekregen,
);

// 3. Een doel is eerst open en gaat binnen de wachttijd dicht, zoals het beleid van een verse pod: de sonde wacht erop.
setTimeout(() => void wordtDicht.sluit(), 400);
gekregen = await draai('open dicht', [open.doel, wordtDicht.doel]);
geval(
  'wordt dicht binnen de wachttijd: de sonde meldt dicht, na meer dan één ronde',
  gekregen.uitkomst === 'open dicht' && gekregen.rondes > 1,
  gekregen,
);

// 4. Een doel dat open moet zijn, is dicht: ook dat meldt de sonde zoals het is.
gekregen = await draai('open dicht', [dicht, dicht]);
geval('dicht waar open moet: de sonde meldt dicht', gekregen.uitkomst === 'dicht dicht', gekregen);

await open.sluit();
await blijftOpen.sluit();

if (fouten > 0) {
  console.log(`${fouten} geval(len) mislukt.`);
  process.exit(1);
}
console.log('ok: de sonde van de herstelpod wacht begrensd en meldt wat open blijft');
