import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DOMEINEN } from '../autorisatie/domain/doelomschrijving.js';
import { pastBijDomein, ROLLEN_IN_EEN_TEAM } from '../autorisatie/domain/teamrollen.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0079 from './migraties/0079-rol-hoort-bij-een-domein.js';
import type { Schema } from './schema.js';

// Migratie 0079 (ADR-0042, aanvulling 2026-12-25; AUD-054): een rol in een team hoort uitdrukkelijk bij een domein. Eerst telde elke rol
// die niet met `jeugd` begon als een rol van de Wmo. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Met een team per domein, en een team van een domein dat de code niet kent: alsof er een derde domein bij komt. */
async function metTeams(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await sql`alter table team drop constraint team_domein_geldig`.execute(trx);
      await sql`alter table teamlid drop constraint teamlid_rol_geldig`.execute(trx);
      for (const domein of [...DOMEINEN, 'schuldhulp']) {
        await sql`insert into team (id, naam, domein) values (${`${domein}-0079`}, 'Proef', ${domein})`.execute(trx);
      }
      await stappen(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

/** De fout van een lid met deze rol in het team van dit domein, binnen een savepoint; leeg als het lukt. */
async function foutBij(trx: Transaction<Schema>, domein: string, rol: string): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const fout = await trx
    .insertInto('teamlid')
    .values({ team: `${domein}-0079`, medewerker: 'proef-0079', rol })
    .execute()
    .then(
      () => '',
      (f: unknown) => String(f),
    );
  await sql`rollback to savepoint poging`.execute(trx);
  return fout;
}

describe('migratie 0079: een rol in een team hoort uitdrukkelijk bij een domein', () => {
  it('de database kent dezelfde rollen per domein als de code', async () => {
    await metTeams(async (trx) => {
      for (const rol of ROLLEN_IN_EEN_TEAM) {
        for (const domein of DOMEINEN) {
          const verwacht = pastBijDomein(rol, domein) ? '' : 'past niet bij een team van het domein';
          const fout = await foutBij(trx, domein, rol);
          if (verwacht === '') expect(fout, `${rol} in ${domein}`).toBe('');
          else expect(fout, `${rol} in ${domein}`).toContain(verwacht);
        }
      }
    });
  });

  it.each(['schuldhulpconsulent', 'jeugdregisseur', 'toetser', ''])(
    'een onbekende rol (%j) kan in geen enkel team',
    async (rol) => {
      await metTeams(async (trx) => {
        for (const domein of [...DOMEINEN, 'schuldhulp']) {
          expect(await foutBij(trx, domein, rol), domein).toContain('hoort bij geen domein');
        }
      });
    },
  );

  it('een rol van de Wmo of Jeugd kan niet in een team van een ander, onbekend domein', async () => {
    await metTeams(async (trx) => {
      for (const rol of ROLLEN_IN_EEN_TEAM) {
        expect(await foutBij(trx, 'schuldhulp', rol), rol).toContain(
          'past niet bij een team van het domein schuldhulp',
        );
      }
    });
  });

  it('kan nog een keer, en terug', async () => {
    await metTeams(async (trx) => {
      await m0079.up(trx);
      expect(await foutBij(trx, 'wmo', 'schuldhulpconsulent')).toContain('hoort bij geen domein');
      await m0079.down(trx);
      await m0079.down(trx);
      // Zo was het: alles wat niet met `jeugd` begint, telt als de Wmo.
      expect(await foutBij(trx, 'wmo', 'schuldhulpconsulent')).toBe('');
      expect(await foutBij(trx, 'jeugd', 'consulent')).toContain('past niet bij een team van het domein');
      await m0079.up(trx);
      expect(await foutBij(trx, 'wmo', 'schuldhulpconsulent')).toContain('hoort bij geen domein');
    });
  });
});
