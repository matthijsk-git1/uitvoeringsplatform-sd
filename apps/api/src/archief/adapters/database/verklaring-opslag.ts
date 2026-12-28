import { type Kysely, sql, type Transaction } from 'kysely';
import type { Doel } from '../../../autorisatie/domain/doel.js';
import { isLockTimeout } from '../../../bezet/lock-timeout.js';
import { MeldingBezet } from '../../../bezet/melding-bezet.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { Vernietigingsverklaring } from '../../domain/vernietigen.js';

// Wat het vernietigen in elk domein gelijk doet in de database, als de rol vernietiger_<gemeente> (R-036; ADR-0041; migraties 0038, 0039 en 0114).

type Trx = Transaction<Schema>;

/** De verklaring, en per document de objectsleutel die nog weg moet (optie 4A). */
export async function schrijfVerklaring(
  trx: Trx,
  v: Vernietigingsverklaring,
  objectsleutels: readonly string[],
): Promise<void> {
  await trx
    .insertInto('vernietigingsverklaring')
    .values({
      zaak: v.zaak,
      domein: v.domein,
      categorie: v.categorie,
      omschrijving: v.omschrijving,
      bewaartermijn_jaren: v.bewaartermijnJaren,
      bewaartermijn_weken: v.bewaartermijnWeken,
      grondslag: v.grondslag,
      laatste_wijziging: v.laatsteWijziging,
      vroegste_dag: v.vroegsteDag,
      aanleiding: v.aanleiding,
      akkoord_door: v.akkoordDoor,
      akkoord_op: v.akkoordOp,
      vernietigd_op: v.vernietigdOp,
      systeem: v.systeem,
      versie: v.versie,
      wijze: v.wijze,
      aantal_documenten: v.aantalDocumenten,
    })
    .execute();
  if (objectsleutels.length === 0) return;
  await trx
    .insertInto('te_vernietigen_object')
    .values(objectsleutels.map((objectsleutel) => ({ zaak: v.zaak, objectsleutel })))
    .execute();
}

/** De laatste migratie: de verklaring noemt haar als de versie van het systeem. */
export async function leesStand(trx: Trx): Promise<string> {
  const { rows } = await sql<{ name: string }>`
    select name from kysely_migration order by name desc limit 1`.execute(trx);
  const stand = rows[0]?.name;
  if (stand === undefined) throw new Error('De database heeft geen stand: er is geen migratie uitgevoerd');
  return stand;
}

/** Als actor de databaserol, zoals het herstel (herstel.ts); nooit een naam. */
export async function schrijfBeheeraudit(
  trx: Trx,
  gemeente: GemeenteId,
  regel: {
    readonly handeling: string;
    readonly actortype: 'beheer';
    readonly objecttype: string;
    readonly objectId: string;
    readonly doel: Doel;
  },
): Promise<void> {
  await sql`
    insert into audit (gemeente, actor, actortype, handeling, objecttype, object_id, doel)
    values (${gemeente}, current_user, ${regel.actortype}, ${regel.handeling}, ${regel.objecttype}, ${regel.objectId},
      ${regel.doel})`.execute(trx);
}

/** Een vreemde sleutel die het verwijderen tegenhoudt: iemand legde intussen iets vast bij de zaak of de persoon. */
function isNogInGebruik(fout: unknown): boolean {
  return typeof fout === 'object' && fout !== null && (fout as { code?: unknown }).code === '23503';
}

/**
 * Een `55P03` (lock_timeout) wordt `MeldingBezet` (ADR-0033, aanvulling 2026-11-14), en een `23503` ook: een andere
 * transactie koppelde intussen iets aan de zaak of aan de persoon. De transactie is teruggedraaid, er is niets weg;
 * een volgende run toetst opnieuw. Bewust zonder `cause`: de fout van pg kan een waarde uit een rij noemen.
 */
export async function inVernietigtransactie<T>(db: Kysely<Schema>, werk: (trx: Trx) => Promise<T>): Promise<T> {
  try {
    return await db.transaction().execute(werk);
  } catch (fout) {
    if (isLockTimeout(fout) || isNogInGebruik(fout)) throw new MeldingBezet();
    throw fout;
  }
}
