import { type Kysely, sql } from 'kysely';
import { type Aanbod, vroegsteLaatsteDag } from '../../../berichtenverkeer/domain/aanbod.js';
import type { Schema } from '../../../database/schema.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { leesOndertekening } from '../../../ondertekening/adapters/database/ondertekening-lezen.js';
import { laatsteVerslagversies } from '../../../wmo-melding/adapters/database/verslagversies-lezen.js';
import { besluitWachtOp } from '../../application/aangeboden.js';
import type { AangebodenAanvraag, Instelling } from '../../application/beschikkingopslag.js';
import {
  type Besluitinrichting,
  TOETSINSTELLINGEN,
  type Toetsinstelling,
  type Toetsuitkomst,
} from '../../domain/conceptbeschikking.js';

// De aangeboden besluiten (R-029), voor de lijst Besluiten en voor "wacht op" in de werkvoorraden (R-004 van wmo-melding). Zonder inhoud.

/** Zonder toets is het een aanbieding van vóór migratie 0066. */
export function inrichtingUit(r: {
  toets: string | null;
  functie: string | null;
  mandaatbesluit: string | null;
}): Besluitinrichting | null {
  if (r.toets === null) return null;
  return { toets: alsToetsinstelling(r.toets), functie: r.functie, mandaatbesluit: r.mandaatbesluit };
}

/** Een aanbieding van vóór migratie 0118 heeft geen van de drie, en een voorziening zonder product ook niet. */
export function aanbodUit(r: {
  aanbieder: string | null;
  categorie: string | null;
  code: string | null;
}): Aanbod | null {
  if (r.aanbieder === null || r.categorie === null || r.code === null) return null;
  return { aanbieder: r.aanbieder, categorie: r.categorie, code: r.code };
}

function alsToetsinstelling(waarde: string): Toetsinstelling {
  const toets = TOETSINSTELLINGEN.find((t) => t === waarde);
  if (toets === undefined) throw new Error('Onbekende instelling van de toets in de database');
  return toets;
}

export function alsUitkomst(waarde: string): Toetsuitkomst {
  if (waarde !== 'goedgekeurd' && waarde !== 'teruggestuurd') throw new Error('Onbekende uitkomst van een toets');
  return waarde;
}

export const datumOfNull = (waarde: string | null) => (waarde === null ? null : kalenderdatum(waarde));

export async function gemeenteinstelling(db: Kysely<Schema>): Promise<Instelling | undefined> {
  const rij = await db
    .selectFrom('gemeente_instelling')
    .select(['toets', 'gemeentecode', 'voorbereider_mag_vaststellen'])
    .executeTakeFirst();
  if (rij === undefined) return undefined;
  return {
    toets: alsToetsinstelling(rij.toets),
    ...(await leesOndertekening(db, 'wmo')),
    gemeentecode: rij.gemeentecode,
    voorbereiderMagVaststellen: rij.voorbereider_mag_vaststellen,
  };
}

/**
 * De aanvragen waarvan de laatste versie van het concept is aangeboden en die nog niet zijn vastgesteld of ingetrokken, met de uitkomst van
 * de toets op die aanbieding. Eén query, zonder inhoud. Met `meldingen` alleen die.
 */
export async function aangebodenAanvragen(
  db: Kysely<Schema>,
  meldingen?: readonly string[],
): Promise<AangebodenAanvraag[]> {
  const rijen = await db
    .selectFrom('aanvraag as a')
    .innerJoin('voorziening as v', 'v.id', 'a.voorziening')
    .innerJoin('aanbieding as ab', 'ab.aanvraag', 'a.id')
    .innerJoin('conceptbeschikking as cb', (join) =>
      join.onRef('cb.aanvraag', '=', 'ab.aanvraag').onRef('cb.volgnummer', '=', 'ab.volgnummer'),
    )
    .leftJoin('toets as t', (join) =>
      join.onRef('t.aanvraag', '=', 'ab.aanvraag').onRef('t.volgnummer', '=', 'ab.volgnummer'),
    )
    .leftJoin('voorziening_product as p', 'p.voorziening', 'a.voorziening')
    .leftJoin('aanbieder as l', 'l.id', 'p.aanbieder')
    .select(['a.id', 'a.melding', 'a.aanvraagdatum', 'v.naam', 't.uitkomst', 'ab.verslagversie'])
    .select(['cb.ingangsdatum', 'p.laatste_dag as product_stopt', 'l.laatste_dag as aanbieder_stopt'])
    .select(['ab.toets', 'ab.functie', 'ab.mandaatbesluit', 'ab.aanbieder', 'ab.categorie', 'ab.code'])
    .select(['p.aanbieder as aanbieder_nu', 'p.categorie as categorie_nu', 'p.code as code_nu'])
    .$if(meldingen !== undefined, (qb) => qb.where(sql<boolean>`a.melding = any(${[...(meldingen ?? [])]})`))
    .where('ab.volgnummer', '=', (eb) =>
      eb
        .selectFrom('conceptbeschikking as c')
        .select((e) => e.fn.max('c.volgnummer').as('laatste'))
        .whereRef('c.aanvraag', '=', 'a.id'),
    )
    .where((eb) =>
      eb.not(eb.exists(eb.selectFrom('beschikking as b').select('b.aanvraag').whereRef('b.aanvraag', '=', 'a.id'))),
    )
    .where((eb) =>
      eb.not(
        eb.exists(eb.selectFrom('aanvraagintrekking as i').select('i.aanvraag').whereRef('i.aanvraag', '=', 'a.id')),
      ),
    )
    .orderBy('a.id')
    .execute();
  return rijen.map((r) => ({
    aanvraag: r.id,
    melding: r.melding,
    voorziening: r.naam,
    aanvraagdatum: kalenderdatum(r.aanvraagdatum),
    uitkomst: r.uitkomst === null ? null : alsUitkomst(r.uitkomst),
    verslagversie: r.verslagversie,
    inrichting: inrichtingUit(r),
    aanbod: aanbodUit(r),
    huidigAanbod: aanbodUit({ aanbieder: r.aanbieder_nu, categorie: r.categorie_nu, code: r.code_nu }),
    ingangsdatum: datumOfNull(r.ingangsdatum),
    laatsteDag: vroegsteLaatsteDag(datumOfNull(r.product_stopt), datumOfNull(r.aanbieder_stopt)),
  }));
}

/** Bij welke van deze meldingen het besluit nu bij de toetser of de besluitvormer ligt; de andere staan er niet in. */
export async function besluitenBijEenAnder(
  db: Kysely<Schema>,
  meldingen: readonly string[],
): Promise<ReadonlyMap<string, 'toetser' | 'besluitvormer'>> {
  if (meldingen.length === 0) return new Map();
  const instelling = await gemeenteinstelling(db);
  const aangeboden = await aangebodenAanvragen(db, meldingen);
  if (instelling === undefined || aangeboden.length === 0) return new Map();
  const versies = await laatsteVerslagversies(
    db,
    aangeboden.map((a) => a.melding),
  );
  return new Map(
    aangeboden.flatMap((a) => {
      const wie = besluitWachtOp(a, instelling, versies.get(a.melding));
      return wie === null ? [] : [[a.melding, wie] as const];
    }),
  );
}
