import { type Bijstandsdossier, bijstandsdossierSchema } from '../bff/bijstandsdossier';
import { bijstandszaakBesloten } from './bijstandszaak';
import { kopBekendgemaakt } from './bijstandszaakkop';

// Voorbeelden van het dossier van een aanvraag (`GET /api/inkomen/aanvragen/:id/dossier`, R-071 van inkomen; Nora uit V-I15). Alleen synthetisch, met vaste
// datums; de categorie is die uit `infra/inrichting/polderveen.json`. Elke andere export dan `schema` is een voorbeeld.

export const schema = bijstandsdossierSchema;

/** Er staat niets meer open. */
export const dossierTeSluiten: Bijstandsdossier = {
  zaakkop: { ...kopBekendgemaakt, sluitenNodig: true },
  aanvraag: bijstandszaakBesloten.id,
  zaaknummer: bijstandszaakBesloten.zaaknummer,
  geslotenOp: null,
  openstaand: [],
  sluitenVanaf: '2027-04-22',
  bezwaarTot: '2027-05-03',
  bewaring: null,
};

/** Alles wat het sluiten kan tegenhouden. */
export const dossierNogOpen: Bijstandsdossier = {
  ...dossierTeSluiten,
  zaakkop: { ...kopBekendgemaakt, vervolgNodig: true },
  openstaand: ['besluit niet bekendgemaakt', 'betaling niet uitgevoerd', 'mail niet verstuurd', 'open taak'],
  sluitenVanaf: null,
};

export const dossierGesloten: Bijstandsdossier = {
  ...dossierTeSluiten,
  zaakkop: kopBekendgemaakt,
  geslotenOp: '2027-04-22T09:30:00.000Z',
  sluitenVanaf: null,
  bewaring: {
    categorie: { nummer: '8.1', omschrijving: 'Uitkering of inkomensvoorziening verstrekt' },
    grondslag: 'Selectielijst gemeenten 2020, 8.1',
    termijn: { jaren: 10 },
    vroegsteDagVanVernietigen: '2037-04-22',
    houdtTegen: null,
  },
};

/** Er is teruggevorderd: het dossier blijft staan. */
export const dossierMetVordering: Bijstandsdossier = {
  ...dossierGesloten,
  bewaring:
    dossierGesloten.bewaring === null || dossierGesloten.bewaring === 'geen categorie'
      ? dossierGesloten.bewaring
      : { ...dossierGesloten.bewaring, houdtTegen: 'vordering' },
};

/** De gemeente heeft voor dit resultaat geen bewaartermijn. */
export const dossierZonderCategorie: Bijstandsdossier = { ...dossierGesloten, bewaring: 'geen categorie' };
