import { type Jeugdwerkvoorraad, jeugdwerkvoorraadSchema } from '../bff/jeugd';

// Voorbeelden van de werkvoorraad van een jeugdconsulent (`GET /api/jeugd/werkvoorraad`, R-041 van jeugd). Alleen
// synthetisch, met vaste datums en op 16 maart 2027 bekeken; de uitleg is die van R-038. De componenttests en het schermenboek lezen dezelfde
// voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke andere export hier is een voorbeeld.

export const schema = jeugdwerkvoorraadSchema;

/** Drie aanvragen: één in behandeling, één nog op te pakken, en één waarvan de beslisdatum niet te berekenen is. */
export const jeugdwerkvoorraad: Jeugdwerkvoorraad = [
  {
    id: 'JA-2',
    zaaknummer: '2026-000042',
    weg: 'portaal',
    datumVanOntvangst: '2027-02-02',
    voorziening: 'ambulante jeugdhulp',
    beslissing: {
      einddatum: '2027-03-30',
      uitleg:
        'De gemeente beslist uiterlijk op 30 maart 2027: acht weken na de aanvraag van 2 februari 2027 (Algemene wet bestuursrecht, art. 4:13).',
      staatStil: false,
    },
    termijn: { status: 'let op', resterendeDagen: 14 },
    stand: 'in behandeling',
    besluit: 'geen concept',
    taken: ['andere ouder'],
    wachtOp: 'consulent',
  },
  {
    id: 'JA-1',
    zaaknummer: '2026-000041',
    weg: 'portaal',
    datumVanOntvangst: '2027-02-08',
    voorziening: 'ambulante jeugdhulp',
    beslissing: {
      einddatum: '2027-04-05',
      uitleg:
        'De gemeente beslist uiterlijk op 5 april 2027: acht weken na de aanvraag van 8 februari 2027 (Algemene wet bestuursrecht, art. 4:13).',
      staatStil: false,
    },
    termijn: { status: 'ruim', resterendeDagen: 20 },
    stand: 'toegewezen',
    besluit: 'geen concept',
    taken: [],
    wachtOp: 'consulent',
  },
  {
    id: 'JA-9',
    zaaknummer: '2026-000049',
    weg: 'portaal',
    datumVanOntvangst: '2028-12-20',
    voorziening: 'ambulante jeugdhulp',
    beslissing: {
      einddatum: null,
      uitleg: 'De uiterste datum van het besluit is voor deze aanvraag niet te berekenen.',
      staatStil: false,
    },
    termijn: null,
    stand: 'toegewezen',
    besluit: 'geen concept',
    taken: [],
    wachtOp: 'consulent',
  },
];

/** De gemeente vroeg de ouder om een aanvulling (R-094): de termijn staat stil en de ouder is aan zet. */
export const jeugdwerkvoorraadStaatStil: Jeugdwerkvoorraad = jeugdwerkvoorraad.slice(1, 2).map((a) => ({
  ...a,
  beslissing: {
    einddatum: null,
    uitleg:
      'De gemeente wacht op een aanvulling van de aanvraag. Daarom staat de termijn om te beslissen stil vanaf 18 februari 2027. De dagen waarop de gemeente wacht, komen erbij (Algemene wet bestuursrecht, art. 4:15).',
    staatStil: true,
  },
  termijn: { status: 'staat stil', resterendeDagen: null },
  stand: 'in behandeling',
  wachtOp: 'inwoner',
}));

/** Eén aanvraag waarover al is besloten, met de twee taken die de consulent zelf afsluit. */
export const jeugdwerkvoorraadMetBesluit: Jeugdwerkvoorraad = jeugdwerkvoorraad.slice(0, 1).map((a) => ({
  ...a,
  termijn: null,
  besluit: 'bekendgemaakt',
  taken: ['bevoegdheid veranderd', 'bekendmaking aan de andere ouder'],
}));

/** Eén aanvraag die met een verwijzing van een arts begon (R-111): de termijn is die van het antwoord aan de aanbieder. */
export const jeugdwerkvoorraadNaVerwijzing: Jeugdwerkvoorraad = jeugdwerkvoorraad.slice(0, 2).map((a, i) => ({
  ...a,
  ...(i === 0
    ? {
        weg: 'verwijzing',
        datumVanOntvangst: '2027-03-15',
        beslissing: {
          einddatum: '2027-03-22',
          uitleg:
            'De aanbieder moet uiterlijk op 22 maart 2027 een toewijzing of een antwoord hebben: vijf werkdagen na het verzoek van 15 maart 2027 (iJw 3.2, OP274).',
          staatStil: false,
        },
        termijn: { status: 'let op', resterendeDagen: 6 },
        taken: ['gezag vaststellen'],
      }
    : {}),
}));

const [letOp, ruim, onbekend] = jeugdwerkvoorraad;
if (!letOp || !ruim || !onbekend) throw new Error('De voorbeelden van de werkvoorraad ontbreken');

const regelVoorDag = (nummer: number, uiterlijk: string, ontvangen: string) => ({
  id: `JA-${nummer}`,
  zaaknummer: `2026-${String(nummer).padStart(6, '0')}`,
  datumVanOntvangst: ontvangen,
  beslissing: {
    einddatum: uiterlijk,
    uitleg: 'De gemeente beslist uiterlijk acht weken na de aanvraag. (synthetisch)',
    staatStil: false,
  },
});

/** Twintig aanvragen in de volgorde van de API: elke termijnstatus, zonder einddatum bijna onderaan en besloten onderaan. */
export const groteJeugdwerkvoorraad: Jeugdwerkvoorraad = [
  {
    ...letOp,
    ...regelVoorDag(101, '2027-03-12', '2027-01-15'),
    termijn: { status: 'verstreken', resterendeDagen: -4 },
    taken: [],
  },
  {
    ...letOp,
    ...regelVoorDag(102, '2027-03-16', '2027-01-19'),
    termijn: { status: 'vandaag', resterendeDagen: 0 },
    taken: ['besluit teruggestuurd'],
  },
  letOp,
  ruim,
  ...Array.from({ length: 14 }, (_, i) => ({
    ...ruim,
    ...regelVoorDag(201 + i, `2027-04-${12 + i}`, `2027-02-${15 + i}`),
    termijn: { status: 'ruim' as const, resterendeDagen: 27 + i },
    stand: 'in behandeling' as const,
    // Het besluit is aangeboden: de besluitvormer is aan zet (R-041 van jeugd).
    ...(i % 5 === 1 ? { besluit: 'wacht op vaststellen' as const, wachtOp: 'besluitvormer' as const } : {}),
  })),
  onbekend,
  {
    ...letOp,
    ...regelVoorDag(103, '2027-03-08', '2027-01-11'),
    termijn: null,
    besluit: 'bekendgemaakt',
    taken: ['bekendmaking aan de andere ouder'],
  },
];

export const legeJeugdwerkvoorraad: Jeugdwerkvoorraad = [];
