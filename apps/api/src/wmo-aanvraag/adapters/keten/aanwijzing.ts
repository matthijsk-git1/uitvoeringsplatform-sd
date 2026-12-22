import { gedragUit, type LeesAanwijzing } from '../../../berichtenverkeer/adapters/keten/nagebootste-keten.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';

/** Wat de nagebootste keten met de berichten van een aanvraag bij de Wmo doet (migratie 0033). */
export function aanwijzingUitDatabase(databases: GemeenteDatabases): LeesAanwijzing {
  return async (gemeente, bericht) => {
    const rij = await databases
      .voor(gemeente)
      .selectFrom('uitgaand_bericht as b')
      .innerJoin('toewijzing_aanbieder as t', 't.id', 'b.toewijzing')
      .innerJoin('nagebootste_keten_aanwijzing as n', 'n.aanvraag', 't.aanvraag')
      .select('n.gedrag')
      .where('b.id', '=', bericht)
      .executeTakeFirst();
    return gedragUit(rij?.gedrag);
  };
}
