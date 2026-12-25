import { sql, type Transaction } from 'kysely';
import {
  beoordeelRegister,
  type Registeroordeel,
  type Vernietigingsregister,
} from '../archief/application/vernietigingsregister.js';
import type { GemeenteId } from '../gemeente/gemeente.js';
import { HerstelGeweigerd } from './herstel-gedeeld.js';

// Vernietigd blijft vernietigd, ook als de hele database weg is (AUD-038; ADR-0041, aanvulling 2026-12-24). Een opvolger van de
// back-up kent haar eigen verklaringen. Een lege of opnieuw begonnen database kent ze niet: dan vraagt het herstel het
// vernietigingsregister uit de objectopslag. Zonder een volledig register weigert het, tot de beheerder dat uitdrukkelijk
// opheft; de auditregel van het herstel noemt dat dan. Wat een onvolledig register wel weet, geldt ook dan.

type Trx = Transaction<unknown>;

export interface RegisterOpties {
  /** Leest het register; alleen gevraagd als de database de back-up niet kent. */
  readonly register?: () => Promise<Vernietigingsregister | undefined>;
  /** De beheerder zegt dat het herstel door mag zonder volledig register. */
  readonly zonderVolledigRegister?: boolean;
}

/** `niet nodig`: de database kent de back-up, en dus haar eigen verklaringen. */
export type Registergebruik = 'niet nodig' | 'volledig' | 'niet volledig';

async function haal(trx: Trx, gemeente: GemeenteId, opties: RegisterOpties): Promise<Registeroordeel> {
  let register: Vernietigingsregister | undefined;
  try {
    if (opties.register === undefined) return { gebrek: 'is niet ingesteld' };
    register = await opties.register();
  } catch (fout) {
    // Alleen de soort: de melding van de objectopslag kan meer noemen.
    return { gebrek: `is niet te lezen (${fout instanceof Error ? fout.name : 'onbekende fout'})` };
  }
  const { rows } = await sql<{ zaak: string }>`select zaak from public.vernietigingsverklaring`.execute(trx);
  return beoordeelRegister(
    gemeente,
    register,
    rows.map((r) => r.zaak),
  );
}

/**
 * Met alleen de back-up in `public`, dus vóór de verklaringen van vlak voor het herstel terugkomen. Zet het register bij wat
 * het herstel van de verklaringen en de objecten bewaarde; wat de database zelf al wist, gaat voor.
 */
export async function neemRegisterOver(
  trx: Trx,
  gemeente: GemeenteId,
  opvolger: boolean,
  opties: RegisterOpties,
): Promise<Registergebruik> {
  if (opvolger) return 'niet nodig';
  const { register, gebrek } = await haal(trx, gemeente, opties);
  if (gebrek !== undefined && opties.zonderVolledigRegister !== true) {
    throw new HerstelGeweigerd(
      `de database kent deze back-up niet, en het vernietigingsregister ${gebrek}. Een zaak die na de back-up is vernietigd, ` +
        'zou terugkomen. Neem je dat risico, geef dan --zonder-volledig-register',
    );
  }
  if (register !== undefined) {
    await sql`insert into pg_temp.verklaring_bewaard
      select r.* from jsonb_populate_recordset(null::public.vernietigingsverklaring,
        ${JSON.stringify(register.verklaringen)}::jsonb) r
      where not exists (select 1 from pg_temp.verklaring_bewaard b where b.zaak = r.zaak)`.execute(trx);
    await sql`insert into pg_temp.object_bewaard
      select r.* from jsonb_populate_recordset(null::public.te_vernietigen_object,
        ${JSON.stringify(register.objecten)}::jsonb) r
      where not exists (select 1 from pg_temp.object_bewaard b
        where b.zaak = r.zaak and b.objectsleutel = r.objectsleutel)`.execute(trx);
  }
  return gebrek === undefined ? 'volledig' : 'niet volledig';
}
