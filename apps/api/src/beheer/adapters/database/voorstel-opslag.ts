import type { Transaction } from 'kysely';
import { parseControle } from '../../../controle/domain/controle.js';
import type { Schema } from '../../../database/schema.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { beleidsrijen, type Beleidswens } from '../../../inkomen/domain/beleid.js';
import { voegParametersToe } from '../../../inkomen/adapters/database/parameters.js';
import type { Beheeropslag, NieuwVoorstel, Voorstelrij } from '../../application/poorten.js';
import {
  SOORTEN_VOORSTEL,
  type SoortVoorstel,
  UITKOMSTEN_VOORSTEL,
  type UitkomstVoorstel,
  type Voorstel,
} from '../../domain/voorstel.js';
import { namenBijWijziging } from './naam-bij-wijziging.js';

// De voorstellen (R-079 en R-080, migraties 0123 en 0124), als teambeheer_<gemeente>. Wie het doet en wanneer, vult de database in uit de sessie; de triggers schrijven de
// auditregels. Deze rol wijzigt en verwijdert niets.

function soortUit(waarde: string): SoortVoorstel {
  const soort = SOORTEN_VOORSTEL.find((s) => s === waarde);
  if (soort === undefined) throw new Error(`Onbekend soort voorstel: ${JSON.stringify(waarde)}`);
  return soort;
}

function uitkomstUit(waarde: string): UitkomstVoorstel {
  const uitkomst = UITKOMSTEN_VOORSTEL.find((u) => u === waarde);
  if (uitkomst === undefined) throw new Error(`Onbekende uitkomst van een voorstel: ${JSON.stringify(waarde)}`);
  return uitkomst;
}

const alleVoorstellen = (trx: Transaction<Schema>) =>
  trx
    .selectFrom('voorstel as v')
    .leftJoin('voorstel_afhandeling as a', 'a.voorstel', 'v.id')
    .leftJoin(namenBijWijziging(trx, 'm'), 'm.id', 'v.actor')
    .leftJoin(namenBijWijziging(trx, 'n'), 'n.id', 'a.actor')
    .select([
      'v.id',
      'v.controle',
      'v.soort',
      'v.geldt_van',
      'v.waarom',
      'v.versie',
      'v.actor',
      'v.vastgelegd_op',
      'v.geldt_tot_en_met',
      'v.bron',
      'v.vrijgesteld_percentage',
      'v.draagkrachtpercentage',
      'v.draagkrachtperiode',
      'v.drempelbedrag_toepassen',
      'v.eigen_drempelbedrag',
      'v.aanvraagtermijn',
      'm.weergavenaam',
      'a.uitkomst',
      'a.reden',
      'a.actor as afgehandeld_door',
      'a.vastgelegd_op as afgehandeld_op',
      'n.weergavenaam as naam_afgehandeld',
    ])
    .orderBy('v.id', 'desc');

type Rij = Awaited<ReturnType<ReturnType<typeof alleVoorstellen>['execute']>>[number];

/** Null als de rij over een controle gaat. Een check in de database houdt de twee uit elkaar. */
function beleidUit(r: Rij): Beleidswens | null {
  if (
    r.geldt_tot_en_met === null ||
    r.bron === null ||
    r.vrijgesteld_percentage === null ||
    r.draagkrachtpercentage === null ||
    r.draagkrachtperiode === null ||
    r.drempelbedrag_toepassen === null
  ) {
    return null;
  }
  return {
    vrijgesteldPercentage: r.vrijgesteld_percentage,
    draagkrachtpercentage: r.draagkrachtpercentage,
    draagkrachtperiode: r.draagkrachtperiode,
    drempelbedragToepassen: r.drempelbedrag_toepassen,
    eigenDrempelbedrag: r.eigen_drempelbedrag,
    aanvraagtermijn: r.aanvraagtermijn,
    bron: r.bron,
    ingangsdag: kalenderdatum(r.geldt_van),
    laatsteDag: kalenderdatum(r.geldt_tot_en_met),
  };
}

function inhoudUit(r: Rij): Voorstel {
  const gegevens = {
    nummer: Number(r.id),
    ingangsdag: kalenderdatum(r.geldt_van),
    waarom: r.waarom,
    versie: Number(r.versie),
    door: r.actor,
    afhandeling: r.uitkomst === null ? null : uitkomstUit(r.uitkomst),
  };
  const beleid = beleidUit(r);
  if (beleid !== null) return { ...gegevens, soort: 'beleid', beleid };
  if (r.controle === null) throw new Error(`Voorstel ${r.id} gaat nergens over`);
  return { ...gegevens, soort: soortUit(r.soort), controle: parseControle(r.controle) };
}

const kolommenVan = (v: NieuwVoorstel) =>
  v.soort === 'beleid'
    ? {
        soort: v.soort,
        geldt_van: v.beleid.ingangsdag,
        geldt_tot_en_met: v.beleid.laatsteDag,
        bron: v.beleid.bron,
        vrijgesteld_percentage: v.beleid.vrijgesteldPercentage,
        draagkrachtpercentage: v.beleid.draagkrachtpercentage,
        draagkrachtperiode: v.beleid.draagkrachtperiode,
        drempelbedrag_toepassen: v.beleid.drempelbedragToepassen,
        eigen_drempelbedrag: v.beleid.eigenDrempelbedrag,
        aanvraagtermijn: v.beleid.aanvraagtermijn,
      }
    : { soort: v.soort, controle: v.controle, geldt_van: v.ingangsdag };

const voorstelUit = (r: Rij): Voorstelrij => ({
  voorstel: inhoudUit(r),
  tijdstip: r.vastgelegd_op,
  door: { id: r.actor, naam: r.weergavenaam },
  afgehandeld:
    r.afgehandeld_door === null || r.afgehandeld_op === null
      ? null
      : {
          tijdstip: r.afgehandeld_op,
          door: { id: r.afgehandeld_door, naam: r.naam_afgehandeld },
          reden: r.reden,
        },
});

type Voorstelopslag = Pick<
  Beheeropslag,
  | 'voorstellen'
  | 'laatsteVoorstel'
  | 'voorstel'
  | 'doeVoorstel'
  | 'trekVoorstelIn'
  | 'keurVoorstelGoed'
  | 'wijsVoorstelAf'
>;

/** `alsInrichting` en `alsGoedkeuring` zetten het doel dat de triggers overnemen. */
export function voorstelopslag(
  trx: Transaction<Schema>,
  alsInrichting: (werk: () => Promise<unknown>) => Promise<void>,
  alsGoedkeuring: (werk: () => Promise<unknown>) => Promise<void>,
): Voorstelopslag {
  const eerste = async (query: ReturnType<typeof alleVoorstellen>): Promise<Voorstelrij | null> => {
    const rij = await query.limit(1).executeTakeFirst();
    return rij === undefined ? null : voorstelUit(rij);
  };
  const handelAf = (nummer: number, uitkomst: UitkomstVoorstel, reden: string | null = null) =>
    trx
      .insertInto('voorstel_afhandeling')
      .values({ voorstel: String(nummer), uitkomst, reden })
      .execute();
  return {
    voorstellen: async (hoogstens) => (await alleVoorstellen(trx).limit(hoogstens).execute()).map(voorstelUit),
    laatsteVoorstel: (onderwerp) =>
      eerste(
        onderwerp === 'beleid'
          ? alleVoorstellen(trx).where('v.soort', '=', 'beleid')
          : alleVoorstellen(trx).where('v.controle', '=', onderwerp),
      ),
    voorstel: (nummer) => eerste(alleVoorstellen(trx).where('v.id', '=', String(nummer))),
    doeVoorstel: (v) =>
      alsInrichting(() =>
        trx
          .insertInto('voorstel')
          .values({ ...kolommenVan(v), waarom: v.waarom, versie: v.versie })
          .execute(),
      ),
    trekVoorstelIn: (nummer) => alsInrichting(() => handelAf(nummer, 'ingetrokken')),
    wijsVoorstelAf: (nummer, reden) => alsGoedkeuring(() => handelAf(nummer, 'afgewezen', reden)),
    keurVoorstelGoed: (v) =>
      alsGoedkeuring(async () => {
        const voorstel = String(v.nummer);
        await handelAf(v.nummer, 'goedgekeurd');
        if (v.soort === 'beleid') return voegParametersToe(trx, beleidsrijen(v.beleid), voorstel);
        await trx
          .insertInto('controle')
          .values({
            controle: v.controle,
            geldt_van: v.ingangsdag,
            aan: v.soort === 'uitzetten' ? false : null,
            voorstel,
          })
          .execute();
      }),
  };
}
