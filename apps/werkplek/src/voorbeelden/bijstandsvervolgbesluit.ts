import { type Bijstandsvervolgbesluit, vervolgbesluitSchema } from '../bff/bijstandsvervolgbesluit';
import { terVaststellingTerugvorderen } from './bijstandsbesluit-ter-vaststelling';
import { nogTeVersturen, terugvorderen } from './bijstandsvervolg';
import { kopBekendgemaakt } from './bijstandszaakkop';

// Voorbeelden van het besluit na een toekenning (`GET /api/inkomen/aanvragen/:id/vervolgbesluit`, R-068 en R-070 van inkomen; Nora uit V-I8). Alleen
// synthetisch, met vaste datums. Elke andere export dan `schema` is een voorbeeld.

export const schema = vervolgbesluitSchema;

const { tekst } = terVaststellingTerugvorderen;
const { kern } = tekst;
if (kern.soort !== 'terugvordering') throw new Error('Voorbeeld zonder terugvordering');

export const vervolgbesluitLeeg: Bijstandsvervolgbesluit = {
  zaakkop: terugvorderen.zaakkop,
  aanvraag: terugvorderen.aanvraag,
  zaaknummer: terugvorderen.zaaknummer,
  aan: 'Nora Synthetisch',
  volgnummer: 2,
  stand: 'geen concept',
  versie: 0,
  opgeslagenOp: null,
  belet: null,
  vervolg: terugvorderen.vervolg,
  kern: null,
  motivering: '',
  feit: 6,
  veranderd: false,
  inrichtingVeranderd: false,
  ingesteld: true,
  teruggestuurd: null,
  tekst: null,
  eerder: [],
};
export const vervolgbesluitAangeboden: Bijstandsvervolgbesluit = {
  ...vervolgbesluitLeeg,
  stand: 'wacht op vaststellen',
  versie: 1,
  opgeslagenOp: '2027-05-11T09:15:00.000Z',
  kern,
  motivering: tekst.motivering,
  tekst,
};
export const vervolgbesluitTeruggestuurd: Bijstandsvervolgbesluit = {
  ...vervolgbesluitAangeboden,
  stand: 'teruggestuurd',
  teruggestuurd: {
    reden: 'Synthetische reden: schrijf ook wat de inwoner zelf zei.',
    op: '2027-05-12T13:00:00.000Z',
  },
};
/** Na het opslaan kwam er een gegeven bij. */
export const vervolgbesluitVeranderd: Bijstandsvervolgbesluit = {
  ...vervolgbesluitAangeboden,
  stand: 'concept',
  feit: 7,
  veranderd: true,
  tekst: null,
};
const vastgesteld = { ...tekst, kenmerk: 'B-2027-000019', dagtekening: '2027-05-13' };
export const vervolgbesluitVersturen: Bijstandsvervolgbesluit = {
  ...vervolgbesluitAangeboden,
  stand: 'vastgesteld, nog te versturen',
  vervolg: nogTeVersturen.vervolg,
  tekst: vastgesteld,
};
/** Het besluit is bekend. Er is niets meer terug te vorderen. */
export const vervolgbesluitBekend: Bijstandsvervolgbesluit = {
  ...vervolgbesluitLeeg,
  zaakkop: kopBekendgemaakt,
  volgnummer: 3,
  belet: 'niets terug te vorderen',
  vervolg: nogTeVersturen.vervolg,
  eerder: [
    {
      volgnummer: 2,
      tekst: vastgesteld,
      bekendmaking: { kanaal: 'post', bekendgemaaktOp: '2027-05-14', bezwaarTot: '2027-06-25', eerder: [] },
    },
  ],
};
/** De inwoner heeft het geld van de toekenning nog niet. */
export const vervolgbesluitNietBetaald: Bijstandsvervolgbesluit = {
  ...vervolgbesluitLeeg,
  belet: 'betaling niet uitgevoerd',
};
