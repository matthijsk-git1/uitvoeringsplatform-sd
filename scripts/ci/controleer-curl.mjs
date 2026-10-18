// Bewaakt dat elke curl met --retry in scripts/ ook --max-time heeft (LES-0005). Zonder grens per
// poging kan elke poging minuten hangen, en dertig pogingen samen meer dan een uur. Draait in
// pnpm controle.
import { readdirSync, readFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const fouten = [];
let gecontroleerd = 0;

for (const bestand of readdirSync(new URL('scripts/', root), { recursive: true })) {
  if (!String(bestand).endsWith('.sh')) continue;
  const pad = `scripts/${bestand}`;
  // Regels met een backslash aan het eind horen bij de volgende: één commando per regel.
  const regels = readFileSync(new URL(pad, root), 'utf8').replace(/\\\n/g, ' ').split('\n');
  regels.forEach((regel, index) => {
    if (regel.trimStart().startsWith('#') || !/\bcurl\b/.test(regel) || !regel.includes('--retry')) return;
    gecontroleerd += 1;
    if (!regel.includes('--max-time'))
      fouten.push(`${pad}: curl met --retry zonder --max-time (opdracht ${index + 1})`);
  });
}

if (fouten.length > 0) {
  for (const fout of fouten) console.log(`FOUT: ${fout}`);
  process.exit(1);
}
console.log(`ok: ${gecontroleerd} curl-opdrachten met --retry, alle met --max-time`);
