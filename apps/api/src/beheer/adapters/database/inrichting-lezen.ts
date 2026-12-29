import { leesParameters } from '../../../inkomen/adapters/database/parameters.js';
import type { Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { DOMEINEN, type Domein } from '../../../autorisatie/domain/doelomschrijving.js';
import { geldendOp } from '../../../berichtenverkeer/domain/aanbod.js';
import { JEUGDVOORZIENINGEN } from '../../../jeugd/domain/voorziening.js';
import { vandaagInNederland } from '../../../klok.js';
import { perTeam, regelversies } from '../../../wmo-melding/adapters/database/verdeelregel-lezen.js';
import { geldendeVersie } from '../../../wmo-melding/domain/verdeelregel.js';
import { leesOndertekening } from '../../../ondertekening/adapters/database/ondertekening-lezen.js';
import { leesSignaalgrenzen } from '../../../signaalgrens/adapters/database/signaalgrens-lezen.js';
import { grensOp, KADERS, TERMIJNEN } from '../../../signaalgrens/domain/signaalgrens.js';
import type { Inrichtingsrijen, Instelling, VerdeelregelRij } from '../../application/poorten.js';
import { type Aanbodstand, periodenVan, type Productvan } from '../../domain/aanbod-wijzigen.js';
import { aanbodopslag } from './aanbod-opslag.js';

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
    .select(['toets', 'voorbereider_mag_vaststellen', 'melden_namens_ander', 'gemeentecode'])
    .executeTakeFirst();
  if (rij === undefined) return null;
  if (rij.toets !== 'altijd' && rij.toets !== 'nooit') throw new Error(`Onbekende toets: ${JSON.stringify(rij.toets)}`);
  const ondertekening = [];
  for (const domein of DOMEINEN) ondertekening.push({ domein, ...(await leesOndertekening(trx, domein)) });
  return {
    toets: rij.toets,
    voorbereiderMagVaststellen: rij.voorbereider_mag_vaststellen,
    ondertekening,
    meldenNamensAnder: rij.melden_namens_ander,
    gemeentecode: rij.gemeentecode,
  };
}

/** Elk team van de Wmo, met de regel die het verdelen vandaag gebruikt. Zonder regel verdeelt het niet automatisch. */
async function verdeelregels(trx: Transaction<Schema>): Promise<VerdeelregelRij[]> {
  const teams = await trx.selectFrom('team').select(['id', 'naam']).where('domein', '=', 'wmo').execute();
  const versies = perTeam(await regelversies(trx));
  const wijken = await trx
    .selectFrom('verdeelregel_wijk as w')
    .leftJoin('medewerker as m', 'm.id', 'w.consulent')
    .select(['w.regel', 'w.versie', 'w.wijkcode', 'w.consulent', 'm.weergavenaam'])
    .execute();
  const vandaag = vandaagInNederland();
  return teams.map((team) => {
    const regel = geldendeVersie(versies.get(team.id) ?? [], vandaag);
    return {
      team,
      soort: regel?.soort ?? 'geen',
      versie: regel?.versie ?? null,
      wijken: wijken
        .filter((w) => w.regel === regel?.id && w.versie === regel.versie)
        .map((w) => ({ wijkcode: w.wijkcode, consulent: { id: w.consulent, naam: w.weergavenaam } })),
    };
  });
}

/** Van de domeinen die de gemeente gebruikt: een domein zonder team voor nieuwe zaken staat uit (AUD-017). */
async function signaalgrenzen(trx: Transaction<Schema>): Promise<Inrichtingsrijen['signaalgrenzen']> {
  const teams = await trx
    .selectFrom('gemeente_instelling')
    .select(['wmo_team as wmo', 'jeugdteam as jeugd', 'inkomensteam as inkomen'])
    .executeTakeFirst();
  const rijen = await leesSignaalgrenzen(trx);
  const vandaag = vandaagInNederland();
  return TERMIJNEN.filter((t) => (teams?.[KADERS[t].domein] ?? null) !== null).map((termijn) => ({
    termijn,
    dagen: grensOp(rijen, termijn, vandaag),
  }));
}

/** De producten voor hulp die vandaag ingaat; wat later ingaat, staat bij het aanbod (R-075). */
function productenVanVandaag(aanbod: Aanbodstand): Inrichtingsrijen['producten'] {
  const vandaag = vandaagInNederland();
  const naam = new Map([...aanbod.aanbieders, ...aanbod.voorzieningen].map((x) => [x.id, x.naam]));
  const alle: { van: Productvan; voorziening: string }[] = [
    ...aanbod.voorzieningen.map((v) => ({
      van: { domein: 'wmo' as const, voorziening: v.id },
      voorziening: v.naam,
    })),
    ...aanbod.aanbieders.map((a) => ({
      van: { domein: 'jeugd' as const, aanbieder: a.id },
      voorziening: JEUGDVOORZIENINGEN[0].naam,
    })),
  ];
  return alle.flatMap(({ van, voorziening }) => {
    const nu = geldendOp(periodenVan(aanbod, van), vandaag);
    if (nu === undefined) return [];
    const { aanbieder, categorie, code, laatsteDag } = nu;
    return [
      { domein: van.domein, voorziening, aanbieder: naam.get(aanbieder) ?? aanbieder, categorie, code, laatsteDag },
    ];
  });
}

export async function leesInrichting(trx: Transaction<Schema>): Promise<Inrichtingsrijen> {
  const aanbod = await aanbodopslag(trx).aanbod();
  const categorieen = await trx
    .selectFrom('bewaarcategorie')
    .select(['domein', 'nummer', 'omschrijving', 'bewaartermijn_jaren', 'bewaartermijn_weken', 'grondslag'])
    .execute();
  return {
    instelling: await instelling(trx),
    voorzieningen: [
      ...aanbod.voorzieningen.map(({ naam }) => ({ domein: 'wmo' as const, naam })),
      ...JEUGDVOORZIENINGEN.map(({ naam }) => ({ domein: 'jeugd' as const, naam })),
    ],
    producten: productenVanVandaag(aanbod),
    aanbieders: aanbod.aanbieders.map(({ naam, agbCode, laatsteDag }) => ({ naam, agbCode, laatsteDag })),
    bewaartermijnen: categorieen.map(({ domein, bewaartermijn_jaren: jaren, bewaartermijn_weken: weken, ...rest }) => ({
      domein: domeinUit(domein),
      jaren,
      weken,
      ...rest,
    })),
    parameters: await leesParameters(trx),
    verdeelregels: await verdeelregels(trx),
    signaalgrenzen: await signaalgrenzen(trx),
    wijzigingen: await trx.selectFrom('inrichting_laatst_gewijzigd').select(['tabel', 'veld', 'tijdstip']).execute(),
  };
}
