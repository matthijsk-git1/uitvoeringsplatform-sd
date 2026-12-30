import { sql, type Transaction } from 'kysely';
import {
  type Productkolommen,
  PRODUCTKOLOMMEN,
  productrijUit,
} from '../../../berichtenverkeer/adapters/database/productrijen.js';
import type { Schema } from '../../../database/schema.js';
import { JEUGDVOORZIENINGEN } from '../../../jeugd/domain/voorziening.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type { Aanbodwijzigingsrij, Beheeropslag, SoortAanbodwijziging } from '../../application/poorten.js';
import type { NieuwProduct, Productvan } from '../../domain/aanbod-wijzigen.js';
import { namenBijWijziging } from './naam-bij-wijziging.js';

// Het aanbod van een gemeente lezen en vastleggen, als teambeheer_<gemeente> (R-075; migratie 0119). De ingangsdag en de laatste dag bewaakt de
// database ook. De PoC kent bij Jeugd één voorziening (R-037 van jeugd): een product van Jeugd hoort daarom alleen bij een aanbieder.

const JEUGDVOORZIENING = JEUGDVOORZIENINGEN[0].id;
const datumOfNull = (waarde: string | null) => (waarde === null ? null : kalenderdatum(waarde));

const producten = (rijen: readonly Productkolommen[], van: (rij: Productkolommen) => Productvan) =>
  rijen.map((rij) => ({ van: van(rij), ...productrijUit(rij) }));

const SOORTEN: Readonly<Record<string, SoortAanbodwijziging>> = {
  beginstand: 'beginstand',
  toevoegen: 'toegevoegd',
  wijzigen: 'gewijzigd',
  verwijderen: 'verwijderd',
};
const ONDERDELEN: Readonly<Record<string, Aanbodwijzigingsrij['onderdeel']>> = {
  aanbieder: 'aanbieder',
  voorziening: 'voorziening',
  voorziening_product: 'product',
  jeugdproduct: 'jeugdproduct',
};

function uit<T>(lijst: Readonly<Record<string, T>>, waarde: string): T {
  const gevonden = lijst[waarde];
  if (gevonden === undefined) throw new Error(`Onbekende wijziging van het aanbod: ${JSON.stringify(waarde)}`);
  return gevonden;
}

async function legProductVast(trx: Transaction<Schema>, product: NieuwProduct): Promise<void> {
  const { van, aanbieder, categorie, code, geldtVan, laatsteDag, ingetrokken } = product;
  const rij = { aanbieder, categorie, code, geldt_van: geldtVan, laatste_dag: laatsteDag, ingetrokken };
  if (van.domein === 'wmo') {
    await trx
      .insertInto('voorziening_product')
      .values({ voorziening: van.voorziening, ...rij })
      .execute();
  } else {
    await trx
      .insertInto('jeugdproduct')
      .values({ voorziening: JEUGDVOORZIENING, ...rij })
      .execute();
  }
}

export const aanbodopslag = (
  trx: Transaction<Schema>,
): Pick<
  Beheeropslag,
  'vergrendelAanbod' | 'aanbod' | 'aanbodwijzigingen' | 'aangebodenProducten' | 'legAanbodVast'
> => ({
  vergrendelAanbod: async () => {
    await sql`select pg_advisory_xact_lock(hashtextextended('aanbod', 0))`.execute(trx);
  },
  aanbod: async () => {
    const aanbieders = await trx.selectFrom('aanbieder').select(['id', 'naam', 'agb_code', 'laatste_dag']).execute();
    const voorzieningen = await trx
      .selectFrom('voorziening as v')
      .leftJoin('aanvraag_per_voorziening as a', (join) =>
        join.onRef('a.voorziening', '=', 'v.id').on('a.domein', '=', 'wmo'),
      )
      .select(['v.id', 'v.naam', 'a.aantal', 'a.zonder_besluit'])
      .execute();
    const wmo = await trx.selectFrom('voorziening_product').select(PRODUCTKOLOMMEN).execute();
    const jeugd = await trx
      .selectFrom('jeugdproduct')
      .select(PRODUCTKOLOMMEN)
      .where('voorziening', '=', JEUGDVOORZIENING)
      .execute();
    const instelling = await trx.selectFrom('gemeente_instelling').select('jeugdteam').executeTakeFirst();
    return {
      aanbieders: aanbieders.map((a) => ({
        id: a.id,
        naam: a.naam,
        agbCode: a.agb_code,
        laatsteDag: datumOfNull(a.laatste_dag),
      })),
      voorzieningen: voorzieningen.map((v) => ({
        id: v.id,
        naam: v.naam,
        aanvragen: v.aantal ?? 0,
        zonderBesluit: v.zonder_besluit ?? 0,
      })),
      producten: [
        ...producten(wmo, ({ voorziening }) => ({ domein: 'wmo', voorziening })),
        ...producten(jeugd, ({ aanbieder }) => ({ domein: 'jeugd', aanbieder })),
      ],
      jeugd: (instelling?.jeugdteam ?? null) !== null,
    };
  },
  // Alleen de view van migratie 0119; op de geschiedenis zelf heeft deze rol geen rechten.
  aanbodwijzigingen: async (hoogstens) => {
    const rijen = await trx
      .selectFrom('aanbod_wijziging as w')
      .leftJoin(namenBijWijziging(trx, 'm'), 'm.id', 'w.actor')
      .selectAll('w')
      .select('m.weergavenaam')
      .orderBy('w.id', 'desc')
      .limit(hoogstens)
      .execute();
    return rijen.map((r) => ({
      tijdstip: r.tijdstip,
      door: r.actor !== null && r.actortype === 'medewerker' ? { id: r.actor, naam: r.weergavenaam } : null,
      soort: r.ingetrokken ? 'ingetrokken' : uit(SOORTEN, r.soort),
      onderdeel: uit(ONDERDELEN, r.tabel),
      voorziening: r.voorziening,
      aanbieder: r.aanbieder,
      naam: r.naam,
      naamOud: r.naam_oud,
      agbCode: r.agb_code,
      categorie: r.categorie,
      code: r.code,
      ingangsdag: datumOfNull(r.geldt_van),
      laatsteDag: datumOfNull(r.laatste_dag),
      laatsteDagOud: datumOfNull(r.laatste_dag_oud),
    }));
  },
  aangebodenProducten: async () => {
    const rijen = await trx.selectFrom('aangeboden_product').selectAll().execute();
    return rijen.flatMap((r) => {
      // Een besluit van Jeugd zonder aanbieder is niet aan te bieden; zo'n rij zou bij geen product horen.
      if (r.domein === 'jeugd' && r.aanbieder === null) return [];
      const van: Productvan =
        r.domein === 'jeugd' && r.aanbieder !== null
          ? { domein: 'jeugd', aanbieder: r.aanbieder }
          : { domein: 'wmo', voorziening: r.voorziening };
      const aanbod =
        r.aanbieder === null || r.categorie === null || r.code === null
          ? null
          : { aanbieder: r.aanbieder, categorie: r.categorie, code: r.code };
      return [{ van, aanbod, ingangsdatum: datumOfNull(r.ingangsdatum), aantal: r.aantal }];
    });
  },
  legAanbodVast: async (vastleggingen) => {
    for (const v of vastleggingen) {
      switch (v.wat) {
        case 'nieuwe aanbieder':
          await trx.insertInto('aanbieder').values({ id: v.id, naam: v.naam, agb_code: v.agbCode }).execute();
          break;
        case 'aanbieder':
          await trx
            .updateTable('aanbieder')
            .set({
              ...(v.naam === undefined ? {} : { naam: v.naam }),
              ...(v.laatsteDag === undefined ? {} : { laatste_dag: v.laatsteDag }),
            })
            .where('id', '=', v.id)
            .execute();
          break;
        case 'nieuwe voorziening':
          await trx.insertInto('voorziening').values({ id: v.id, naam: v.naam }).execute();
          break;
        case 'voorziening':
          await trx.updateTable('voorziening').set({ naam: v.naam }).where('id', '=', v.id).execute();
          break;
        case 'product':
          await legProductVast(trx, v.product);
          break;
      }
    }
  },
});
