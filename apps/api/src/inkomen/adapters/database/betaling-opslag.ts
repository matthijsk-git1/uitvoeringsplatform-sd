import { sql, type Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type {
  NieuweBetaalbeslissing,
  NieuweBetaalopdracht,
  NieuweBetaalrekening,
  NieuweBetaalvrijgave,
  NieuweInkomensrekening,
} from '../../application/betalingopslag.js';
import { type Betaalopdracht, type Betaalrekening, SYSTEEMSTANDEN, WEIGERREDENEN } from '../../domain/betaling.js';
import { centen } from '../../domain/centen.js';
import { leesRekeningnummer, type Rekeningnummer } from '../../domain/rekeningnummer.js';
import { uitLijst } from './uit-lijst.js';

// Het betaaljournaal van Inkomen (migraties 0100, 0102 en 0104; R-069, ADR-0049). Alleen lezen en toevoegen. Een rekeningnummer komt nooit in een foutmelding.

export function rekeningnummerUit(waarde: string): Rekeningnummer {
  const nummer = leesRekeningnummer(waarde);
  if (nummer === null) throw new Error('Een rekeningnummer in de database klopt niet');
  return nummer;
}

export async function leesInkomensrekening(
  trx: Transaction<Schema>,
  aanvraag: string,
): Promise<Betaalrekening | undefined> {
  const rij = await trx
    .selectFrom('inkomensrekening')
    .select(['volgnummer', 'rekeningnummer'])
    .where('aanvraag', '=', aanvraag)
    .orderBy('volgnummer', 'desc')
    .limit(1)
    .executeTakeFirst();
  return rij && { volgnummer: rij.volgnummer, rekeningnummer: rekeningnummerUit(rij.rekeningnummer) };
}

export async function schrijfInkomensrekening(trx: Transaction<Schema>, r: NieuweInkomensrekening): Promise<void> {
  const { aanvraag, volgnummer, rekeningnummer, actor, tijdstip } = r;
  await trx
    .insertInto('inkomensrekening')
    .values({
      aanvraag,
      volgnummer,
      rekeningnummer,
      herkomst: 'medewerker',
      vastgelegd_door: actor,
      vastgelegd_op: tijdstip,
    })
    .execute();
}

export async function leesGeweigerdeRekeningnummers(
  trx: Transaction<Schema>,
  aanvraag: string,
): Promise<Rekeningnummer[]> {
  const rijen = await trx
    .selectFrom('betaalopdracht as o')
    .innerJoin('betaalantwoord as a', 'a.kenmerk', 'o.kenmerk')
    .innerJoin('betaalrekening as r', 'r.kenmerk', 'o.kenmerk')
    .select('r.rekeningnummer')
    .distinctOn(['r.kenmerk'])
    .where('o.aanvraag', '=', aanvraag)
    .where('a.soort', '=', 'geweigerd')
    .where('a.reden', '=', 'rekeningnummer')
    .orderBy('r.kenmerk')
    .orderBy('r.volgnummer', 'desc')
    .execute();
  return rijen.map((rij) => rekeningnummerUit(rij.rekeningnummer));
}

export async function schrijfBetaalopdracht(trx: Transaction<Schema>, o: NieuweBetaalopdracht): Promise<void> {
  const { kenmerk, aanvraag, besluit, bedrag, naam, vervangt, rekeningnummer, actor, tijdstip } = o;
  await trx
    .insertInto('betaalopdracht')
    .values({ kenmerk, aanvraag, besluit, bedrag, naam, vervangt, actor, klaargezet_op: tijdstip })
    .execute();
  await schrijfBetaalrekening(trx, { kenmerk, volgnummer: 1, rekeningnummer, actor, tijdstip });
}

export async function schrijfBetaalrekening(trx: Transaction<Schema>, rekening: NieuweBetaalrekening): Promise<void> {
  await trx.insertInto('betaalrekening').values(rekening).execute();
}

/** Dezelfde mensen als in de trigger `betaalvrijgave_bewaak` (migratie 0104). */
const BETROKKENEN = sql<string[]>`array(
  select vastgesteld_door from inkomensbesluit where aanvraag = o.aanvraag and volgnummer = o.besluit
  union select actor from inkomensbesluitconcept where aanvraag = o.aanvraag and volgnummer = o.besluit
  union select actor from inkomensaanbieding where aanvraag = o.aanvraag and volgnummer = o.besluit
  union select actor from inkomensbeoordeling where aanvraag = o.aanvraag
  union select actor from inkomensberekening where aanvraag = o.aanvraag
  union select vastgelegd_door from inkomensfeit where aanvraag = o.aanvraag and herkomst = 'medewerker'
  union select vastgelegd_door from inkomensrekening where aanvraag = o.aanvraag and herkomst = 'medewerker'
  union select actor from betaalopdracht where aanvraag = o.aanvraag and vervangt is not null
  union select actor from betaalrekening where kenmerk = o.kenmerk and volgnummer > 1)`;

/** De pogingen, elk met of het financiële systeem haar niet kende en of iemand besloot het nog eens te doen. */
const POGINGEN = sql<{ nummer: number; tijdstip: string; nietBekend: boolean; opnieuwBesloten: boolean }[]>`coalesce((
  select json_agg(json_build_object('nummer', p.nummer, 'tijdstip', p.tijdstip,
    'nietBekend', exists (select 1 from betaalantwoord a where a.kenmerk = p.kenmerk and a.poging = p.nummer and a.soort = 'niet bekend'),
    'opnieuwBesloten', exists (select 1 from betaalbeslissing b where b.kenmerk = p.kenmerk and b.poging = p.nummer)) order by p.nummer)
  from betaalpoging p where p.kenmerk = o.kenmerk), '[]')`;

/** Eén opdracht, de laatste van een aanvraag, of alles wat nog niet is uitgevoerd of vervangen. Het langst geleden bekendgemaakt bovenaan; een opdracht zonder besluit helemaal bovenaan. */
export async function leesBetaalopdrachten(
  trx: Transaction<Schema>,
  welke: { readonly kenmerk: string } | { readonly aanvraag: string } | 'open',
): Promise<Betaalopdracht[]> {
  let vraag = trx
    .selectFrom('betaalopdracht as o')
    .innerJoinLateral(
      (eb) =>
        eb
          .selectFrom('betaalrekening as r')
          .select(['r.volgnummer', 'r.rekeningnummer'])
          .whereRef('r.kenmerk', '=', 'o.kenmerk')
          .orderBy('r.volgnummer', 'desc')
          .limit(1)
          .as('nu'),
      (join) => join.onTrue(),
    )
    .leftJoin('betaalvrijgave as v', (join) =>
      join.onRef('v.kenmerk', '=', 'o.kenmerk').onRef('v.rekening', '=', 'nu.volgnummer'),
    )
    .leftJoin('inkomensbekendmaking as k', (join) =>
      join.onRef('k.aanvraag', '=', 'o.aanvraag').onRef('k.volgnummer', '=', 'o.besluit'),
    )
    .leftJoinLateral(
      (eb) =>
        eb
          .selectFrom('betaalantwoord as a')
          .select(['a.soort', 'a.reden'])
          .whereRef('a.kenmerk', '=', 'o.kenmerk')
          .where('a.soort', '<>', 'niet bekend')
          .orderBy('a.volgnummer', 'desc')
          .limit(1)
          .as('s'),
      (join) => join.onTrue(),
    )
    .select(['o.kenmerk', 'o.aanvraag', 'o.besluit', 'o.bedrag', 'o.naam', 'nu.volgnummer', 'nu.rekeningnummer'])
    .select(['v.kenmerk as vrijgave', 'k.bekendgemaakt_op', BETROKKENEN.as('betrokkenen')])
    .select(['s.soort', 's.reden', POGINGEN.as('pogingen')])
    .orderBy('k.bekendgemaakt_op', (o) => o.asc().nullsFirst())
    .orderBy('o.kenmerk');
  if (welke !== 'open' && 'kenmerk' in welke) {
    vraag = vraag.where('o.kenmerk', '=', welke.kenmerk);
  } else {
    vraag = vraag.where(({ not, exists, selectFrom }) =>
      not(exists(selectFrom('betaalopdracht as n').select('n.kenmerk').whereRef('n.vervangt', '=', 'o.kenmerk'))),
    );
    vraag =
      welke === 'open'
        ? vraag.where('s.soort', 'is distinct from', 'uitgevoerd')
        : vraag.where('o.aanvraag', '=', welke.aanvraag);
  }
  const rijen = await vraag.execute();
  return rijen.map((rij) => ({
    kenmerk: rij.kenmerk,
    aanvraag: rij.aanvraag,
    besluit: rij.besluit,
    bedrag: centen(rij.bedrag),
    naam: rij.naam,
    rekening: { volgnummer: rij.volgnummer, rekeningnummer: rekeningnummerUit(rij.rekeningnummer) },
    vrijgegeven: rij.vrijgave !== null,
    pogingen: rij.pogingen.map((p) => ({ ...p, tijdstip: new Date(p.tijdstip).toISOString() })),
    systeemstand: rij.soort === null ? null : uitLijst(SYSTEEMSTANDEN, rij.soort),
    weigerreden: rij.reden === null ? null : uitLijst(WEIGERREDENEN, rij.reden),
    bekendgemaaktOp: rij.bekendgemaakt_op === null ? null : kalenderdatum(rij.bekendgemaakt_op),
    betrokkenen: rij.betrokkenen,
  }));
}

export async function schrijfBetaalvrijgave(trx: Transaction<Schema>, v: NieuweBetaalvrijgave): Promise<void> {
  await trx
    .insertInto('betaalvrijgave')
    .values({ ...v, rol: 'uitkeringsadministrateur' })
    .execute();
}

export async function schrijfBetaalbeslissing(trx: Transaction<Schema>, b: NieuweBetaalbeslissing): Promise<void> {
  await trx
    .insertInto('betaalbeslissing')
    .values({ ...b, rol: 'uitkeringsadministrateur' })
    .execute();
}
