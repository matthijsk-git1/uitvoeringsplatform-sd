import { dossiersTeVernietigenSchema, type TeVernietigenDossier } from '../bff/bijstandsvernietiging';

// Voorbeelden van de vernietigingslijst van bijzondere bijstand (`GET /api/inkomen/vernietigingslijst`, R-073 van inkomen; Nora uit V-I31). Alleen synthetisch,
// met vaste datums; de categorieën zijn die uit `infra/inrichting/polderveen.json`. Elke andere export dan `schema` is een voorbeeld.

export const schema = dossiersTeVernietigenSchema;

const VERSTREKT = { nummer: '8.1', omschrijving: 'Uitkering of inkomensvoorziening verstrekt' };
const GEWEIGERD = { nummer: '8.2', omschrijving: 'Uitkering of inkomensvoorziening geweigerd' };

const nora: TeVernietigenDossier = {
  id: 'IA-4',
  zaaknummer: '2027-000004',
  categorie: VERSTREKT,
  grondslag: 'Selectielijst gemeenten 2020, 8.1',
  geslotenOp: '2027-04-22',
  vroegsteDagVanVernietigen: '2037-04-22',
  stand: 'wacht op controle',
};

/** Een toekenning en een afwijzing die op controle wachten, en een dossier met akkoord. */
export const dossiersTeVernietigen: readonly TeVernietigenDossier[] = [
  {
    ...nora,
    id: 'IA-9',
    zaaknummer: '2032-000009',
    categorie: GEWEIGERD,
    grondslag: 'Selectielijst gemeenten 2020, 8.2',
    geslotenOp: '2032-03-01',
    vroegsteDagVanVernietigen: '2037-03-01',
    stand: 'akkoord',
  },
  nora,
  { ...nora, id: 'IA-7', zaaknummer: '2027-000007', geslotenOp: '2027-05-06', vroegsteDagVanVernietigen: '2037-05-06' },
];

/** Nora na een akkoord. */
export const noraAkkoord: readonly TeVernietigenDossier[] = [{ ...nora, stand: 'akkoord' }];

export const nietsTeVernietigen: readonly TeVernietigenDossier[] = [];
