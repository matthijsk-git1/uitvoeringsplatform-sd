import { randomUUID } from 'node:crypto';
import { type Kysely, sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import { WijktabelOpslag } from '../wijk/adapters/database/wijktabel-opslag.js';
import { WijktabelInlezen } from '../wijk/application/wijktabel-inlezen.js';
import type { Wijktabel } from '../wijk/domain/wijktabel.js';
import { VerdeelOpslag } from './adapters/database/verdeel-opslag.js';
import { MeldingVerdelen } from './application/melding-verdelen.js';

// R-081 tegen de echte database: de tabel inlezen met de beheerrol, en de wijk opzoeken met de app-rol, zoals de API. De tabel geldt voor de hele
// gemeente; daarom gaat ze na afloop weer weg. Verzonnen wijken en adressen.
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-${run}`;
const NU = '2098-12-01T09:00:00.000Z';

const configuratie = leesConfiguratie(process.env);
const vlietdorp: GemeenteId = parseGemeente(
  'vlietdorp',
  configuratie.gemeenten.map((g) => g.gemeente),
);
let databases: GemeenteDatabases;
let beheerder: Kysely<Schema>;

const adres = (postcode: string, huisnummer: number, wijkcode: string) => ({
  postcode,
  huisnummer,
  wijkcode,
  buurtcode: `${wijkcode}01`,
});
const EERST: Wijktabel = {
  peildatum: kalenderdatum('2026-08-01'),
  adressen: [adres('9998ZX', 7, '051880'), adres('9998ZX', 9, '051881')],
  wijken: [
    { code: '051880', naam: 'Proefwijk Noord' },
    { code: '051881', naam: 'Proefwijk Oost' },
  ],
};
const leesIn = (tabel: Wijktabel, voerUit = true) =>
  new WijktabelInlezen(new WijktabelOpslag({ voor: () => beheerder })).ronde(vlietdorp, tabel, voerUit);

/** De tabel gaat nooit vanzelf weg: `wijktabel` groeit alleen. */
async function ruimTabelOp(): Promise<void> {
  await beheerder.transaction().execute(async (trx) => {
    await sql`alter table wijktabel disable trigger user`.execute(trx);
    for (const tabel of ['wijktabel', 'adreswijk', 'wijk'] as const) await trx.deleteFrom(tabel).execute();
    await sql`alter table wijktabel enable trigger user`.execute(trx);
  });
}

async function zetMeldingKlaar(naam: string, woont: { postcode: string; huisnummer: string } | null): Promise<string> {
  await beheerder
    .insertInto('melding')
    .values({
      id: id(naam),
      meldingsdatum: '2098-12-01',
      ontvangen_op: '2098-12-01T08:00:00Z',
      team: id('team'),
      toegewezen_aan: null,
    })
    .execute();
  if (woont === null) return id(naam);
  await beheerder
    .insertInto('herkomst')
    .values({ id: id(`H-${naam}`), soort: 'invoer' })
    .execute();
  await beheerder
    .insertInto('persoon')
    .values({ id: id(`P-${naam}`), gegevens_herkomst: id(`H-${naam}`), ...woont })
    .execute();
  await beheerder
    .insertInto('betrokkenheid')
    .values({
      melding: id(naam),
      persoon: id(`P-${naam}`),
      rol: 'cliënt',
      koppelgrond: 'zonder BSN',
      koppelherkomst: id(`H-${naam}`),
    })
    .execute();
  return id(naam);
}
const verdeel = (melding: string) =>
  new MeldingVerdelen(new VerdeelOpslag(databases), () => NU).verdeel(vlietdorp, melding);
const wijkVan = (melding: string) =>
  databases
    .voor(vlietdorp)
    .selectFrom('melding')
    .select(['wijkcode', 'wijkuitkomst'])
    .where('id', '=', melding)
    .executeTakeFirstOrThrow();
const handelingen = async (melding: string) =>
  (
    await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .select(['actor', 'handeling', 'doel'])
      .where('object_id', '=', melding)
      .execute()
  ).map((r) => `${r.actor}: ${r.handeling} (${r.doel})`);

beforeAll(async () => {
  databases = new GemeenteDatabases(configuratie);
  beheerder = beheerdatabase('vlietdorp');
  await ruimTabelOp();
  await beheerder
    .insertInto('team')
    .values({ id: id('team'), naam: 'Team zonder verdeelregel' })
    .execute();
});
afterAll(async () => {
  await ruimTabelOp();
  await beheerder?.destroy();
  await databases?.onModuleDestroy();
});

describe('de wijk bij het adres, in de database (R-081)', () => {
  it('zonder ingelezen tabel: geen wijk, en geen auditregel', async () => {
    const melding = await zetMeldingKlaar('geen-tabel', { postcode: '9998ZX', huisnummer: '7' });
    expect(await verdeel(melding)).toEqual({ melding, uitkomst: 'geen verdeelregel' });
    expect(await wijkVan(melding)).toEqual({ wijkcode: null, wijkuitkomst: 'geen wijktabel' });
    expect(await handelingen(melding)).toEqual([]);
  });

  it('een proef verandert niets; daarna staan de tabel, het inlezen en één auditregel van de beheerrol er', async () => {
    const audit = () =>
      beheerder
        .selectFrom('audit')
        .select(['handeling', 'object_id', 'actortype', 'doel'])
        .where('objecttype', '=', 'wijktabel')
        .orderBy('id')
        .execute();
    const eerder = (await audit()).length;

    expect((await leesIn(EERST, false)).uitkomst).toBe('proef');
    expect(await beheerder.selectFrom('wijk').selectAll().execute()).toEqual([]);

    expect((await leesIn(EERST)).uitkomst).toBe('ingelezen');
    expect((await leesIn(EERST)).uitkomst).toBe('niets veranderd');
    expect(await beheerder.selectFrom('wijktabel').select(['peildatum', 'adressen']).execute()).toEqual([
      { peildatum: '2026-08-01', adressen: 2 },
    ]);
    expect((await audit()).slice(eerder)).toEqual([
      { handeling: 'inlezen', object_id: '2026-08-01', actortype: 'beheer', doel: 'inrichting beheren' },
    ]);
  });

  it('gevonden, niet in de tabel en geen adres; elk met één auditregel, ook na nog een ronde', async () => {
    const gevallen = [
      ['gevonden', { postcode: '9998ZX', huisnummer: '7B' }, { wijkcode: '051880', wijkuitkomst: 'gevonden' }],
      ['elders', { postcode: '9998ZX', huisnummer: '8' }, { wijkcode: null, wijkuitkomst: 'adres niet in de tabel' }],
      ['zonder', null, { wijkcode: null, wijkuitkomst: 'geen adres' }],
    ] as const;
    for (const [naam, woont, verwacht] of gevallen) {
      const melding = await zetMeldingKlaar(naam, woont);
      await verdeel(melding);
      await verdeel(melding);
      expect(await wijkVan(melding)).toEqual(verwacht);
      expect(await handelingen(melding)).toEqual(['verdelen: wijk opzoeken (werk verdelen)']);
    }
  });

  it('de ronde pakt ook een melding op bij een team zonder verdeelregel, tot de wijk is opgezocht', async () => {
    const melding = await zetMeldingKlaar('ronde', { postcode: '9998ZX', huisnummer: '9' });
    const onverdeeld = async () =>
      (await new VerdeelOpslag(databases).onverdeeld(vlietdorp, NU, kalenderdatum('2098-12-01'), 1000)).map(
        (m) => m.id,
      );
    expect(await onverdeeld()).toContain(melding);
    await verdeel(melding);
    expect(await onverdeeld()).not.toContain(melding);
    expect(await wijkVan(melding)).toEqual({ wijkcode: '051881', wijkuitkomst: 'gevonden' });
  });

  it('een nieuwe tabel vervangt de vorige; wat al op een melding staat, blijft', async () => {
    const melding = await zetMeldingKlaar('blijft', { postcode: '9998ZX', huisnummer: '9' });
    await verdeel(melding);
    const straat = Array.from({ length: 10_001 }, (_, i) => adres('9998ZY', i + 1, '051880'));
    await leesIn({
      peildatum: kalenderdatum('2027-08-01'),
      adressen: [adres('9998ZX', 9, '051882'), ...straat],
      wijken: [
        { code: '051880', naam: 'Proefwijk Noord en Haven' },
        { code: '051882', naam: 'Proefwijk Zuid' },
      ],
    });

    expect(await beheerder.selectFrom('wijk').select(['code', 'naam', 'vervallen']).orderBy('code').execute()).toEqual([
      { code: '051880', naam: 'Proefwijk Noord en Haven', vervallen: false },
      { code: '051881', naam: 'Proefwijk Oost', vervallen: true },
      { code: '051882', naam: 'Proefwijk Zuid', vervallen: false },
    ]);
    expect(
      Number(
        (
          await beheerder
            .selectFrom('adreswijk')
            .select((eb) => eb.fn.countAll().as('aantal'))
            .executeTakeFirstOrThrow()
        ).aantal,
      ),
    ).toBe(10_002);
    expect((await wijkVan(melding)).wijkcode).toBe('051881');
    const later = await zetMeldingKlaar('later', { postcode: '9998ZX', huisnummer: '9' });
    await verdeel(later);
    expect((await wijkVan(later)).wijkcode).toBe('051882');
  });
});
