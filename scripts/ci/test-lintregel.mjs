// Bewijst in de pipeline dat de lintregel voor de domeinlaag werkt (ADR-0001, ADR-0010).
// Gebruikt virtuele bestandspaden; er wordt niets naar schijf geschreven.
import { ESLint } from 'eslint';

const DOMEIN = 'apps/api/src/wmo-melding/domain/lintcheck.ts';
const DOMEIN_TEST = 'apps/api/src/wmo-melding/domain/lintcheck.test.ts';
const ADAPTER = 'apps/api/src/wmo-melding/adapters/lintcheck.ts';
const APPLICATION = 'apps/api/src/wmo-melding/application/lintcheck.ts';
const PERSONEN_ADAPTER = 'apps/api/src/personen/adapters/database/lintcheck.ts';
const MIGRATIE = 'apps/api/src/database/migraties/9999-lintcheck.ts';
const DOMEIN_PERSONEN = 'apps/api/src/personen/domain/lintcheck.ts';
const HERSTEL = 'apps/api/src/database/herstel.ts';
const ANDER_IN_DATABASE = 'apps/api/src/database/lintcheck.ts';
/** Een rauwe query met de sql-tag van Kysely, als code voor een virtueel bestand (#279). */
const RAUW = (tekst) => `declare const sql: any;\nexport const x = sql<{ id: string }>\`${tekst}\`;\n`;
/** Een query op de opgegeven tabel, als code voor een virtueel bestand. */
const PERSOON = (query) => `declare const db: any;\nexport const x = ${query};\n`;
const REGELS = new Set(['no-restricted-imports', 'no-restricted-syntax', 'no-console']);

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
  // De tabellen persoon en herkomst zijn van de module personen (ADR-0025, aanvulling 2026-10-27).
  ['persoon lezen buiten personen wordt geweigerd', ADAPTER, PERSOON("db.selectFrom('persoon')"), true],
  ['persoon met alias lezen buiten personen wordt geweigerd', ADAPTER, PERSOON("db.selectFrom('persoon as p')"), true],
  ['herkomst toevoegen buiten personen wordt geweigerd', ADAPTER, PERSOON("db.insertInto('herkomst')"), true],
  [
    'persoon joinen buiten personen wordt geweigerd',
    ADAPTER,
    PERSOON("db.selectFrom('melding').innerJoin('persoon', 'a', 'b')"),
    true,
  ],
  ['persoon wijzigen in de application-laag wordt geweigerd', APPLICATION, PERSOON("db.updateTable('persoon')"), true],
  ['persoon lezen in de adapter van personen mag', PERSONEN_ADAPTER, PERSOON("db.selectFrom('persoon')"), false],
  ['persoon in een migratie mag', MIGRATIE, PERSOON("db.selectFrom('persoon')"), false],
  ['een andere tabel buiten personen mag', ADAPTER, PERSOON("db.selectFrom('persoonlijk_plan')"), false],
  // Ook een rauwe query met sql`...` (#279); het herstel is een uitzondering, zoals de migraties (ADR-0025,
  // aanvulling 2026-12-04).
  ['persoon lezen met sql buiten personen wordt geweigerd', ADAPTER, RAUW('select id from persoon'), true],
  [
    'public.persoon met sql buiten personen wordt geweigerd',
    APPLICATION,
    RAUW('select id from public.persoon where id = 1'),
    true,
  ],
  ['herkomst toevoegen met sql wordt geweigerd', ADAPTER, RAUW('INSERT INTO herkomst (id) values (1)'), true],
  ['herkomst( zonder spatie met sql wordt geweigerd', ADAPTER, RAUW('INSERT INTO herkomst(id) values (1)'), true],
  [
    'public.persoon( zonder spatie met sql wordt geweigerd',
    ADAPTER,
    RAUW('insert into public.persoon(id) values (1)'),
    true,
  ],
  ['persoon met een komma erna met sql wordt geweigerd', ADAPTER, RAUW('select 1 from persoon, melding'), true],
  [
    'persoon joinen met sql wordt geweigerd',
    ADAPTER,
    RAUW('select 1 from melding m join persoon p on p.id = m.c'),
    true,
  ],
  [
    'persoon met sql in een ander bestand van database wordt geweigerd',
    ANDER_IN_DATABASE,
    RAUW('select id from public.persoon'),
    true,
  ],
  ['persoon met sql in het herstel mag', HERSTEL, RAUW('select id from public.persoon'), false],
  ['persoon met sql in de adapter van personen mag', PERSONEN_ADAPTER, RAUW('select id from persoon'), false],
  [
    'een kolom persoon in een andere tabel met sql mag',
    ADAPTER,
    RAUW('select persoon from bericht where persoon = 1'),
    false,
  ],
  ['persoonlijk_plan met sql mag', ADAPTER, RAUW('select id from persoonlijk_plan'), false],
  // Alle log van de API via log.ts (ADR-0003, aanvulling 2026-12-04; #196 punt 2).
  ['console in een migratie wordt geweigerd', MIGRATIE, "console.log('gemeente_x: migratie');\n", true],
  ['console.error in een adapter wordt geweigerd', ADAPTER, "console.error('fout');\n", true],
  ['console in een test mag', 'apps/api/src/log/lintcheck.test.ts', "console.log('test');\n", false],
  ['console in de BFF wordt geweigerd', 'apps/bff/src/auth/lintcheck.ts', "console.error('fout');\n", true],
  // Het blok voor personen mag de regels van de domeinlaag niet vervangen.
  [
    'Date.now() in domain van personen wordt nog steeds geweigerd',
    DOMEIN_PERSONEN,
    'export const nu = Date.now();\n',
    true,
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
