// Test op welke formaten axe de werkplek controleert (tests/toegankelijkheid/formaten.ts): altijd smal en laptop, en
// alleen met precies AXE_FORMATEN=laptop de smalle breedte niet (ADR-0021, aanvulling 2026-12-25). Alleen
// scripts/cluster/specificaties.sh zet die waarde, en alleen voor de werkplek: zette de omgevingstest hem ook, dan
// controleerde niets de smalle breedte meer (WCAG 1.4.10, AUD-058) en bleef alles groen (LES-0003).
import { deepStrictEqual, ok, strictEqual } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { formatenVoor } from '../../tests/toegankelijkheid/formaten.ts';

const root = fileURLToPath(new URL('../..', import.meta.url));
const namen = (keuze) => formatenVoor(keuze).map((formaat) => formaat.naam);

for (const keuze of [undefined, '', 'smal', 'Laptop', ' laptop', 'laptop,smal', 'alles']) {
  // De laptop als laatste: op dat formaat gaat de volgende toestand verder.
  deepStrictEqual(
    namen(keuze),
    ['smal', 'laptop'],
    `AXE_FORMATEN=${JSON.stringify(keuze)} hoort beide formaten te geven`,
  );
}
deepStrictEqual(namen('laptop'), ['laptop']);
strictEqual(formatenVoor(undefined)[0].breedte, 320, 'smal is 320 pixels (WCAG 1.4.10)');
console.log('ok: beide formaten, en alleen met precies AXE_FORMATEN=laptop de laptop alleen');

const gevonden = execFileSync(
  'git',
  ['grep', '--untracked', '-n', '-F', 'AXE_FORMATEN=', '--', 'scripts', '.github', 'tests', 'package.json'],
  {
    cwd: root,
    encoding: 'utf8',
  },
)
  .split('\n')
  .filter(
    (regel) =>
      regel !== '' &&
      !/^[^:]+:\d+:\s*(#|\/\/|\*)/.test(regel) &&
      !regel.startsWith('scripts/ci/test-axe-formaten.mjs:'),
  );
strictEqual(gevonden.length, 1, `AXE_FORMATEN hoort op precies een plek gezet te worden:\n${gevonden.join('\n')}`);
ok(
  /^scripts\/cluster\/specificaties\.sh:\d+:.*AXE_FORMATEN=laptop .* toegankelijkheid;/.test(gevonden[0]),
  `alleen specificaties.sh zet AXE_FORMATEN=laptop, voor de werkplek:\n${gevonden[0]}`,
);
ok(
  /acceptatietests toegankelijkheid;/.test(readFileSync(`${root}/scripts/ci/test-omgeving.sh`, 'utf8')),
  'de omgevingstest controleert de werkplek niet meer met axe',
);
console.log('ok: alleen het cluster slaat de smalle breedte over; de omgevingstest controleert beide');

// Axe draait ook tegen het cluster. Daar is de API van buiten niet bereikbaar en is er geen testclient (dreigingsmodel M2): testgegevens gaan via de
// database of de browser.
const viaDeApi = readdirSync(`${root}/tests/toegankelijkheid`, { recursive: true, encoding: 'utf8' }).filter(
  (naam) => naam.endsWith('.ts') && /ViaDeApi\b/.test(readFileSync(`${root}/tests/toegankelijkheid/${naam}`, 'utf8')),
);
deepStrictEqual(viaDeApi, [], 'de toegankelijkheidscheck gebruikt de API rechtstreeks; dat kan in het cluster niet');
console.log('ok: axe zet testgegevens klaar zonder de API rechtstreeks, dus ook in het cluster');
