import type {
  Aanbieder,
  Aanbod,
  Aanbodregel,
  Aanbodwijziging,
  Gevolgen,
  Jeugdproduct,
  Product,
  Productvan,
  Voorziening,
} from './bff/aanbod';
import { datum } from './opmaak';

// Wat de beheerder met het aanbod kan doen (R-075, ADR-0052), in woorden: per handeling welke velden erbij horen, wat er naar de API gaat, en wat er
// in de vraag vooraf staat. Het formulier staat in `Aanbodformulier.tsx`, de lijsten in `BeheerAanbodScherm.tsx`. De API toetst alles.

export type Veldnaam = 'naam' | 'agbCode' | 'aanbieder' | 'categorie' | 'code' | 'ingangsdag' | 'laatsteDag';
export type Invoer = Readonly<Record<Veldnaam, string>>;
export const LEEG: Invoer = {
  naam: '',
  agbCode: '',
  aanbieder: '',
  categorie: '',
  code: '',
  ingangsdag: '',
  laatsteDag: '',
};

export interface Handeling {
  /** Uniek binnen het formulier. */
  sleutel: string;
  /** Hoe de keuze heet als er meer kan. */
  keuze: string;
  velden: readonly Veldnaam[];
  begin?: Partial<Invoer>;
  wijziging: (invoer: Invoer) => Aanbodwijziging;
  /** De vraag vooraf, en wat er dan gebeurt, in hele zinnen. */
  vraag: (invoer: Invoer) => string;
  watErGebeurt: (invoer: Invoer) => readonly string[];
  ja: string;
  /** De bevestiging achteraf. */
  klaar: (invoer: Invoer) => string;
  /** Raakt geen besluiten: dan staat er vooraf geen aantal. */
  zonderGevolgen?: true;
}

export const aanbiedernaam = ({ aanbieders }: Aanbod, id: string | null): string =>
  aanbieders.find((a) => a.id === id)?.naam ?? 'een onbekende aanbieder';

/** "02 Begeleiding", of alleen de code als de lijst haar niet kent. */
export const categorienaam = ({ categorieen }: Aanbod, code: string): string => {
  const naam = categorieen.find((c) => c.code === code)?.naam;
  return naam === undefined ? `categorie ${code}` : `${code} ${naam}`;
};

export const productnaam = (aanbod: Aanbod, { categorie, code }: Pick<Product, 'categorie' | 'code'>): string =>
  `${categorienaam(aanbod, categorie)}, code ${code}`;

const LOOPT_DOOR = 'Hulp die al is toegekend, loopt gewoon door.';

/** De regels over wat er al gepland staat, zodat niemand een eerdere keuze over het hoofd ziet. */
function overGepland(gepland: Voorziening['gepland'], ingangsdag: string): string[] {
  const later = gepland.find((g) => g.ingangsdag > ingangsdag);
  return [
    ...(gepland.some((g) => g.ingangsdag === ingangsdag) ? ['Wat er al voor deze dag gepland staat, vervalt.'] : []),
    ...(later === undefined ? [] : [`Op ${datum(later.ingangsdag)} gaat daarna in wat er al gepland staat.`]),
  ];
}

const wasEnWordt = (was: string | undefined, wordt: string): string =>
  was === wordt ? `blijft “${wordt}”` : was === undefined ? `wordt “${wordt}”` : `“${was}” wordt “${wordt}”`;

/** Wat er geldt vlak voordat iets op deze dag ingaat. */
const geldtVoor = (
  { nu, gepland }: Pick<Voorziening, 'nu' | 'gepland'>,
  ingangsdag: string,
): Omit<Product, 'laatsteDag'> | undefined => gepland.findLast((g) => g.ingangsdag < ingangsdag) ?? nu ?? undefined;

const INGANG = `Dit telt voor nieuwe besluiten over hulp die op of na deze dag ingaat. ${LOOPT_DOOR}`;

/** Een laatste dag geven, verzetten of weghalen, en wat gepland staat intrekken: voor een product van de Wmo en van Jeugd gelijk. */
function rondHetProduct(naam: string, van: Productvan, { nu, gepland }: Pick<Voorziening, 'nu' | 'gepland'>) {
  const uit: Handeling[] = [];
  if (nu !== null) {
    uit.push({
      sleutel: 'laatste-dag',
      keuze: nu.laatsteDag === null ? 'Een laatste dag geven' : 'De laatste dag verzetten',
      velden: ['laatsteDag'],
      begin: { laatsteDag: nu.laatsteDag ?? '' },
      wijziging: ({ laatsteDag }) => ({ soort: 'laatste dag product', van, laatsteDag }),
      vraag: ({ laatsteDag }) => `${naam}: stoppen na ${datum(laatsteDag)}?`,
      watErGebeurt: ({ laatsteDag }) => [
        `Nieuwe hulp kan ingaan tot en met ${datum(laatsteDag)}.`,
        LOOPT_DOOR,
        ...(van.domein === 'wmo' ? ['Een inwoner kan de voorziening daarna nog wel aanvragen.'] : []),
      ],
      ja: 'Ja, vastleggen',
      klaar: ({ laatsteDag }) => `Vastgelegd: de laatste dag van ${naam} is ${datum(laatsteDag)}.`,
    });
  }
  if (nu !== null && nu.laatsteDag !== null) {
    uit.push({
      sleutel: 'zonder-laatste-dag',
      keuze: 'De laatste dag weghalen',
      velden: [],
      wijziging: () => ({ soort: 'laatste dag product', van, laatsteDag: null }),
      vraag: () => `Laatste dag van ${naam} weghalen?`,
      watErGebeurt: () => ['Er kan dan weer nieuwe hulp ingaan, zonder einde.'],
      ja: 'Ja, weghalen',
      klaar: () => `Vastgelegd: ${naam} heeft geen laatste dag meer.`,
    });
  }
  for (const { ingangsdag } of gepland) {
    uit.push({
      sleutel: `intrekken-${ingangsdag}`,
      keuze: `De wijziging van ${datum(ingangsdag)} intrekken`,
      velden: [],
      wijziging: () => ({ soort: 'geplande wijziging intrekken', van, ingangsdag }),
      vraag: () => `${naam}: wijziging van ${datum(ingangsdag)} intrekken?`,
      watErGebeurt: () => ['Op die dag verandert er dan niets. Wat er daarvoor geldt, blijft gelden.'],
      ja: 'Ja, intrekken',
      klaar: () => `De wijziging van ${datum(ingangsdag)} van ${naam} gaat niet door.`,
    });
  }
  return uit;
}

export function voorVoorziening(aanbod: Aanbod, voorziening: Voorziening): Handeling[] {
  const { id, naam, nu, gepland, aangevraagd } = voorziening;
  const van: Productvan = { domein: 'wmo', voorziening: id };
  const nuOfStraks = nu ?? gepland[0];
  return [
    {
      sleutel: 'product',
      keuze: 'Een andere aanbieder of een ander product',
      velden: ['aanbieder', 'categorie', 'code', 'ingangsdag'],
      ...(nuOfStraks && {
        begin: { aanbieder: nuOfStraks.aanbieder, categorie: nuOfStraks.categorie, code: nuOfStraks.code },
      }),
      wijziging: ({ aanbieder, categorie, code, ingangsdag }) => ({
        soort: 'product wijzigen',
        voorziening: id,
        aanbieder,
        categorie,
        code,
        ingangsdag,
      }),
      vraag: ({ ingangsdag }) => `${naam} wijzigen vanaf ${datum(ingangsdag)}?`,
      watErGebeurt: ({ aanbieder, categorie, code, ingangsdag }) => {
        const was = geldtVoor(voorziening, ingangsdag);
        return [
          `Aanbieder: ${wasEnWordt(was && aanbiedernaam(aanbod, was.aanbieder), aanbiedernaam(aanbod, aanbieder))}.`,
          `Product: ${wasEnWordt(was && productnaam(aanbod, was), productnaam(aanbod, { categorie, code: code.trim() }))}.`,
          INGANG,
          ...overGepland(gepland, ingangsdag),
        ];
      },
      ja: 'Ja, wijzigen',
      klaar: ({ ingangsdag }) => `Vastgelegd: ${naam} wijzigt op ${datum(ingangsdag)}.`,
    },
    ...rondHetProduct(naam, van, voorziening),
    ...(aangevraagd
      ? []
      : [
          {
            sleutel: 'naam',
            zonderGevolgen: true,
            keuze: 'De naam verbeteren',
            velden: ['naam'],
            begin: { naam },
            wijziging: (invoer) => ({ soort: 'voorziening hernoemen', voorziening: id, naam: invoer.naam }),
            vraag: () => `Naam van ${naam} verbeteren?`,
            watErGebeurt: (invoer) => [
              `“${naam}” wordt “${invoer.naam.trim()}”. Een inwoner ziet dat meteen.`,
              'Vraagt iemand de voorziening aan, dan ligt de naam vast.',
            ],
            ja: 'Ja, verbeteren',
            klaar: (invoer) => `Vastgelegd: de voorziening heet nu ${invoer.naam.trim()}.`,
          } satisfies Handeling,
        ]),
  ];
}

export const nieuweVoorziening = (aanbod: Aanbod): Handeling => ({
  sleutel: 'nieuwe-voorziening',
  zonderGevolgen: true,
  keuze: 'Voorziening toevoegen',
  velden: ['naam', 'aanbieder', 'categorie', 'code', 'ingangsdag'],
  wijziging: ({ naam, aanbieder, categorie, code, ingangsdag }) => ({
    soort: 'voorziening toevoegen',
    naam,
    aanbieder,
    categorie,
    code,
    ingangsdag,
  }),
  vraag: ({ naam }) => `Voorziening ${naam.trim()} toevoegen?`,
  watErGebeurt: ({ aanbieder, categorie, code, ingangsdag }) => [
    `${aanbiedernaam(aanbod, aanbieder)} levert ${productnaam(aanbod, { categorie, code: code.trim() })}. De hulp kan ingaan vanaf ${datum(ingangsdag)}.`,
    'Een inwoner kan de voorziening meteen aanvragen, ook als de hulp pas later kan ingaan.',
    'Een voorziening gaat niet meer weg. Je kunt het product wel een laatste dag geven.',
  ],
  ja: 'Ja, toevoegen',
  klaar: ({ naam }) => `Vastgelegd: de voorziening ${naam.trim()} staat in het aanbod.`,
});

const jeugdproduct = (
  aanbod: Aanbod,
  handeling: Pick<Handeling, 'sleutel' | 'keuze' | 'velden' | 'begin'>,
  welke: (invoer: Invoer) => Jeugdproduct,
): Handeling => ({
  ...handeling,
  wijziging: (invoer) => ({
    soort: 'jeugdproduct wijzigen',
    aanbieder: welke(invoer).aanbieder,
    code: invoer.code,
    ingangsdag: invoer.ingangsdag,
  }),
  vraag: (invoer) =>
    `Product van ${aanbiedernaam(aanbod, welke(invoer).aanbieder)} vastleggen vanaf ${datum(invoer.ingangsdag)}?`,
  watErGebeurt: (invoer) => {
    const nu = welke(invoer);
    return [
      `Productcode: ${wasEnWordt(geldtVoor(nu, invoer.ingangsdag)?.code, invoer.code.trim())}.`,
      INGANG,
      ...overGepland(nu.gepland, invoer.ingangsdag),
    ];
  },
  ja: 'Ja, vastleggen',
  klaar: (invoer) =>
    `Vastgelegd: ${aanbiedernaam(aanbod, welke(invoer).aanbieder)} levert ambulante jeugdhulp met code ${invoer.code.trim()} vanaf ${datum(invoer.ingangsdag)}.`,
});

export function voorJeugdproduct(aanbod: Aanbod, product: Jeugdproduct): Handeling[] {
  const { aanbieder, nu, gepland } = product;
  return [
    jeugdproduct(
      aanbod,
      {
        sleutel: 'product',
        keuze: 'Een andere productcode',
        velden: ['code', 'ingangsdag'],
        begin: { code: (nu ?? gepland[0])?.code ?? '' },
      },
      () => product,
    ),
    ...rondHetProduct(aanbiedernaam(aanbod, aanbieder), { domein: 'jeugd', aanbieder }, product),
  ];
}

export const nieuwJeugdproduct = (aanbod: Aanbod): Handeling =>
  jeugdproduct(
    aanbod,
    {
      sleutel: 'nieuw-jeugdproduct',
      keuze: 'Aanbieder voor Jeugd toevoegen',
      velden: ['aanbieder', 'code', 'ingangsdag'],
    },
    ({ aanbieder }) => ({ aanbieder, nu: null, gepland: [] }),
  );

export function voorAanbieder({ id, naam, laatsteDag: nu }: Aanbieder): Handeling[] {
  return [
    {
      sleutel: 'laatste-dag',
      keuze: nu === null ? 'Een laatste dag geven' : 'De laatste dag verzetten',
      velden: ['laatsteDag'],
      begin: { laatsteDag: nu ?? '' },
      wijziging: ({ laatsteDag }) => ({ soort: 'laatste dag aanbieder', aanbieder: id, laatsteDag }),
      vraag: ({ laatsteDag }) => `${naam}: stoppen na ${datum(laatsteDag)}?`,
      watErGebeurt: ({ laatsteDag }) => [
        `Nieuwe hulp van ${naam} kan ingaan tot en met ${datum(laatsteDag)}, voor alles wat deze aanbieder levert.`,
        LOOPT_DOOR,
        'Kies zo nodig per voorziening een andere aanbieder vanaf de dag erna.',
      ],
      ja: 'Ja, vastleggen',
      klaar: ({ laatsteDag }) => `Vastgelegd: de laatste dag van ${naam} is ${datum(laatsteDag)}.`,
    },
    ...(nu === null
      ? []
      : [
          {
            sleutel: 'zonder-laatste-dag',
            keuze: 'De laatste dag weghalen',
            velden: [],
            wijziging: () => ({ soort: 'laatste dag aanbieder', aanbieder: id, laatsteDag: null }),
            vraag: () => `Laatste dag van ${naam} weghalen?`,
            watErGebeurt: () => ['Er kan dan weer nieuwe hulp van deze aanbieder ingaan, zonder einde.'],
            ja: 'Ja, weghalen',
            klaar: () => `Vastgelegd: ${naam} heeft geen laatste dag meer.`,
          } satisfies Handeling,
        ]),
    {
      sleutel: 'naam',
      zonderGevolgen: true,
      keuze: 'De naam verbeteren',
      velden: ['naam'],
      begin: { naam },
      wijziging: (invoer) => ({ soort: 'aanbieder hernoemen', aanbieder: id, naam: invoer.naam }),
      vraag: () => `Naam van ${naam} verbeteren?`,
      watErGebeurt: (invoer) => [
        `“${naam}” wordt “${invoer.naam.trim()}”. De AGB-code blijft gelijk.`,
        'Gaat het om een andere organisatie, voeg die dan toe als nieuwe aanbieder.',
      ],
      ja: 'Ja, verbeteren',
      klaar: (invoer) => `Vastgelegd: de aanbieder heet nu ${invoer.naam.trim()}.`,
    },
  ];
}

export const NIEUWE_AANBIEDER: Handeling = {
  sleutel: 'nieuwe-aanbieder',
  zonderGevolgen: true,
  keuze: 'Aanbieder toevoegen',
  velden: ['naam', 'agbCode'],
  wijziging: ({ naam, agbCode }) => ({ soort: 'aanbieder toevoegen', naam, agbCode }),
  vraag: ({ naam }) => `Aanbieder ${naam.trim()} toevoegen?`,
  watErGebeurt: ({ agbCode }) => [
    `De berichten over nieuwe hulp gaan straks naar AGB-code ${agbCode.trim()}. Controleer hem goed: daarna ligt hij vast.`,
    'Een aanbieder gaat niet meer weg. Je kunt hem wel een laatste dag geven.',
  ],
  ja: 'Ja, toevoegen',
  klaar: ({ naam }) =>
    `Vastgelegd: ${naam.trim()} staat bij de aanbieders. Koppel hem nu aan een voorziening of aan Jeugd.`,
};

/**
 * Wat de wijziging nu met lopend werk doet. Alleen aantallen: de beheerder ziet geen zaken. "Hoogstens", want een besluit dat al om een andere reden
 * verviel, zoals een nieuw verslag, telt mee (ADR-0052).
 */
export const gevolgenInWoorden = ({ vervallen, zonderBesluit }: Gevolgen): string[] => [
  vervallen === 0
    ? 'Er vervalt geen aangeboden besluit.'
    : vervallen === 1
      ? 'Hoogstens één aangeboden besluit vervalt. De consulent moet het opnieuw bekijken en aanbieden.'
      : `Hoogstens ${vervallen} aangeboden besluiten vervallen. De consulent moet ze opnieuw bekijken en aanbieden.`,
  // Bij Jeugd telt de API de aanvragen niet.
  ...(zonderBesluit === null || zonderBesluit === 0
    ? []
    : [`Voor ${zonderBesluit === 1 ? 'één aanvraag' : `${zonderBesluit} aanvragen`} is er nog geen besluit.`]),
];

const laatsteDagInWoorden = (dag: string | null): string =>
  dag === null ? 'geen laatste dag meer' : `laatste dag ${datum(dag)}`;

/** Eén wijziging uit de geschiedenis, in woorden. */
export function wijzigingInWoorden(aanbod: Aanbod, regel: Aanbodregel): string {
  const { onderdeel, soort, naam, naamOud, laatsteDag, laatsteDagOud } = regel;
  if (onderdeel === 'aanbieder' || onderdeel === 'voorziening') {
    const wie = `${onderdeel === 'aanbieder' ? 'Aanbieder' : 'Voorziening'} ${naam ?? 'zonder naam'}`;
    if (soort === 'verwijderd') return `${wie} verwijderd`;
    if (soort !== 'gewijzigd') {
      return [wie, regel.agbCode && `AGB-code ${regel.agbCode}`, laatsteDag && laatsteDagInWoorden(laatsteDag)]
        .filter(Boolean)
        .join(', ');
    }
    const anders = [
      ...(naamOud === naam ? [] : [`heette ${naamOud ?? 'nog niets'}`]),
      ...(laatsteDagOud === laatsteDag ? [] : [laatsteDagInWoorden(laatsteDag)]),
    ];
    return `${wie}: ${anders.join(', ') || 'gewijzigd'}`;
  }
  const waar =
    onderdeel === 'jeugdproduct'
      ? 'Ambulante jeugdhulp'
      : (aanbod.voorzieningen.find((v) => v.id === regel.voorziening)?.naam ?? 'Onbekende voorziening');
  const wie = aanbiedernaam(aanbod, regel.aanbieder);
  if (soort === 'ingetrokken')
    return `${waar}: geplande wijziging ingetrokken${onderdeel === 'jeugdproduct' ? `, ${wie}` : ''}`;
  const product = productnaam(aanbod, { categorie: regel.categorie ?? '', code: regel.code ?? '' });
  return [
    `${waar}: ${wie}, ${product}`,
    laatsteDag && laatsteDagInWoorden(laatsteDag),
    soort === 'verwijderd' && 'verwijderd',
  ]
    .filter(Boolean)
    .join(', ');
}
