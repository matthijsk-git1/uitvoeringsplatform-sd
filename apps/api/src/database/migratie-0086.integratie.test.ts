import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DATABASEROLLEN } from '../gemeente/configuratie.js';
import { maakInkomenLeeg } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0086 from './migraties/0086-audit-per-domein.js';
import type { Schema } from './schema.js';

// Migratie 0086 (ADR-0050; V-I14 van inkomen; AUD-105): de database houdt de auditregels van Inkomen apart. Als
// beheerrol in een transactie die altijd teruggaat (LES-0011); `set local role` geeft de rechten en de naam van de andere rol.
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const inTransactie = async (werk: (trx: Transaction<Schema>) => Promise<void>) =>
  expect(
    db.transaction().execute(async (trx) => {
      await werk(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);

async function als<T>(trx: Transaction<Schema>, rol: string, werk: () => Promise<T>): Promise<T> {
  await sql`set local role ${sql.id(`${rol}_vlietdorp`)}`.execute(trx); // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste rolnaam uit deze test
  const uitkomst = await werk();
  await sql`reset role`.execute(trx);
  return uitkomst;
}

const schrijf = (trx: Transaction<Schema>, objecttype: string, objectId: string) =>
  trx
    .insertInto('audit')
    .values({
      gemeente: 'vlietdorp',
      actor: 'proef',
      actortype: 'systeem',
      handeling: 'raadplegen',
      objecttype,
      object_id: objectId,
      doel: 'proef',
    })
    .execute();

const gezien = async (trx: Transaction<Schema>, objectId: string) =>
  (
    await trx.selectFrom('audit').select('objecttype').where('object_id', '=', objectId).orderBy('objecttype').execute()
  ).map((r) => r.objecttype);

describe('migratie 0086: de audit per domein', () => {
  it('de app-rol ziet niets van Inkomen, de rol van Inkomen alleen dat, en beheer alles', async () => {
    await inTransactie(async (trx) => {
      const id = randomUUID();
      for (const type of ['melding', 'jeugdaanvraag', 'inkomensaanvraag', 'inkomensbesluit'])
        await schrijf(trx, type, id);

      expect(await als(trx, 'app', () => gezien(trx, id))).toEqual(['jeugdaanvraag', 'melding']);
      expect(await als(trx, 'inkomen', () => gezien(trx, id))).toEqual(['inkomensaanvraag', 'inkomensbesluit']);
      expect(await gezien(trx, id)).toHaveLength(4);
    });
  });

  it('elke rol voegt nog steeds toe, ook een regel die ze zelf niet ziet', async () => {
    await inTransactie(async (trx) => {
      const id = randomUUID();
      for (const rol of DATABASEROLLEN) {
        await als(trx, rol, () => schrijf(trx, 'melding', id));
        await als(trx, rol, () => schrijf(trx, 'inkomensaanvraag', id));
      }
      expect(await gezien(trx, id)).toHaveLength(2 * DATABASEROLLEN.length);
    });
  });

  it('de rol van Inkomen mag alleen dit; een nieuw recht komt hier bewust bij', async () => {
    const { rows } = await sql<{ recht: string }>`
      select c.relname || ' ' || p as recht
      from pg_class c, unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v')
        and (has_table_privilege('inkomen_vlietdorp', c.oid, p)
          or (p in ('SELECT', 'INSERT', 'UPDATE') and has_any_column_privilege('inkomen_vlietdorp', c.oid, p)))
      order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual([
      'audit INSERT',
      'audit SELECT',
      'betaalafhandeling INSERT',
      'betaalafhandeling SELECT',
      'betaalantwoord SELECT',
      'betaalbeslissing INSERT',
      'betaalbeslissing SELECT',
      'betaalhervatting INSERT',
      'betaalhervatting SELECT',
      'betaallijst SELECT',
      'betaalopdracht INSERT',
      'betaalopdracht SELECT',
      'betaalpoging SELECT',
      'betaalrekening INSERT',
      'betaalrekening SELECT',
      'betaalstop SELECT',
      'betaalvergelijking SELECT',
      'betaalvrijgave INSERT',
      'betaalvrijgave SELECT',
      'betaling_bij_besluit SELECT',
      'betaling_nagegaan INSERT',
      'betaling_nagegaan SELECT',
      'betaling_zonder_aanvraag SELECT',
      'bewaarcategorie SELECT',
      'draagkrachtperiode INSERT',
      'draagkrachtperiode SELECT',
      'draagkrachtvaststelling INSERT',
      'draagkrachtvaststelling SELECT',
      'draagkrachtverbruik INSERT',
      'draagkrachtverbruik SELECT',
      'geldende_inkomensbekendmaking SELECT',
      // Alleen de kolom met het team van Inkomen (migratie 0089).
      'gemeente_instelling SELECT',
      'gesloten_inkomensdossier SELECT',
      'gevonden_betaling SELECT',
      'gevonden_betaling_uitkomst INSERT',
      'gevonden_betaling_uitkomst SELECT',
      'herkomst INSERT',
      'inkomensaanbieding INSERT',
      'inkomensaanbieding SELECT',
      'inkomensaanvraag INSERT',
      'inkomensaanvraag SELECT',
      'inkomensaanvulling INSERT',
      'inkomensaanvulling SELECT',
      'inkomensafhandeling INSERT',
      'inkomensafhandeling SELECT',
      'inkomensbekendmaking INSERT',
      'inkomensbekendmaking SELECT',
      'inkomensbekendmaking_verbetering INSERT',
      'inkomensbekendmaking_verbetering SELECT',
      'inkomensbeoordeling INSERT',
      'inkomensbeoordeling SELECT',
      'inkomensberekening INSERT',
      'inkomensberekening SELECT',
      'inkomensberekening_andere_kosten INSERT',
      'inkomensberekening_andere_kosten SELECT',
      'inkomensberekening_draagkracht INSERT',
      'inkomensberekening_draagkracht SELECT',
      'inkomensberekening_feit INSERT',
      'inkomensberekening_feit SELECT',
      'inkomensberekening_parameter INSERT',
      'inkomensberekening_parameter SELECT',
      'inkomensbericht INSERT',
      'inkomensbericht SELECT',
      'inkomensbesluit INSERT',
      'inkomensbesluit SELECT',
      'inkomensbesluitconcept INSERT',
      'inkomensbesluitconcept SELECT',
      'inkomensdocument INSERT',
      'inkomensdocument SELECT',
      'inkomensfeit INSERT',
      'inkomensfeit SELECT',
      'inkomensinstemming INSERT',
      'inkomensinstemming SELECT',
      // Alleen of een kennisgeving klaar is (migratie 0092).
      'inkomenskennisgeving SELECT',
      'inkomensmelding INSERT',
      'inkomensmelding SELECT',
      'inkomensontvangst INSERT',
      'inkomensontvangst SELECT',
      'inkomensoppakking INSERT',
      'inkomensoppakking SELECT',
      'inkomenspartner INSERT',
      'inkomenspartner SELECT',
      'inkomensraadsbesluit INSERT',
      'inkomensraadsbesluit SELECT',
      'inkomensrekening INSERT',
      'inkomensrekening SELECT',
      'inkomenssluiting INSERT',
      'inkomenssluiting SELECT',
      'inkomensstukafhandeling INSERT',
      'inkomensstukafhandeling SELECT',
      'inkomensterugsturing INSERT',
      'inkomensterugsturing SELECT',
      'inkomenstoewijzing INSERT',
      'inkomenstoewijzing SELECT',
      'inkomensvernietigingsoordeel INSERT',
      'inkomensvernietigingsoordeel SELECT',
      // Alleen het ID en de naam.
      'medewerker SELECT',
      'ondertekening SELECT',
      'parameter SELECT',
      'persoon INSERT',
      'persoon SELECT',
      'signaalgrens SELECT',
      'team SELECT',
      'teamlid SELECT',
    ]);
  });

  it('ze verbindt alleen met de eigen gemeente', async () => {
    const { rows } = await sql<{ db: string; mag: boolean }>`
      select d as db, has_database_privilege('inkomen_vlietdorp', d, 'CONNECT') as mag
      from unnest(array['gemeente_heuvelstad', 'gemeente_vlietdorp']) d order by d`.execute(db);
    expect(rows).toEqual([
      { db: 'gemeente_heuvelstad', mag: false },
      { db: 'gemeente_vlietdorp', mag: true },
    ]);
  });

  it('up en down mogen twee keer', async () => {
    await inTransactie(async (trx) => {
      const id = randomUUID();
      await maakInkomenLeeg(trx);
      await m0086.down(trx);
      await m0086.down(trx);
      await m0086.up(trx);
      await m0086.up(trx);
      await schrijf(trx, 'inkomensaanvraag', id);
      expect(await als(trx, 'app', () => gezien(trx, id))).toEqual([]);
    });
  });

  it('down weigert zodra er een regel van Inkomen is', async () => {
    await expect(
      db.transaction().execute(async (trx) => {
        await schrijf(trx, 'inkomensaanvraag', randomUUID());
        await m0086.down(trx);
      }),
    ).rejects.toThrow(/gaat niet meer weg/);
  });
});
