import { type RawBuilder, sql, type Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { type Kalenderdatum, kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type {
  AanvraagMetRekeningnummer,
  NieuweBetaalafhandeling,
  NieuweBetaalbeslissing,
  NieuweBetaalopdracht,
  NieuweBetaalrekening,
  NieuweBetaalvrijgave,
  NieuweGevondenUitkomst,
  Naherstelhandeling,
  NieuweInkomensrekening,
} from '../../application/betalingopslag.js';
import {
  type Betaalopdracht,
  type Betaalrekening,
  type Betaalstop,
  type BetalingNaHerstel,
  type GevondenBetaling,
  SYSTEEMSTANDEN,
  VERGELIJKUITKOMSTEN,
  WEIGERREDENEN,
} from '../../domain/betaling.js';
import type { Betaalverloop } from '../../domain/aansluiting.js';
import { centen } from '../../domain/centen.js';
import { leesRekeningnummer, type Rekeningnummer } from '../../domain/rekeningnummer.js';
import { uitLijst } from './uit-lijst.js';

// Het betaaljournaal van Inkomen (migraties 0100, 0102, 0104 tot en met 0106 en 0112; R-069, ADR-0049). Alleen lezen en toevoegen. Een rekeningnummer komt nooit in een foutmelding.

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

export async function leesUitgevoerdOp(trx: Transaction<Schema>, kenmerk: string): Promise<string | undefined> {
  const rij = await trx
    .selectFrom('betaalantwoord')
    .select('ontvangen_op')
    .where('kenmerk', '=', kenmerk)
    .where('soort', '=', 'uitgevoerd')
    .orderBy('volgnummer', 'desc')
    .limit(1)
    .executeTakeFirst();
  return rij?.ontvangen_op.toISOString();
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

/** Dezelfde mensen als in de trigger `betaalvrijgave_bewaak` (migraties 0104 en 0137). */
const BETROKKENEN = sql<string[]>`array(
  select vastgesteld_door from inkomensbesluit where aanvraag = o.aanvraag and volgnummer = o.besluit
  union select actor from inkomensbesluitconcept where aanvraag = o.aanvraag and volgnummer = o.besluit
  union select actor from inkomensaanbieding where aanvraag = o.aanvraag and volgnummer = o.besluit
  union select ingevoerd_door from inkomensaanvraag where id = o.aanvraag and ingevoerd_door is not null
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

/** Een andere betaling, zonder besluit of zonder aanvraag, naar hetzelfde rekeningnummer. */
const EERDER_BETAALD = sql<boolean>`(exists (
  select 1 from betaling_bij_besluit e join betaalrekening r on r.kenmerk = e.kenmerk
  where e.zonder_besluit and e.kenmerk <> o.kenmerk and r.rekeningnummer = nu.rekeningnummer)
  or exists (select 1 from betaling_zonder_aanvraag g where g.rekeningnummer = nu.rekeningnummer))`;

/** Eén opdracht, de laatste van een aanvraag, alles wat nog niet is uitgevoerd, vervangen of buiten het systeem betaald, of wat na een herstel op de lijst staat. Het langst geleden bekendgemaakt bovenaan; een opdracht zonder besluit helemaal bovenaan. */
export async function leesBetaalopdrachten(
  trx: Transaction<Schema>,
  welke: { readonly kenmerk: string } | { readonly aanvraag: string } | { readonly stop: string } | 'open',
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
    .innerJoin('betaling_bij_besluit as h', 'h.kenmerk', 'o.kenmerk')
    .leftJoin('betaalvrijgave as v', (join) =>
      join.onRef('v.kenmerk', '=', 'o.kenmerk').onRef('v.rekening', '=', 'nu.volgnummer'),
    )
    .leftJoin('geldende_inkomensbekendmaking as k', (join) =>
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
    .leftJoin('betaalafhandeling as f', 'f.kenmerk', 'o.kenmerk')
    .select(['f.betaald_op', 'f.toelichting', 'f.tijdstip as afgehandeld_op'])
    .select(['o.kenmerk', 'o.aanvraag', 'o.besluit', 'o.bedrag', 'o.naam', 'nu.volgnummer', 'nu.rekeningnummer'])
    .select(['v.kenmerk as vrijgave', 'k.bekendgemaakt_op', BETROKKENEN.as('betrokkenen')])
    .select(['s.soort', 's.reden', POGINGEN.as('pogingen')])
    .select(['h.bij_besluit', 'h.zonder_besluit', EERDER_BETAALD.as('eerder_betaald')])
    .orderBy('k.bekendgemaakt_op', (o) => o.asc().nullsFirst())
    .orderBy('o.kenmerk');
  if (welke !== 'open' && 'kenmerk' in welke) {
    vraag = vraag.where('o.kenmerk', '=', welke.kenmerk);
  } else {
    vraag = vraag.where(({ not, exists, selectFrom }) =>
      not(exists(selectFrom('betaalopdracht as n').select('n.kenmerk').whereRef('n.vervangt', '=', 'o.kenmerk'))),
    );
    if (welke === 'open')
      vraag = vraag.where('s.soort', 'is distinct from', 'uitgevoerd').where('f.kenmerk', 'is', null);
    else if ('aanvraag' in welke) vraag = vraag.where('o.aanvraag', '=', welke.aanvraag);
    else {
      const { stop } = welke;
      vraag = vraag.where(({ eb, or, exists, selectFrom }) =>
        or([
          eb('s.soort', 'is', null),
          eb('s.soort', '=', 'aangenomen'),
          eb('h.zonder_besluit', '=', true),
          exists(
            selectFrom('betaalvergelijking as g')
              .select('g.kenmerk')
              .whereRef('g.kenmerk', '=', 'o.kenmerk')
              .where('g.stop', '=', stop),
          ),
        ]),
      );
    }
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
    afhandeling:
      rij.betaald_op === null || rij.toelichting === null || rij.afgehandeld_op === null
        ? null
        : {
            betaaldOp: kalenderdatum(rij.betaald_op),
            toelichting: rij.toelichting,
            tijdstip: rij.afgehandeld_op.toISOString(),
          },
    bijBesluit: rij.bij_besluit,
    zonderBesluit: rij.zonder_besluit,
    eerderBetaald: rij.eerder_betaald,
    bekendgemaaktOp: rij.bekendgemaakt_op === null ? null : kalenderdatum(rij.bekendgemaakt_op),
    betrokkenen: rij.betrokkenen,
  }));
}

/** Wat het financiële systeem over opdracht `o` zei, op volgorde; `niet bekend` zegt niets over de stand. */
const ANTWOORDEN = sql<{ soort: string; ontvangenOp: string }[]>`coalesce((
  select json_agg(json_build_object('soort', a.soort, 'ontvangenOp', a.ontvangen_op) order by a.volgnummer)
  from betaalantwoord a where a.kenmerk = o.kenmerk and a.soort <> 'niet bekend'), '[]')`;
/** De vrijgave van het rekeningnummer van nu; een nieuw nummer laat haar vervallen. */
const VRIJGEGEVEN_OP = sql<Date | null>`(select v.tijdstip from betaalvrijgave v where v.kenmerk = o.kenmerk
  and v.rekening = (select max(r.volgnummer) from betaalrekening r where r.kenmerk = o.kenmerk))`;
/** Een opdracht waar een andere voor in de plaats kwam voordat ze werd aangeboden, gaat nooit meer uit. */
const VERVALLEN = sql<boolean>`(exists (select 1 from betaalopdracht n where n.vervangt = o.kenmerk)
  and not exists (select 1 from betaalpoging p where p.kenmerk = o.kenmerk)
  and not exists (select 1 from betaalantwoord a where a.kenmerk = o.kenmerk))`;

/** Een dag is een Nederlandse dag. Ruim genoeg: het domein telt alleen wat in de maand valt. */
export async function leesBetaalverlopen(
  trx: Transaction<Schema>,
  vanaf: Kalenderdatum,
  totEnMet: Kalenderdatum,
): Promise<Betaalverloop[]> {
  const inDeze = (moment: RawBuilder<unknown>) =>
    sql<boolean>`(${moment} at time zone 'Europe/Amsterdam')::date between ${vanaf}::date and ${totEnMet}::date`;
  const rijen = await trx
    .selectFrom('betaalopdracht as o')
    .leftJoin('betaalafhandeling as f', 'f.kenmerk', 'o.kenmerk')
    .select(['o.bedrag', 'f.betaald_op', VRIJGEGEVEN_OP.as('vrijgegeven_op'), ANTWOORDEN.as('antwoorden')])
    .select(({ selectFrom }) =>
      selectFrom('betaalpoging as p')
        .select((eb) => eb.fn.countAll<string>().as('aantal'))
        .whereRef('p.kenmerk', '=', 'o.kenmerk')
        .as('pogingen'),
    )
    .where(({ and, or, not, between }) =>
      and([
        not(VERVALLEN),
        or([
          between('f.betaald_op', vanaf, totEnMet),
          sql<boolean>`exists (select 1 from betaalvrijgave v where v.kenmerk = o.kenmerk and ${inDeze(sql`v.tijdstip`)})`,
          sql<boolean>`exists (select 1 from betaalantwoord a where a.kenmerk = o.kenmerk and ${inDeze(sql`a.ontvangen_op`)})`,
        ]),
      ]),
    )
    .execute();
  // Na het verlies van de hele database (migratie 0106): wat het financiële systeem noemde en niet in het betaaljournaal kwam. Hoort de betaling bij een
  // aanvraag, dan staat ze hierboven, met dezelfde standen op dezelfde dag.
  const gevonden = await trx
    .selectFrom('gevonden_betaling as g')
    .innerJoin('betaallijst as l', 'l.stop', 'g.stop')
    .select(['g.bedrag', 'g.standen', 'l.tijdstip'])
    .where(inDeze(sql`l.tijdstip`))
    .where(({ not, exists, selectFrom }) =>
      not(exists(selectFrom('betaalopdracht as o').select('o.kenmerk').whereRef('o.kenmerk', '=', 'g.kenmerk'))),
    )
    .execute();
  const uitHetJournaal = rijen.map((rij) => ({
    bedrag: centen(rij.bedrag),
    vrijgegevenOp: rij.vrijgegeven_op?.toISOString() ?? null,
    pogingen: Number(rij.pogingen),
    antwoorden: rij.antwoorden.map((a) => ({
      stand: uitLijst(SYSTEEMSTANDEN, a.soort),
      ontvangenOp: new Date(a.ontvangenOp).toISOString(),
    })),
    betaaldOp: rij.betaald_op === null ? null : kalenderdatum(rij.betaald_op),
  }));
  const zonderAanvraag = gevonden.map((rij) => ({
    bedrag: centen(rij.bedrag),
    vrijgegevenOp: null,
    pogingen: 0,
    antwoorden: rij.standen.map((stand) => ({
      stand: uitLijst(SYSTEEMSTANDEN, stand),
      ontvangenOp: rij.tijdstip.toISOString(),
    })),
    betaaldOp: null,
  }));
  return [...uitHetJournaal, ...zonderAanvraag];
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

export async function schrijfBetaalafhandeling(trx: Transaction<Schema>, a: NieuweBetaalafhandeling): Promise<void> {
  const { kenmerk, betaaldOp, toelichting, actor, tijdstip } = a;
  await trx
    .insertInto('betaalafhandeling')
    .values({ kenmerk, betaald_op: betaaldOp, toelichting, actor, rol: 'uitkeringsadministrateur', tijdstip })
    .execute();
}

export async function leesBetaalstop(trx: Transaction<Schema>): Promise<Betaalstop | undefined> {
  const open = await trx
    .selectFrom('betaalstop as s')
    .leftJoin('betaalhervatting as h', 'h.stop', 's.id')
    .leftJoin('betaallijst as l', 'l.stop', 's.id')
    .select(['s.id', 's.journaal_bekend', 's.sinds', 's.begonnen_op', 'l.stop as gelezen'])
    .where('h.stop', 'is', null)
    .orderBy('s.begonnen_op', 'desc')
    .orderBy('s.id', 'desc')
    .execute();
  const laatste = open[0];
  return (
    laatste && {
      id: laatste.id,
      betalingenBekend: open.every((s) => s.journaal_bekend || s.gelezen !== null),
      sinds: laatste.sinds?.toISOString() ?? null,
      begonnenOp: laatste.begonnen_op.toISOString(),
    }
  );
}

export async function leesBetalingenNaHerstel(trx: Transaction<Schema>, stop: string): Promise<BetalingNaHerstel[]> {
  const opdrachten = await leesBetaalopdrachten(trx, { stop });
  const vergeleken = await trx
    .selectFrom('betaalvergelijking')
    .select(['kenmerk', 'uitkomst'])
    .where('stop', '=', stop)
    .execute();
  // Ook na een eerder herstel: een mens hoeft een betaling maar één keer na te gaan.
  const nagegaan = await trx.selectFrom('betaling_nagegaan').select('kenmerk').distinct().execute();
  const uitkomsten = new Map(vergeleken.map((v) => [v.kenmerk, uitLijst(VERGELIJKUITKOMSTEN, v.uitkomst)]));
  const gedaan = new Set(nagegaan.map((n) => n.kenmerk));
  return opdrachten.map((opdracht) => ({
    opdracht,
    vergelijking: uitkomsten.get(opdracht.kenmerk) ?? null,
    nagegaan: gedaan.has(opdracht.kenmerk),
  }));
}

export async function leesGevondenBetalingen(trx: Transaction<Schema>): Promise<GevondenBetaling[]> {
  const rijen = await trx
    .selectFrom('gevonden_betaling as g')
    .leftJoin('betaalhervatting as h', 'h.stop', 'g.stop')
    .leftJoin('gevonden_betaling_uitkomst as u', 'u.kenmerk', 'g.kenmerk')
    .select(['g.kenmerk', 'g.naam', 'g.rekeningnummer', 'g.bedrag', 'g.ontvangen_op', 'g.standen'])
    .select(['u.kenmerk as klaar', 'u.aanvraag'])
    .where('h.stop', 'is', null)
    .orderBy('g.ontvangen_op')
    .orderBy('g.kenmerk')
    .execute();
  return rijen.map((rij) => ({
    kenmerk: rij.kenmerk,
    naam: rij.naam,
    rekeningnummer: rekeningnummerUit(rij.rekeningnummer),
    bedrag: centen(rij.bedrag),
    ontvangenOp: rij.ontvangen_op.toISOString(),
    stand: uitLijst(SYSTEEMSTANDEN, rij.standen.at(-1) ?? ''),
    uitkomst: rij.klaar === null ? null : { aanvraag: rij.aanvraag },
  }));
}

export async function leesAanvragenMetRekeningnummer(
  trx: Transaction<Schema>,
  nummers: readonly Rekeningnummer[],
): Promise<AanvraagMetRekeningnummer[]> {
  if (nummers.length === 0) return [];
  const rijen = await trx
    .selectFrom('inkomensrekening as r')
    .innerJoin('inkomensaanvraag as a', 'a.id', 'r.aanvraag')
    .select(['a.id', 'a.zaaknummer', 'a.datum_van_ontvangst', 'r.rekeningnummer'])
    .distinct()
    .where('r.rekeningnummer', 'in', [...nummers])
    .orderBy('a.datum_van_ontvangst')
    .orderBy('a.id')
    .execute();
  return rijen.map((rij) => ({
    aanvraag: rij.id,
    zaaknummer: rij.zaaknummer,
    datumVanOntvangst: kalenderdatum(rij.datum_van_ontvangst),
    rekeningnummer: rekeningnummerUit(rij.rekeningnummer),
  }));
}

export async function leesAanvraagMetZaaknummer(
  trx: Transaction<Schema>,
  zaaknummer: string,
): Promise<string | undefined> {
  const rij = await trx
    .selectFrom('inkomensaanvraag')
    .select('id')
    .where('zaaknummer', '=', zaaknummer)
    .executeTakeFirst();
  return rij?.id;
}

export async function schrijfUitkomst(trx: Transaction<Schema>, uitkomst: NieuweGevondenUitkomst): Promise<void> {
  await trx
    .insertInto('gevonden_betaling_uitkomst')
    .values({ ...uitkomst, rol: 'uitkeringsadministrateur' })
    .execute();
}

export async function schrijfNagegaan(
  trx: Transaction<Schema>,
  nagegaan: Naherstelhandeling & { readonly kenmerk: string },
): Promise<void> {
  await trx
    .insertInto('betaling_nagegaan')
    .values({ ...nagegaan, rol: 'uitkeringsadministrateur' })
    .execute();
}

export async function schrijfHervattingen(
  trx: Transaction<Schema>,
  door: Omit<Naherstelhandeling, 'stop'>,
): Promise<void> {
  const open = await trx
    .selectFrom('betaalstop as s')
    .leftJoin('betaalhervatting as h', 'h.stop', 's.id')
    .select('s.id')
    .where('h.stop', 'is', null)
    .execute();
  await trx
    .insertInto('betaalhervatting')
    .values(open.map(({ id }) => ({ ...door, stop: id, rol: 'uitkeringsadministrateur' })))
    .execute();
}
