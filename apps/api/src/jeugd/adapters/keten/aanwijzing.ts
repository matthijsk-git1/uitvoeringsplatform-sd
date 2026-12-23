import {
  gedragUit,
  type LeesAanwijzing,
  type LeesKop,
} from '../../../berichtenverkeer/adapters/keten/nagebootste-keten.js';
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

/**
 * De header voor het retourbericht, zonder de JW301 te lezen: na de aanname mag de verzender niet meer bij de inhoud (migratie 0055).
 * [A] De gemeentecode en de AGB-code zijn die van nu; ze veranderen niet tussen heen en terug.
 */
export function jeugdkopUitDatabase(databases: GemeenteDatabases): LeesKop {
  return (gemeente, bericht) =>
    databases
      .voor(gemeente)
      .selectFrom('jeugduitgaandbericht as b')
      .innerJoin('jeugdaanbiedertoewijzing as t', 't.id', 'b.toewijzing')
      .innerJoin('aanbieder as a', 'a.id', 't.aanbieder')
      .innerJoin('gemeente_instelling as g', (join) => join.on('g.gemeentecode', 'is not', null))
      .select(['g.gemeentecode as afzender', 'a.agb_code as ontvanger', 'b.identificatie', 'b.dagtekening'])
      .where('b.id', '=', bericht)
      .$narrowType<{ afzender: string }>()
      .executeTakeFirst();
}
