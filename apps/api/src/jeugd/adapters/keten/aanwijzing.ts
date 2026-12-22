import { gedragUit, type LeesAanwijzing } from '../../../berichtenverkeer/adapters/keten/nagebootste-keten.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';

/** Wat de nagebootste keten met de berichten van een aanvraag jeugdhulp doet (migratie 0052). */
export function jeugdaanwijzingUitDatabase(databases: GemeenteDatabases): LeesAanwijzing {
  return async (gemeente, bericht) => {
    const rij = await databases
      .voor(gemeente)
      .selectFrom('jeugduitgaandbericht as b')
      .innerJoin('jeugdaanbiedertoewijzing as t', 't.id', 'b.toewijzing')
      .innerJoin('jeugdketen_aanwijzing as n', 'n.aanvraag', 't.aanvraag')
      .select('n.gedrag')
      .where('b.id', '=', bericht)
      .executeTakeFirst();
    return gedragUit(rij?.gedrag);
  };
}
