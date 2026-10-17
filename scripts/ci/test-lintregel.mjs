// Bewijst in de pipeline dat de lintregel voor de domeinlaag werkt (ADR-0001, ADR-0010).
// Gebruikt virtuele bestandspaden; er wordt niets naar schijf geschreven.
import { ESLint } from 'eslint';

const DOMEIN = 'apps/api/src/wmo-melding/domain/lintcheck.ts';
const DOMEIN_TEST = 'apps/api/src/wmo-melding/domain/lintcheck.test.ts';
const ADAPTER = 'apps/api/src/wmo-melding/adapters/lintcheck.ts';
const REGELS = new Set(['no-restricted-imports', 'no-restricted-syntax']);

const gevallen = [
  [
    'framework-import in domain wordt geweigerd',
    DOMEIN,
    "import { Injectable } from '@nestjs/common';\nexport const x = Injectable;\n",
    true,
  ],
  [
    'type-import uit een framework in domain wordt geweigerd',
    DOMEIN,
    "import type { Kysely } from 'kysely';\nexport type X = Kysely<never>;\n",
    true,
  ],
  [
    'node-import in domain wordt geweigerd',
    DOMEIN,
    "import { readFile } from 'node:fs/promises';\nexport const x = readFile;\n",
    true,
  ],
  [
    'import uit adapters in domain wordt geweigerd',
    DOMEIN,
    "import { y } from '../adapters/y.js';\nexport const x = y;\n",
    true,
  ],
  ['Date.now() in domain wordt geweigerd', DOMEIN, 'export const nu = Date.now();\n', true],
  ['new Date() zonder argument in domain wordt geweigerd', DOMEIN, 'export const nu = new Date();\n', true],
  ['relatieve import binnen domain mag', DOMEIN, "import { y } from './y.js';\nexport const x = y;\n", false],
  [
    'new Date(peildatum) in domain mag',
    DOMEIN,
    'export const datum = (peildatum: string): Date => new Date(peildatum);\n',
    false,
  ],
  [
    'framework-import in adapters mag',
    ADAPTER,
    "import { Injectable } from '@nestjs/common';\nexport const x = Injectable;\n",
    false,
  ],
  [
    'vitest in een gewoon domeinbestand wordt geweigerd',
    DOMEIN,
    "import { it } from 'vitest';\nexport const x = it;\n",
    true,
  ],
  [
    'vitest in een testbestand onder domain mag',
    DOMEIN_TEST,
    "import { it } from 'vitest';\nexport const x = it;\n",
    false,
  ],
];

const eslint = new ESLint();
let fout = 0;

for (const [omschrijving, pad, code, verwachtFout] of gevallen) {
  const [resultaat] = await eslint.lintText(code, { filePath: pad });
  const geraakt = (resultaat?.messages ?? []).filter((m) => m.ruleId && REGELS.has(m.ruleId));
  const kreegFout = geraakt.length > 0;
  if (kreegFout === verwachtFout) {
    console.log(`ok: ${omschrijving}`);
  } else {
    console.log(`FOUT: ${omschrijving} (verwacht ${verwachtFout ? 'fout' : 'geen fout'})`);
    for (const m of resultaat?.messages ?? []) console.log(`  ${m.ruleId}: ${m.message}`);
    fout = 1;
  }
}

process.exit(fout);
