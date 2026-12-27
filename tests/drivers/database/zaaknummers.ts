import { gemeentecode } from '../context.ts';
import { alsBeheerder } from './testgegevens-via-de-database.ts';

// Het scherm noemt een zaak bij haar zaaknummer (R-051 van wmo-melding), en de specificaties en de drivers noemen haar bij haar ID. Dit
// vertaalt tussen de twee. Een nummer is uniek binnen één gemeente, voor alle domeinen samen; een andere gemeente kan hetzelfde nummer
// hebben. Lezen als beheerrol, buiten de API om: er komt geen auditregel bij.

const zaken = (gemeente: string) => {
  const db = alsBeheerder(gemeentecode(gemeente));
  return db
    .selectFrom('melding')
    .select(['id', 'zaaknummer'])
    .unionAll(db.selectFrom('jeugdaanvraag').select(['id', 'zaaknummer']))
    .unionAll(db.selectFrom('inkomensaanvraag').select(['id', 'zaaknummer']))
    .as('zaak');
};

/** Het zaaknummer van een melding of een aanvraag, in welk domein ook. */
export async function zaaknummerVan(gemeente: string, id: string): Promise<string> {
  const rij = await alsBeheerder(gemeentecode(gemeente))
    .selectFrom(zaken(gemeente))
    .select('zaak.zaaknummer')
    .where('zaak.id', '=', id)
    .executeTakeFirst();
  if (!rij) throw new Error(`Geen zaak ${id} in ${gemeente}`);
  return rij.zaaknummer;
}

/** Bij elk van deze zaaknummers het ID van de melding of de aanvraag. */
export async function idsBij(gemeente: string, zaaknummers: readonly string[]): Promise<ReadonlyMap<string, string>> {
  if (zaaknummers.length === 0) return new Map();
  const rijen = await alsBeheerder(gemeentecode(gemeente))
    .selectFrom(zaken(gemeente))
    .select(['zaak.id', 'zaak.zaaknummer'])
    .where('zaak.zaaknummer', 'in', zaaknummers)
    .execute();
  return new Map(rijen.map((r) => [r.zaaknummer, r.id]));
}
