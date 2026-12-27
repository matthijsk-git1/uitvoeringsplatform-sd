import { type Bijstandswerkvoorraad, bijstandswerkvoorraadSchema } from '../bff/inkomen';

// Voorbeelden van de werkvoorraad van een inkomensconsulent (`GET /api/inkomen/werkvoorraad`, R-072 van inkomen). Alleen synthetisch, met vaste
// datums; de uitleg is die van R-061. De componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door
// `schema`. Elke andere export hier is een voorbeeld.

export const schema = bijstandswerkvoorraadSchema;

/** Drie aanvragen: één in behandeling, één nog op te pakken en buiten de route, en één waarvan de termijn stilstaat. */
export const bijstandswerkvoorraad: Bijstandswerkvoorraad = [
  {
    id: 'IA-2',
    zaaknummer: '2027-000012',
    datumVanOntvangst: '2027-02-01',
    beslissing: {
      einddatum: '2027-03-29',
      uitleg:
        'De gemeente beslist uiterlijk op 29 maart 2027: acht weken na de aanvraag van 1 februari 2027 (Algemene wet bestuursrecht, art. 4:13).',
      staatStil: false,
    },
    termijn: { status: 'let op', resterendeDagen: 7 },
    stand: 'in behandeling',
    buitenDeRoute: [],
    besluit: 'geen concept',
    rekeningnummerNodig: false,
    vervolgNodig: false,
    sluitenNodig: false,
    wachtOp: 'consulent',
  },
  {
    id: 'IA-1',
    zaaknummer: '2027-000007',
    datumVanOntvangst: '2027-02-08',
    beslissing: {
      einddatum: '2027-04-05',
      uitleg:
        'De gemeente beslist uiterlijk op 5 april 2027: acht weken na de aanvraag van 8 februari 2027 (Algemene wet bestuursrecht, art. 4:13).',
      staatStil: false,
    },
    termijn: { status: 'let op', resterendeDagen: 14 },
    stand: 'toegewezen',
    buitenDeRoute: ['niet alleenstaand'],
    besluit: 'geen concept',
    rekeningnummerNodig: false,
    vervolgNodig: false,
    sluitenNodig: false,
    wachtOp: 'consulent',
  },
  {
    id: 'IA-3',
    zaaknummer: '2027-000015',
    datumVanOntvangst: '2027-02-09',
    beslissing: {
      einddatum: '2027-04-12',
      uitleg:
        'De gemeente wacht op stukken. Daarom staat de termijn om te beslissen stil vanaf 16 februari 2027. De dagen waarop de gemeente wacht, komen erbij (Algemene wet bestuursrecht, art. 4:15).',
      staatStil: true,
    },
    termijn: null,
    stand: 'in behandeling',
    buitenDeRoute: [],
    besluit: 'geen concept',
    rekeningnummerNodig: false,
    vervolgNodig: false,
    sluitenNodig: false,
    wachtOp: 'inwoner',
  },
];

/** Hoe het met het besluit staat (R-068): teruggestuurd, nog te versturen en bekendgemaakt. */
export const werkvoorraadMetBesluiten: Bijstandswerkvoorraad = [
  ...bijstandswerkvoorraad.slice(0, 1).map((a) => ({ ...a, besluit: 'teruggestuurd' as const })),
  ...bijstandswerkvoorraad.slice(1, 2).map((a) => ({
    ...a,
    stand: 'in behandeling' as const,
    buitenDeRoute: [],
    besluit: 'wacht op vaststellen' as const,
    wachtOp: 'besluitvormer' as const,
  })),
  ...bijstandswerkvoorraad.slice(1, 2).map((a) => ({
    ...a,
    id: 'IA-4',
    zaaknummer: '2027-000003',
    stand: 'in behandeling' as const,
    buitenDeRoute: [],
    besluit: 'bekendgemaakt' as const,
    termijn: null,
    wachtOp: 'uitkeringsadministrateur' as const,
  })),
];

export const legeBijstandswerkvoorraad: Bijstandswerkvoorraad = [];

/** Twintig aanvragen: genoeg om te zoeken, te filteren en te bladeren. */
export const groteBijstandswerkvoorraad: Bijstandswerkvoorraad = Array.from({ length: 20 }, (_, i) => {
  const [eerste, tweede, stil] = bijstandswerkvoorraad;
  if (!eerste || !tweede || !stil) throw new Error('De voorbeelden van de werkvoorraad ontbreken');
  return {
    ...(i < 4 ? eerste : i < 16 ? tweede : stil),
    id: `IA-${100 + i}`,
    zaaknummer: `2027-${String(i + 1).padStart(6, '0')}`,
  };
});
