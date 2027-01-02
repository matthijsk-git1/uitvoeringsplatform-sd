import { type Jeugdverwijzingstoets, jeugdverwijzingstoetsSchema } from '../bff/jeugdverwijzing';
import { jeugdzaakBuitenHetPlatform, jeugdzaakNaVerwijzing, jeugdzaakNaVerwijzingGetoetst } from './jeugdzaak';

// De toets van een verwijzing (`GET` en `PUT /api/jeugd/aanvragen/:id/verwijzing`, R-113 van jeugd). Alleen synthetisch. Elke andere export dan
// `schema` is een voorbeeld.

export const schema = jeugdverwijzingstoetsSchema;

const [nieuw, getoetst, buiten] = [
  jeugdzaakNaVerwijzing,
  jeugdzaakNaVerwijzingGetoetst,
  jeugdzaakBuitenHetPlatform,
].map((zaak) => zaak.verwijzing);
if (!nieuw || !getoetst || !buiten) throw new Error('Het voorbeeld van een verwijzing ontbreekt');

export const legeVerwijzingstoets: Jeugdverwijzingstoets = {
  aanvraag: 'JA-1',
  zaaknummer: '2026-000041',
  versie: 0,
  opgeslagenOp: null,
  toets: {
    verwijzing: null,
    verwijzingToelichting: null,
    contract: null,
    contractToelichting: null,
    woonplaatsToelichting: null,
  },
  woonplaats: null,
  onbeantwoord: nieuw.onbeantwoord,
  houdtTegen: null,
  verwijzing: nieuw,
  bekend: { leeftijd: 7, product: 'levert het gevraagde product', looptAl: false },
};

/** Drie keer ja: toekennen kan. */
export const volledigeVerwijzingstoets: Jeugdverwijzingstoets = {
  ...legeVerwijzingstoets,
  versie: 1,
  opgeslagenOp: '2027-03-16T10:15:00.000Z',
  toets: {
    verwijzing: true,
    verwijzingToelichting: 'De brief van de huisarts zit bij de documenten. (synthetisch)',
    contract: true,
    contractToelichting: null,
    woonplaatsToelichting: null,
  },
  woonplaats: { uitkomst: 'in deze gemeente', grond: 'woonadres' },
  onbeantwoord: [],
  verwijzing: getoetst,
};

/** De aanbieder levert het product niet, en er loopt al hulp: het past niet, dus toekennen kan niet. */
export const verwijzingstoetsDieTegenhoudt: Jeugdverwijzingstoets = {
  ...volledigeVerwijzingstoets,
  versie: 2,
  toets: {
    ...volledigeVerwijzingstoets.toets,
    contract: false,
    contractToelichting: 'Dit product staat niet in het contract van deze aanbieder. (synthetisch)',
  },
  houdtTegen: 'past niet binnen het contract',
  verwijzing: { ...getoetst, toetsHoudtTegen: 'past niet binnen het contract' },
  bekend: { leeftijd: 7, product: 'levert deze hulp niet', looptAl: true },
};

/** Een andere verwijzer dan een arts: er valt hier niets te toetsen. */
export const verwijzingstoetsBuitenHetPlatform: Jeugdverwijzingstoets = { ...legeVerwijzingstoets, verwijzing: buiten };
