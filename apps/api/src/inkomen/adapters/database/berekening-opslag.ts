import type { Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type { BewaardeBerekening, NieuweBerekening, Vastgelegd } from '../../application/inkomenswerkopslag.js';
import { vermogenUit } from '../../application/rekeninvoer.js';
import { type Centen, centen } from '../../domain/centen.js';
import type { Bijstandsberekening } from '../../domain/bijstandsberekening.js';
import { geldendeDraagkracht, nieuwePeriode } from '../../domain/draagkrachtperiode.js';
import type { Feitsoort, VastgelegdFeit } from '../../domain/inkomensfeit.js';
import { type GeldendeRij, type Parameterrij, type Parameterset, zonderVervalt } from '../../domain/parameters.js';
import type { Drempeluitkomst } from '../../domain/rekenregels.js';
import { leesLopendeDraagkracht, schrijfLopendeDraagkracht } from './draagkracht-opslag.js';
import { leesFeiten } from './inkomens-opslag.js';
import { uitLijst } from './uit-lijst.js';
import { leesParameters } from './parameters.js';

// De berekeningen van Inkomen (migratie 0094; R-067, ADR-0048). De invoer uit de feiten en de parameters staat er niet dubbel: een berekening wijst naar
// de rijen, en die veranderen nooit.

export async function schrijfBerekening(
  trx: Transaction<Schema>,
  { aanvraag, actor, tijdstip }: Vastgelegd,
  { volgnummer, feiten, berekening }: NieuweBerekening,
): Promise<void> {
  const { invoer, stappen, drempel } = berekening;
  await trx
    .insertInto('inkomensberekening')
    .values({
      aanvraag,
      volgnummer,
      regels: berekening.regels,
      eerdere_kosten: invoer.eerdereKosten?.bedrag ?? null,
      eerdere_kosten_herkomst: invoer.eerdereKosten?.herkomst ?? null,
      uit_vermogen: stappen.uitVermogen,
      vrijgesteld_inkomen_tienduizendsten: stappen.vrijgesteldInkomenInTienduizendsten,
      inkomen_daarboven_tienduizendsten: stappen.inkomenDaarbovenInTienduizendsten,
      uit_inkomen_voor_afronden: stappen.uitInkomenVoorAfronden,
      uit_inkomen: stappen.uitInkomen,
      draagkracht: berekening.draagkracht,
      draagkracht_nog_over: berekening.draagkrachtNogOver,
      zelf_te_dragen: berekening.zelfTeDragen,
      bijstand: berekening.bijstand,
      drempel: drempel.uitkomst,
      drempelbedrag: drempel.uitkomst === 'niet toegepast' ? null : drempel.drempelbedrag,
      actor,
      tijdstip,
    })
    .execute();
  await trx
    .insertInto('inkomensberekening_feit')
    .values(feiten.map((feit) => ({ aanvraag, berekening: volgnummer, feit })))
    .execute();
  await trx
    .insertInto('inkomensberekening_parameter')
    .values(
      Object.values(berekening.parameters).flatMap((rij) =>
        rij === null ? [] : [{ aanvraag, berekening: volgnummer, parameter: rij.id }],
      ),
    )
    .execute();
  await schrijfLopendeDraagkracht(trx, aanvraag, volgnummer, berekening);
  if (invoer.andereKosten.length > 0) {
    await trx
      .insertInto('inkomensberekening_andere_kosten')
      .values(invoer.andereKosten.map((k, i) => ({ aanvraag, berekening: volgnummer, nummer: i + 1, ...k })))
      .execute();
  }
}

/** Een berekening, precies zoals ze is vastgelegd: niets wordt opnieuw uitgerekend. Zonder volgnummer de laatste. */
export async function leesBerekening(
  trx: Transaction<Schema>,
  aanvraag: string,
  volgnummer?: number,
): Promise<BewaardeBerekening | undefined> {
  const rij = await trx
    .selectFrom('inkomensberekening as b')
    .innerJoin('inkomensaanvraag as a', 'a.id', 'b.aanvraag')
    .selectAll('b')
    .select('a.datum_van_ontvangst')
    .where('b.aanvraag', '=', aanvraag)
    .$if(volgnummer !== undefined, (qb) => qb.where('b.volgnummer', '=', volgnummer ?? 0))
    .orderBy('b.volgnummer', 'desc')
    .limit(1)
    .executeTakeFirst();
  if (rij === undefined) return undefined;

  const gebruikt = await trx
    .selectFrom('inkomensberekening_feit')
    .select('feit')
    .where('aanvraag', '=', aanvraag)
    .where('berekening', '=', rij.volgnummer)
    .orderBy('feit')
    .execute();
  const nummers = gebruikt.map((g) => g.feit);
  const feiten = (await leesFeiten(trx, aanvraag)).filter((f) => nummers.includes(f.volgnummer));
  const parameterrijen = await trx
    .selectFrom('inkomensberekening_parameter')
    .select('parameter')
    .where('aanvraag', '=', aanvraag)
    .where('berekening', '=', rij.volgnummer)
    .execute();
  const parameternummers = new Set(parameterrijen.map((p) => p.parameter));
  const parameters = parametersetUit((await leesParameters(trx)).filter((p) => parameternummers.has(p.id)));
  const andereKosten = await trx
    .selectFrom('inkomensberekening_andere_kosten')
    .select(['bedrag', 'herkomst'])
    .where('aanvraag', '=', aanvraag)
    .where('berekening', '=', rij.volgnummer)
    .orderBy('nummer')
    .execute();

  const { lopend, verlaging } = await leesLopendeDraagkracht(trx, aanvraag, rij.volgnummer);
  const draagkracht = centen(rij.draagkracht);
  const berekening: Bijstandsberekening = {
    regels: rij.regels,
    invoer: {
      noodzakelijkeKosten: feitUit(feiten, 'eigen bijdrage').bedrag,
      maandinkomen: feitUit(feiten, 'inkomen').bedrag,
      vermogen: vermogenUit(feitUit(feiten, 'vermogen')),
      andereKosten: andereKosten.map((k) => ({ bedrag: centen(k.bedrag), herkomst: k.herkomst })),
      eerdereKosten:
        rij.eerdere_kosten === null || rij.eerdere_kosten_herkomst === null
          ? null
          : { bedrag: centen(rij.eerdere_kosten), herkomst: rij.eerdere_kosten_herkomst },
      verlaging,
    },
    parameters,
    periode: lopend
      ? { begin: lopend.begin, einde: lopend.einde }
      : nieuwePeriode(kalenderdatum(rij.datum_van_ontvangst), parameters.draagkrachtperiode.waarde),
    lopend,
    stappen: {
      uitVermogen: centen(rij.uit_vermogen),
      // pg levert bigint als tekst; elke waarde past precies in een gewoon getal, want zo kwam ze erin.
      vrijgesteldInkomenInTienduizendsten: Number(rij.vrijgesteld_inkomen_tienduizendsten),
      inkomenDaarbovenInTienduizendsten: Number(rij.inkomen_daarboven_tienduizendsten),
      uitInkomenVoorAfronden: rij.uit_inkomen_voor_afronden,
      uitInkomen: centen(rij.uit_inkomen),
    },
    draagkracht,
    geldendeDraagkracht: geldendeDraagkracht(draagkracht, lopend, verlaging !== null),
    draagkrachtNogOver: centen(rij.draagkracht_nog_over),
    zelfTeDragen: centen(rij.zelf_te_dragen),
    bijstand: centen(rij.bijstand),
    drempel: drempelUit(rij.drempel, rij.drempelbedrag === null ? null : centen(rij.drempelbedrag)),
  };
  return { volgnummer: rij.volgnummer, feiten: nummers, berekening, tijdstip: rij.tijdstip.toISOString() };
}

function feitUit<S extends Feitsoort>(
  feiten: readonly VastgelegdFeit[],
  soort: S,
): Extract<VastgelegdFeit, { readonly soort: S }> {
  const feit = feiten.find((f): f is Extract<VastgelegdFeit, { readonly soort: S }> => f.soort === soort);
  if (feit === undefined) throw new Error(`Bij een berekening ontbreekt het feit ${soort}`);
  return feit;
}

function parametersetUit(rijen: readonly Parameterrij[]): Parameterset {
  const rij = (naam: Parameterrij['naam']): GeldendeRij => {
    const gevonden = rijen.find((r) => r.naam === naam);
    if (gevonden === undefined) throw new Error(`Bij een berekening ontbreekt de parameter ${naam}`);
    return zonderVervalt(gevonden);
  };
  const gedeeld = {
    drempelbedrag: rij('drempelbedrag'),
    'vrijgesteld percentage': rij('vrijgesteld percentage'),
    draagkrachtpercentage: rij('draagkrachtpercentage'),
    draagkrachtperiode: rij('draagkrachtperiode'),
    'drempelbedrag toepassen': rij('drempelbedrag toepassen'),
    'eigen drempelbedrag': zonderVervalt(rijen.find((r) => r.naam === 'eigen drempelbedrag') ?? null),
  };
  // Voor wie er gerekend is, blijkt uit de norm die erbij staat (R-099).
  return rijen.some((r) => r.naam === 'norm gehuwden')
    ? {
        ...gedeeld,
        'norm gehuwden': rij('norm gehuwden'),
        'vermogensgrens gehuwden': rij('vermogensgrens gehuwden'),
      }
    : {
        ...gedeeld,
        'norm alleenstaande': rij('norm alleenstaande'),
        'vermogensgrens alleenstaande': rij('vermogensgrens alleenstaande'),
      };
}

function drempelUit(uitkomst: string, drempelbedrag: Centen | null): Drempeluitkomst {
  if (drempelbedrag === null) return { uitkomst: uitLijst(['niet toegepast'], uitkomst) };
  return { uitkomst: uitLijst(['erboven', 'weigeren kan'], uitkomst), drempelbedrag };
}
