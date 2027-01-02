import { type Kysely, sql } from 'kysely';
import { type Uitkomst, UITKOMSTEN } from '../../../afwijzen/domain/gronden.js';
import { type Aanbod, geldendOp, vroegsteLaatsteDag } from '../../../berichtenverkeer/domain/aanbod.js';
import { controlesVandaag } from '../../../controle/adapters/database/controle-lezen.js';
import type { Schema } from '../../../database/schema.js';
import { type Kalenderdatum, kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { vandaagInNederland } from '../../../klok.js';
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
import { laatsteDagVanAanbieders, leesProductperioden } from './producten-lezen.js';
import { aanvullingBij } from './aanvulling-lezen.js';
import { uitstelBij } from './uitstel-lezen.js';
import { isDoorgestuurd, isGesloten } from '../../../wmo-melding/adapters/database/zaakeinde.js';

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

export function alsBesluit(waarde: string): Uitkomst {
  const uitkomst = UITKOMSTEN.find((u) => u === waarde);
  if (uitkomst === undefined) throw new Error('Onbekende uitkomst van een besluit in de database');
  return uitkomst;
}

export const datumOfNull = (waarde: string | null) => (waarde === null ? null : kalenderdatum(waarde));

export async function gemeenteinstelling(db: Kysely<Schema>): Promise<Instelling | undefined> {
  const rij = await db.selectFrom('gemeente_instelling').select('gemeentecode').executeTakeFirst();
  if (rij === undefined) return undefined;
  const staatAan = await controlesVandaag(db);
  return {
    toets: staatAan('toets') ? 'altijd' : 'nooit',
    ...(await leesOndertekening(db, 'wmo')),
    gemeentecode: rij.gemeentecode,
    voorbereiderMagVaststellen: !staatAan('andere-vaststeller'),
  };
}

/**
 * De aanvragen waarvan de laatste versie van het concept is aangeboden en die nog niet zijn vastgesteld of ingetrokken, met de uitkomst van
 * de toets op die aanbieding. Zonder inhoud. Met `meldingen` alleen die.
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
    .select(['a.id', 'a.melding', 'a.aanvraagdatum', 'v.naam', 't.uitkomst', 'ab.verslagversie'])
    .select(['a.voorziening', 'cb.ingangsdatum', 'cb.uitkomst as besluit', 'ab.aangeboden_op'])
    .select(['ab.toets', 'ab.functie', 'ab.mandaatbesluit', 'ab.aanbieder', 'ab.categorie', 'ab.code'])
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
    // Een gesloten zaak (R-092) gaat van de lijst, tot ze weer opengaat. Een doorgestuurde zaak (R-091) ook: haar vervallen aanbieding kan weer gaan
    // gelden als de gemeente haar inrichting terugzet.
    .where((eb) => eb.and([eb.not(isDoorgestuurd(eb)), eb.not(isGesloten('a.melding'))]))
    .orderBy('a.id')
    .execute();
  if (rijen.length === 0) return [];
  const bijMeldingen = rijen.map((r) => r.melding);
  const uitstel = await uitstelBij(db, bijMeldingen);
  const aanvulling = await aanvullingBij(db, bijMeldingen);
  const perioden = await leesProductperioden(db);
  const stoptOp = await laatsteDagVanAanbieders(db);
  const vandaag = vandaagInNederland();
  /** Wat er geldt als de hulp ingaat (R-075 van wmo-melding). */
  const nuVoor = (voorziening: string, ingangsdatum: Kalenderdatum | null) => {
    const product = geldendOp(perioden.get(voorziening) ?? [], ingangsdatum ?? vandaag);
    if (product === undefined) return { huidigAanbod: null, laatsteDag: null };
    const { aanbieder, categorie, code } = product;
    return {
      huidigAanbod: { aanbieder, categorie, code },
      laatsteDag: vroegsteLaatsteDag(product.laatsteDag, stoptOp.get(aanbieder) ?? null),
    };
  };
  return rijen.map((r) => ({
    aanvraag: r.id,
    melding: r.melding,
    voorziening: r.naam,
    aanvraagdatum: kalenderdatum(r.aanvraagdatum),
    uitkomst: r.uitkomst === null ? null : alsUitkomst(r.uitkomst),
    verslagversie: r.verslagversie,
    inrichting: inrichtingUit(r),
    aanbod: aanbodUit(r),
    ingangsdatum: datumOfNull(r.ingangsdatum),
    uitstel: uitstel.get(r.melding) ?? [],
    aanvulling: aanvulling.get(r.melding),
    besluit: alsBesluit(r.besluit),
    aangebodenOp: new Date(r.aangeboden_op).toISOString(),
    // Aan een afwijzing (R-088) of niet behandelen (R-090) verandert een ander product niets.
    ...(r.besluit === 'toekenning'
      ? nuVoor(r.voorziening, datumOfNull(r.ingangsdatum))
      : { huidigAanbod: null, laatsteDag: null }),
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
      const wie = besluitWachtOp(a, instelling, versies.get(a.melding), vandaagInNederland());
      return wie === null ? [] : [[a.melding, wie] as const];
    }),
  );
}
