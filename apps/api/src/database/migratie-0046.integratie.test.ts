import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HERVERDEELREDENEN } from '../jeugd/domain/toewijzen.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0046 from './migraties/0046-jeugd-toewijzen.js';
import type { Schema } from './schema.js';

// Migratie 0046 (R-041 in docs/context/jeugd/regels.md; ADR-0042): de rol van een lid past bij het domein van het team, een
// aanvraag jeugdhulp ligt bij een Jeugdteam, en een toewijzing is een rij die blijft staan. Als beheerrol in een transactie
// die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

async function inTerugdraaiendeTransactie(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await trx
        .insertInto('team')
        .values([
          { id: 'jeugd-0046', naam: 'Proef Jeugd', domein: 'jeugd' },
          { id: 'wmo-0046', naam: 'Proef Wmo' },
        ])
        .execute();
      await stappen(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

/** De fout van een opdracht, binnen een savepoint; leeg als het lukt. */
async function foutVan(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const fout = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return fout;
}

const aanvraag = (trx: Transaction<Schema>, team = 'jeugd-0046') =>
  trx
    .insertInto('jeugdaanvraag')
    .values({
      id: 'JA-0046',
      team,
      weg: 'portaal',
      ontvangen_op: '2027-02-08T09:15:00Z',
      datum_van_ontvangst: '2027-02-08',
      voorziening: 'jeugdhulp-ambulant',
      hulpvraag: 'Synthetische hulpvraag',
      instemming_portaal_op: null,
    })
    .execute();

const toewijzing = (
  trx: Transaction<Schema>,
  nummer: number,
  anders: { reden?: string | null; toelichting?: string | null } = {},
) =>
  trx
    .insertInto('jeugdtoewijzing')
    .values({
      aanvraag: 'JA-0046',
      nummer,
      consulent: `consulent-${nummer}`,
      reden: null,
      toelichting: null,
      actor: 'joost-0046',
      tijdstip: '2027-02-09T09:00:00Z',
      ...anders,
    })
    .execute();

describe('migratie 0046: behandelen bij Jeugd', () => {
  it.each([
    ['jeugd-0046', 'jeugdconsulent', true],
    ['jeugd-0046', 'jeugdteamleider', true],
    ['jeugd-0046', 'consulent', false],
    ['jeugd-0046', 'teamleider', false],
    ['wmo-0046', 'consulent', true],
    ['wmo-0046', 'teamleider', true],
    ['wmo-0046', 'jeugdconsulent', false],
    ['wmo-0046', 'jeugdteamleider', false],
  ])('in %s kan %s: %s', async (team, rol, kan) => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const fout = await foutVan(trx, () =>
        trx.insertInto('teamlid').values({ team, medewerker: 'proef-0046', rol }).execute(),
      );
      if (kan) expect(fout).toBe('');
      else expect(fout).toContain('past niet bij een team van het domein');
    });
  });

  it('jeugdbesluitvormer is geen rol in een team', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const lid = { team: 'jeugd-0046', medewerker: 'proef-0046', rol: 'jeugdbesluitvormer' };
      expect(await foutVan(trx, () => trx.insertInto('teamlid').values(lid).execute())).toContain('teamlid_rol_geldig');
    });
  });

  it('een aanvraag jeugdhulp en de instelling van de gemeente wijzen alleen naar een Jeugdteam', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const melding = 'wijst alleen naar een Jeugdteam';
      const stelIn = (team: string) => () => trx.updateTable('gemeente_instelling').set({ jeugdteam: team }).execute();
      expect(await foutVan(trx, () => aanvraag(trx, 'wmo-0046'))).toContain(melding);
      expect(await foutVan(trx, () => aanvraag(trx))).toBe('');
      expect(await foutVan(trx, stelIn('wmo-0046'))).toContain(melding);
      expect(await foutVan(trx, stelIn('jeugd-0046'))).toBe('');
    });
  });

  it('de eerste toewijzing zonder reden, elke volgende met een reden uit de lijst', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await aanvraag(trx);
      const fout = (nummer: number, anders: Parameters<typeof toewijzing>[2] = {}) =>
        foutVan(trx, () => toewijzing(trx, nummer, anders));
      expect(await fout(0)).toContain('nummer_geldig');
      expect(await fout(1, { reden: 'afwezig' })).toContain('reden_geldig');
      await toewijzing(trx, 1);
      expect(await fout(1)).toContain('jeugdtoewijzing_pkey');
      expect(await fout(2)).toContain('reden_geldig');
      expect(await fout(2, { reden: 'zomaar' })).toContain('reden_geldig');
      expect(await fout(2, { reden: 'anders' })).toContain('toelichting_geldig');
      expect(await fout(2, { reden: 'anders', toelichting: 'x'.repeat(501) })).toContain('toelichting_geldig');
      for (const reden of HERVERDEELREDENEN) {
        expect(await fout(2, { reden, toelichting: 'Synthetische toelichting' }), reden).toBe('');
      }
    });
  });

  it('oppakken hoort bij één toewijzing, en kan per toewijzing één keer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await aanvraag(trx);
      await toewijzing(trx, 1);
      const pakOp = (nummer: number) =>
        trx
          .insertInto('jeugdoppakking')
          .values({ aanvraag: 'JA-0046', nummer, tijdstip: '2027-02-10T09:00:00Z' })
          .execute();
      expect(await foutVan(trx, () => pakOp(2))).toContain('foreign key');
      await pakOp(1);
      expect(await foutVan(trx, () => pakOp(1))).toContain('jeugdoppakking_pkey');
    });
  });

  it('het teambeheer ziet of er werk is, en niets van de inhoud', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await sql`set local role teambeheer_vlietdorp`.execute(trx);
      for (const opdracht of [
        sql`select id, team from jeugdaanvraag`,
        sql`select aanvraag, nummer, consulent from jeugdtoewijzing`,
      ]) {
        expect(await foutVan(trx, () => opdracht.execute(trx))).toBe('');
      }
      for (const opdracht of [
        sql`select hulpvraag from jeugdaanvraag`,
        sql`select toelichting from jeugdtoewijzing`,
        sql`select 1 from jeugdbetrokkenheid`,
      ]) {
        expect(await foutVan(trx, () => opdracht.execute(trx))).toMatch(/permission denied/);
      }
    });
  });

  it('up mag twee keer; down weigert met een lid of een toewijzing van Jeugd, en mag daarna twee keer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0046.up(trx);
      await m0046.up(trx);
      await sql`delete from teamlid where rol like 'jeugd%'`.execute(trx);
      await sql`truncate jeugddocumentvrijgave, jeugddocument, jeugdbeoordeling, jeugdblokkade, jeugdandereouder, jeugdoppakking, jeugdtoewijzing, jeugdbevoegdheid, jeugdbetrokkenheid, jeugdaanvraag`.execute(
        trx,
      );
      const lid = { team: 'jeugd-0046', medewerker: 'proef-0046', rol: 'jeugdconsulent' };
      await trx.insertInto('teamlid').values(lid).execute();
      expect(await foutVan(trx, () => m0046.down(trx))).toContain('leden met een rol van Jeugd');
      await sql`delete from teamlid where rol like 'jeugd%'`.execute(trx);
      await aanvraag(trx);
      await toewijzing(trx, 1);
      expect(await foutVan(trx, () => m0046.down(trx))).toContain('toegewezen aanvragen jeugdhulp');
      await sql`truncate jeugdoppakking, jeugdtoewijzing`.execute(trx);
      await m0046.down(trx);
      await m0046.down(trx);
      await m0046.up(trx);
      await trx.insertInto('teamlid').values(lid).execute();
    });
  });
});
