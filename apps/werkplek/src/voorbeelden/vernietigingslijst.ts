import { type Vernietigingslijst, vernietigingslijstSchema } from '../bff/vernietigingslijst';

// Voorbeelden van de vernietigingslijst, zoals de BFF ze geeft (`GET /api/vernietigingslijst`). Alleen synthetisch,
// met vaste datums. De componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk
// door `schema`.

export const schema = vernietigingslijstSchema;

const CATEGORIE = { nummer: '8.1.1', omschrijving: 'Wmo-voorziening verstrekt' };
const GRONDSLAG = 'Wmo 2015 art. 5.3.4';

/** Twee zaken voorbij de vroegste dag, de vroegste eerst: één wacht op controle, één heeft akkoord en geen
 * vastgelegde einddatum. */
export const tweeZaken: Vernietigingslijst = {
  peildatum: '2042-03-02',
  zaken: [
    {
      zaak: 'M-4',
      zaaknummer: '2026-000004',
      categorie: CATEGORIE,
      grondslag: GRONDSLAG,
      laatsteWijziging: '2026-12-18',
      vroegsteDagVanVernietigen: '2041-12-18',
      toegekendTot: '2027-12-17',
      stand: 'wacht op controle',
    },
    {
      zaak: 'M-9',
      zaaknummer: '2026-000009',
      categorie: CATEGORIE,
      grondslag: GRONDSLAG,
      laatsteWijziging: '2027-02-01',
      vroegsteDagVanVernietigen: '2042-02-01',
      toegekendTot: null,
      stand: 'akkoord',
    },
  ],
};

/** Na een akkoord op M-4: beide zaken hebben akkoord. */
export const beideAkkoord: Vernietigingslijst = {
  ...tweeZaken,
  zaken: tweeZaken.zaken.map((z) => ({ ...z, stand: 'akkoord' as const })),
};

/** Na het uitzonderen van M-4: alleen M-9 staat nog op de lijst. */
export const naUitzonderen: Vernietigingslijst = { ...tweeZaken, zaken: tweeZaken.zaken.slice(1) };

/** Geen zaak voorbij de bewaartermijn. */
export const leeg: Vernietigingslijst = { peildatum: '2026-12-21', zaken: [] };
