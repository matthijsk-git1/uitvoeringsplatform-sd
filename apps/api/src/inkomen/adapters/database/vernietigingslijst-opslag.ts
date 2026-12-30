import type { Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { dagInNederland } from '../../../kalender/domain/dag-in-nederland.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type {
  GeslotenZaak,
  NieuwInkomensoordeel,
  VastgelegdeUitzondering,
} from '../../application/vernietigingslijstopslag.js';
import type { Inkomensoordeel } from '../../domain/vernietigingslijst.js';
import { uitLijst } from './uit-lijst.js';

// De gesloten dossiers en het oordeel van de teamleider (R-073; migraties 0109 en 0113). Van een dossier alleen wat de bewaartermijn bepaalt.

/** Zonder `waarop` elk gesloten dossier van de gemeente: alleen voor het commando dat vernietigt. */
export async function leesGeslotenZaken(
  trx: Transaction<Schema>,
  waarop?: 'a.team' | 'a.id',
  waarden: readonly string[] = [],
): Promise<readonly GeslotenZaak[]> {
  if (waarop !== undefined && waarden.length === 0) return [];
  const rijen = await trx
    .selectFrom('gesloten_inkomensdossier as d')
    .innerJoin('inkomensaanvraag as a', 'a.id', 'd.aanvraag')
    .innerJoin('inkomensbesluit as eerste', (join) =>
      join.onRef('eerste.aanvraag', '=', 'a.id').on('eerste.volgnummer', '=', 1),
    )
    .select((eb) => [
      'a.id',
      'a.zaaknummer',
      'd.gesloten_op',
      'eerste.soort as eerste_besluit',
      eb
        .exists(
          eb
            .selectFrom('inkomensbesluit as t')
            .select('t.volgnummer')
            .whereRef('t.aanvraag', '=', 'a.id')
            .where('t.soort', '=', 'terugvordering'),
        )
        .as('teruggevorderd'),
      eb
        .selectFrom('geldende_inkomensbekendmaking as k')
        .select((k) => k.fn.max('k.bezwaar_tot').as('bezwaar_tot'))
        .whereRef('k.aanvraag', '=', 'a.id')
        .as('bezwaar_tot'),
    ])
    .$if(waarop !== undefined, (q) => q.where(waarop ?? 'a.id', 'in', [...waarden]))
    .execute();
  return rijen.map((r) => ({
    id: r.id,
    zaaknummer: r.zaaknummer,
    geslotenOp: r.gesloten_op.toISOString(),
    eersteBesluit: uitLijst(['toekenning', 'afwijzing', 'niet behandelen'], r.eerste_besluit),
    teruggevorderd: Boolean(r.teruggevorderd),
    bezwaarTot: r.bezwaar_tot === null ? null : kalenderdatum(r.bezwaar_tot),
  }));
}

export async function leesVernietigingsoordelen(
  trx: Transaction<Schema>,
  aanvragen: readonly string[],
): Promise<ReadonlyMap<string, readonly Inkomensoordeel[]>> {
  const perAanvraag = new Map<string, Inkomensoordeel[]>();
  if (aanvragen.length === 0) return perAanvraag;
  const rijen = await trx
    .selectFrom('inkomensvernietigingsoordeel')
    .select(['volgnummer', 'aanvraag', 'oordeel', 'gesloten_op', 'einddatum', 'tijdstip'])
    .where('aanvraag', 'in', [...aanvragen])
    .orderBy('volgnummer')
    .execute();
  for (const r of rijen) {
    const eerdere = perAanvraag.get(r.aanvraag) ?? [];
    eerdere.push({
      volgnummer: Number(r.volgnummer),
      oordeel: uitLijst(['akkoord', 'uitzondering'], r.oordeel),
      dag: dagInNederland(r.tijdstip.toISOString()),
      geslotenOp: r.gesloten_op.toISOString(),
      einddatum: r.einddatum === null ? null : kalenderdatum(r.einddatum),
    });
    perAanvraag.set(r.aanvraag, eerdere);
  }
  return perAanvraag;
}

/** De reden en wie haar vastlegde: alleen voor het overzicht van uitgezonderde dossiers. */
export async function leesUitzonderingen(
  trx: Transaction<Schema>,
  volgnummers: readonly number[],
): Promise<ReadonlyMap<number, VastgelegdeUitzondering>> {
  if (volgnummers.length === 0) return new Map();
  const rijen = await trx
    .selectFrom('inkomensvernietigingsoordeel as o')
    .leftJoin('medewerker as m', 'm.id', 'o.actor')
    .select(['o.volgnummer', 'o.reden', 'm.weergavenaam'])
    .where('o.volgnummer', 'in', volgnummers.map(String))
    .where('o.oordeel', '=', 'uitzondering')
    .execute();
  return new Map(rijen.map((r) => [Number(r.volgnummer), { reden: r.reden ?? '', door: r.weergavenaam }]));
}

export async function schrijfVernietigingsoordeel(
  trx: Transaction<Schema>,
  { geslotenOp: gesloten_op, geenBezwaar: geen_bezwaar, ...rest }: NieuwInkomensoordeel,
): Promise<void> {
  await trx
    .insertInto('inkomensvernietigingsoordeel')
    .values({ ...rest, gesloten_op, geen_bezwaar })
    .execute();
}
