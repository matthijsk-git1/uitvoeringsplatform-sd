import { leesParameters } from '../../../inkomen/adapters/database/parameters.js';
import type { Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { DOMEINEN, type Domein } from '../../../autorisatie/domain/doelomschrijving.js';
import { JEUGDVOORZIENINGEN, jeugdvoorziening } from '../../../jeugd/domain/voorziening.js';
import type { Inrichtingsrijen, Instelling, VerdeelregelRij } from '../../application/poorten.js';

// De inrichting van een gemeente lezen (R-050, AUD-014), als teambeheer_<gemeente> (migratie 0078). Alleen lezen. De voorzieningen van
// Jeugd staan niet in de database: ze zijn voor elke gemeente gelijk (R-037 van jeugd).

function domeinUit(waarde: string): Domein {
  const domein = DOMEINEN.find((d): d is Domein => d === waarde);
  if (domein === undefined) throw new Error(`Onbekend domein in de inrichting: ${JSON.stringify(waarde)}`);
  return domein;
}

async function instelling(trx: Transaction<Schema>): Promise<Instelling | null> {
  const rij = await trx
    .selectFrom('gemeente_instelling')
    .select(['toets', 'voorbereider_mag_vaststellen', 'functie', 'mandaatbesluit', 'jeugd_functie'])
    .select([
      'jeugd_mandaatbesluit',
      'inkomen_functie',
      'inkomen_mandaatbesluit',
      'melden_namens_ander',
      'gemeentecode',
    ])
    .executeTakeFirst();
  if (rij === undefined) return null;
  if (rij.toets !== 'altijd' && rij.toets !== 'nooit') throw new Error(`Onbekende toets: ${JSON.stringify(rij.toets)}`);
  return {
    toets: rij.toets,
    voorbereiderMagVaststellen: rij.voorbereider_mag_vaststellen,
    ondertekening: [
      { domein: 'wmo', functie: rij.functie, mandaatbesluit: rij.mandaatbesluit },
      { domein: 'jeugd', functie: rij.jeugd_functie, mandaatbesluit: rij.jeugd_mandaatbesluit },
      { domein: 'inkomen', functie: rij.inkomen_functie, mandaatbesluit: rij.inkomen_mandaatbesluit },
    ],
    meldenNamensAnder: rij.melden_namens_ander,
    gemeentecode: rij.gemeentecode,
  };
}

/** Per team de hoogste versie: dezelfde die het verdelen gebruikt (`verdeelregelVan` in `verdeel-opslag.ts`). Een team dat stopte, heeft er geen. */
async function verdeelregels(trx: Transaction<Schema>): Promise<VerdeelregelRij[]> {
  const regels = await trx
    .selectFrom('verdeelregel as r')
    .innerJoin('team as t', 't.id', 'r.team')
    .distinctOn('r.team')
    .select(['r.id', 'r.versie', 'r.soort', 't.id as team', 't.naam'])
    .orderBy('r.team')
    .orderBy('r.versie', 'desc')
    .execute();
  const wijken = await trx
    .selectFrom('verdeelregel_wijk as w')
    .leftJoin('medewerker as m', 'm.id', 'w.consulent')
    .select(['w.regel', 'w.versie', 'w.wijkcode', 'w.consulent', 'm.weergavenaam'])
    .execute();
  const geldend = regels.filter(({ soort }) => soort !== 'geen');
  return geldend.map(({ id, versie, soort, team, naam }) => {
    if (soort !== 'wijk' && soort !== 'caseload') throw new Error(`Onbekende verdeelregel: ${JSON.stringify(soort)}`);
    return {
      id,
      team: { id: team, naam },
      soort,
      versie,
      wijken: wijken
        .filter((w) => w.regel === id && w.versie === versie)
        .map((w) => ({ wijkcode: w.wijkcode, consulent: { id: w.consulent, naam: w.weergavenaam } })),
    };
  });
}

export async function leesInrichting(trx: Transaction<Schema>): Promise<Inrichtingsrijen> {
  const wmoVoorzieningen = await trx.selectFrom('voorziening').select('naam').execute();
  const wmoProducten = await trx
    .selectFrom('voorziening_product as p')
    .innerJoin('voorziening as v', 'v.id', 'p.voorziening')
    .innerJoin('aanbieder as a', 'a.id', 'p.aanbieder')
    .select(['v.naam as voorziening', 'a.naam as aanbieder', 'p.categorie', 'p.code', 'p.laatste_dag'])
    .execute();
  const jeugdproducten = await trx
    .selectFrom('jeugdproduct as p')
    .innerJoin('aanbieder as a', 'a.id', 'p.aanbieder')
    .select(['p.voorziening', 'a.naam as aanbieder', 'p.categorie', 'p.code', 'p.laatste_dag'])
    .execute();
  const categorieen = await trx
    .selectFrom('bewaarcategorie')
    .select(['domein', 'nummer', 'omschrijving', 'bewaartermijn_jaren', 'bewaartermijn_weken', 'grondslag'])
    .execute();
  return {
    instelling: await instelling(trx),
    voorzieningen: [
      ...wmoVoorzieningen.map(({ naam }) => ({ domein: 'wmo' as const, naam })),
      ...JEUGDVOORZIENINGEN.map(({ naam }) => ({ domein: 'jeugd' as const, naam })),
    ],
    producten: [
      ...wmoProducten.map(({ laatste_dag: laatsteDag, ...p }) => ({ domein: 'wmo' as const, ...p, laatsteDag })),
      ...jeugdproducten.map(({ laatste_dag: laatsteDag, ...p }) => ({
        domein: 'jeugd' as const,
        ...p,
        laatsteDag,
        voorziening: jeugdvoorziening(p.voorziening)?.naam ?? p.voorziening,
      })),
    ],
    aanbieders: (await trx.selectFrom('aanbieder').select(['naam', 'agb_code', 'laatste_dag']).execute()).map((a) => ({
      naam: a.naam,
      agbCode: a.agb_code,
      laatsteDag: a.laatste_dag,
    })),
    bewaartermijnen: categorieen.map(({ domein, bewaartermijn_jaren: jaren, bewaartermijn_weken: weken, ...rest }) => ({
      domein: domeinUit(domein),
      jaren,
      weken,
      ...rest,
    })),
    parameters: await leesParameters(trx),
    verdeelregels: await verdeelregels(trx),
    wijzigingen: await trx.selectFrom('inrichting_laatst_gewijzigd').select(['tabel', 'veld', 'tijdstip']).execute(),
  };
}
