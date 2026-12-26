import { type Kysely, sql, type Transaction } from 'kysely';
import type { Schema } from '../database/schema.js';

// Wat een integratietest van Inkomen als beheerrol klaarzet (R-060 van inkomen). Herhaalbaar: het team kan van een vorige run al bestaan.

export const TESTTEAM_INKOMEN = 'inkomen';

/** Het team van Inkomen bestaat en is ingesteld als team voor nieuwe aanvragen. */
export async function zetInkomensteam(beheer: Kysely<Schema>): Promise<void> {
  await beheer
    .insertInto('team')
    .values({ id: TESTTEAM_INKOMEN, naam: 'Team Inkomen', domein: 'inkomen' })
    .onConflict((c) => c.column('id').doNothing())
    .execute();
  await beheer.updateTable('gemeente_instelling').set({ inkomensteam: TESTTEAM_INKOMEN }).execute();
}

/** De vermogensgrens van B-076 voor de eerste helft van 2027, als het commando `normen` nog niet draaide. */
export async function zetVermogensgrens(beheer: Kysely<Schema>): Promise<void> {
  const RIJ = { naam: 'vermogensgrens alleenstaande', geldt_van: '2027-01-01' };
  const staat = await beheer
    .selectFrom('parameter')
    .select('id')
    .where('naam', '=', RIJ.naam)
    .where('geldt_van', '=', RIJ.geldt_van)
    .executeTakeFirst();
  if (staat !== undefined) return;
  await beheer
    .insertInto('parameter')
    .values({
      ...RIJ,
      niveau: 'landelijk',
      eenheid: 'centen',
      waarde: 826_500,
      geldt_tot_en_met: '2027-06-30',
      bron: 'B-076',
    })
    .execute();
}

/**
 * Alleen in een transactie die teruggaat: een migratie onder die van Inkomen kan pas terug als er niets van Inkomen meer is, ook geen team en geen
 * auditregel.
 */
export async function maakInkomenLeeg(trx: Transaction<Schema>): Promise<void> {
  await sql`truncate inkomensaanvraag cascade`.execute(trx);
  await trx.updateTable('gemeente_instelling').set({ inkomensteam: null }).execute();
  await sql`delete from teamlid where team in (select id from team where domein = 'inkomen')`.execute(trx);
  await sql`delete from team where domein = 'inkomen'`.execute(trx);
  await sql`delete from audit where objecttype like 'inkomen%'`.execute(trx);
}
