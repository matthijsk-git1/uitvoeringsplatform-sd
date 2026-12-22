import { type Kysely, sql, type Transaction } from 'kysely';
import type { Schema } from '../database/schema.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import type { Gezagsaanwijzing } from '../personen/adapters/nagebootste-gezagsbron.js';

// Wat een integratietest van Jeugd als beheerrol klaarzet (R-037, R-039 van jeugd; migratie 0045): het Jeugdteam van de
// gemeente, en wat de nagebootste gezagsbron over een testkind zegt. Herhaalbaar: het team kan van een vorige run al bestaan.

export const TESTTEAM_JEUGD = 'jeugd';

export function beheerdatabase(gemeente: string): Kysely<Schema> {
  const configuratie = leesConfiguratie(process.env);
  const beheer = leesBeheerConfiguratie(process.env);
  const verbinding = configuratie.gemeenten.find((g) => g.gemeente === gemeente);
  if (!verbinding) throw new Error(`Geen verbinding voor ${gemeente}`);
  return maakPostgresDatabase(
    {
      host: configuratie.host,
      poort: configuratie.poort,
      database: verbinding.database,
      gebruiker: beheer.gebruiker,
      wachtwoord: beheer.wachtwoord,
    },
    verbinding.gemeente,
  );
}

/** Het Jeugdteam bestaat en is ingesteld als team voor nieuwe aanvragen. */
export async function zetJeugdteam(beheer: Kysely<Schema>): Promise<void> {
  await beheer
    .insertInto('team')
    .values({ id: TESTTEAM_JEUGD, naam: 'Team Jeugd', domein: 'jeugd' })
    .onConflict((c) => c.column('id').doNothing())
    .execute();
  await beheer.updateTable('gemeente_instelling').set({ jeugdteam: TESTTEAM_JEUGD }).execute();
}

/** Wat de bron vanaf nu over dit kind zegt; zonder aanwijzing weer het gezag uit de testset. */
export async function laatGezagsbronZeggen(
  beheer: Kysely<Schema>,
  kind: string,
  zegt?: Pick<Gezagsaanwijzing, 'antwoord' | 'gezagsdragers'> & Partial<Pick<Gezagsaanwijzing, 'inOnderzoek'>>,
): Promise<void> {
  await beheer.transaction().execute(async (trx) => {
    await trx.deleteFrom('nagebootste_gezagsbron_aanwijzing').where('kind', '=', kind).execute();
    if (zegt === undefined) return;
    await sql`insert into nagebootste_gezagsbron_aanwijzing (kind, antwoord, gezagsdragers, in_onderzoek)
      values (${kind}, ${zegt.antwoord}, ${[...zegt.gezagsdragers]}, ${zegt.inOnderzoek ?? false})`.execute(trx);
  });
}

/** Alle tabellen met iets over een aanvraag jeugdhulp, tot en met de laatste migratie. */
const JEUGDTABELLEN = [
  'jeugdkennisgeving',
  'jeugdtaakafsluiting',
  'jeugdbericht',
  'jeugdbesluit',
  'jeugdaanbieding',
  'jeugdbesluitconcept',
  'jeugdwoonplaats',
  'jeugddocumentvrijgave',
  'jeugddocument',
  'jeugdbeoordeling',
  'jeugdblokkade',
  'jeugdandereouder',
  'jeugdoppakking',
  'jeugdtoewijzing',
  'jeugdbevoegdheid',
  'jeugdbetrokkenheid',
  'jeugdaanvraag',
];

/** Alleen in een transactie die teruggaat: een migratie met Jeugdtabellen kan pas terug als er niets in staat. */
export async function maakJeugdLeeg(trx: Transaction<Schema>): Promise<void> {
  await sql`delete from teamlid where rol like 'jeugd%'`.execute(trx);
  await sql`truncate ${sql.join(JEUGDTABELLEN.map((tabel) => sql.table(tabel)))}`.execute(trx);
}
