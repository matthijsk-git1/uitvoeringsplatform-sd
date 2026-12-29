import type { Transaction } from 'kysely';
import { parseControle } from '../../../controle/domain/controle.js';
import type { Schema } from '../../../database/schema.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type { Beheeropslag, Voorstelrij } from '../../application/poorten.js';
import {
  SOORTEN_VOORSTEL,
  type SoortVoorstel,
  UITKOMSTEN_VOORSTEL,
  type UitkomstVoorstel,
} from '../../domain/voorstel.js';

// De voorstellen (R-079, migratie 0123), als teambeheer_<gemeente>. Wie het doet en wanneer, vult de database in uit de sessie; de triggers schrijven de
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
    .leftJoin('medewerker as m', 'm.id', 'v.actor')
    .leftJoin('medewerker as n', 'n.id', 'a.actor')
    .select([
      'v.id',
      'v.controle',
      'v.soort',
      'v.geldt_van',
      'v.waarom',
      'v.versie',
      'v.actor',
      'v.vastgelegd_op',
      'm.weergavenaam',
      'a.uitkomst',
      'a.reden',
      'a.actor as afgehandeld_door',
      'a.vastgelegd_op as afgehandeld_op',
      'n.weergavenaam as naam_afgehandeld',
    ])
    .orderBy('v.id', 'desc');

type Rij = Awaited<ReturnType<ReturnType<typeof alleVoorstellen>['execute']>>[number];

const voorstelUit = (r: Rij): Voorstelrij => ({
  voorstel: {
    nummer: Number(r.id),
    controle: parseControle(r.controle),
    soort: soortUit(r.soort),
    ingangsdag: kalenderdatum(r.geldt_van),
    waarom: r.waarom,
    versie: Number(r.versie),
    door: r.actor,
    afhandeling: r.uitkomst === null ? null : uitkomstUit(r.uitkomst),
  },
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
    laatsteVoorstel: (controle) => eerste(alleVoorstellen(trx).where('v.controle', '=', controle)),
    voorstel: (nummer) => eerste(alleVoorstellen(trx).where('v.id', '=', String(nummer))),
    doeVoorstel: ({ controle, soort, ingangsdag, waarom, versie }) =>
      alsInrichting(() =>
        trx.insertInto('voorstel').values({ controle, soort, geldt_van: ingangsdag, waarom, versie }).execute(),
      ),
    trekVoorstelIn: (nummer) => alsInrichting(() => handelAf(nummer, 'ingetrokken')),
    wijsVoorstelAf: (nummer, reden) => alsGoedkeuring(() => handelAf(nummer, 'afgewezen', reden)),
    keurVoorstelGoed: ({ nummer, controle, soort, ingangsdag }) =>
      alsGoedkeuring(async () => {
        await handelAf(nummer, 'goedgekeurd');
        await trx
          .insertInto('controle')
          .values({
            controle,
            geldt_van: ingangsdag,
            aan: soort === 'uitzetten' ? false : null,
            voorstel: String(nummer),
          })
          .execute();
      }),
  };
}
