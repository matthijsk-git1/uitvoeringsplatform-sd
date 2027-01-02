import { toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import type { Afwijzingsgrond, Bijstandsbesluittekst } from './bff/bijstandsbesluit';
import type { Vervolgfeit } from './bff/bijstandsvervolg';
import type {
  Aanvulling,
  Beslissing,
  Bijstandswerkvoorraad,
  Bijstandszaak,
  Bijstandszaakkop,
  Documentsoort,
} from './bff/inkomen';
import { datum } from './opmaak';

// Bijzondere bijstand in woorden (R-061 tot en met R-063 van inkomen). De regels en de datums komen uit de API; hier alleen hoe de consulent ze leest.

/** Zolang de gemeente op stukken wacht, staat de termijn stil en is de laatste dag nog niet bekend (R-061). */
export const besluitUiterlijk = (beslissing: Beslissing | null): string => {
  // Over terugvorderen vroeg niemand een besluit aan (R-070).
  if (beslissing === null) return 'geen termijn, gaat over terugvorderen';
  return beslissing.staatStil ? 'staat stil, wacht op stukken' : datum(beslissing.einddatum);
};

/** Voor niet behandelen telt de vroegste dag: het einde van de beslistermijn, of vier weken na de laatste dag voor de stukken (R-063 en R-068). */
export const isEerderBekend = (
  beslissing: Beslissing | null,
  bekendTotEnMet: string | null,
): bekendTotEnMet is string => bekendTotEnMet !== null && beslissing !== null && bekendTotEnMet < beslissing.einddatum;

export const voorstelUiterlijk = (beslissing: Beslissing | null, bekendTotEnMet: string | null): string =>
  isEerderBekend(beslissing, bekendTotEnMet) ? datum(bekendTotEnMet) : besluitUiterlijk(beslissing);

export const LEEFVORMTEKST: Readonly<Record<NonNullable<Bijstandszaak['antwoorden']['leefvorm']>, string>> = {
  alleen: 'woont alleen',
  'met partner': 'met een partner',
  'met kind': 'met een kind of kinderen, zonder partner',
  'met anderen': 'met iemand anders',
};

/** Waarom een medewerker de aanvraag buiten het systeem behandelt (R-062). */
export const BUITEN_DE_ROUTE: Readonly<Record<Bijstandszaak['buitenDeRoute'][number], string>> = {
  'niet alleenstaand': 'De inwoner woont niet alleen.',
  'jonger dan 21': 'De inwoner was op de dag van aanvraag jonger dan 21 jaar.',
  pensioenleeftijd: 'De inwoner had op de dag van aanvraag de pensioenleeftijd.',
  'leeftijd niet te bepalen': 'De leeftijd op de dag van aanvraag is niet te bepalen.',
  'kantoor vraagt betaling': 'Het kantoor van de advocaat vraagt om het geld zelf te krijgen.',
  'partner jonger dan 21': 'De partner was op de dag van aanvraag jonger dan 21 jaar.',
  'partner pensioenleeftijd': 'De partner had op de dag van aanvraag de pensioenleeftijd.',
  'leeftijd partner niet te bepalen': 'De leeftijd van de partner op de dag van aanvraag is niet te bepalen.',
  'zaak tussen partners':
    'De rechtszaak is tussen de inwoner en de partner. Over de partner is niets vastgelegd, en die krijgt geen bericht.',
  'eerst een gesprek':
    'De inwoner wil eerst met een medewerker praten over de partner. Over de partner is niets vastgelegd, en die krijgt geen bericht.',
  'andere draagkrachtperiode':
    'De inwoner of de partner heeft al een lopende draagkrachtperiode, alleen of met iemand anders.',
  'leefvorm past niet bij partner': 'Er staat een partner bij de aanvraag, maar de inwoner woont niet met een partner.',
  'partner stemt niet in': 'De partner is het niet eens met de aanvraag.',
};

/** Hoe de aanvraag binnenkwam (R-097). */
export const WEGTEKST: Readonly<Record<Bijstandszaak['weg'], string>> = {
  portaal: 'via het portaal',
  post: 'op papier, per post',
  balie: 'op papier, aan de balie',
};

export const DOCUMENTTEKST: Readonly<Record<Documentsoort, string>> = {
  'besluit van de Raad': 'Besluit van de Raad voor Rechtsbijstand',
  'bewijs van inkomen': 'Bewijs van inkomen',
  'nota van de advocaat': 'Nota van de advocaat',
  'opgave woonsituatie': 'Opgave van de woonsituatie',
  'opgave vermogen': 'Opgave van het vermogen',
  'opgave rekeningnummer': 'Opgave van het rekeningnummer',
  'toestemming partner': 'Toestemming van de partner',
  'aanvraag op papier': 'Aanvraag op papier',
  'bewijs van teruggave': 'Bewijs dat de inwoner geld terugkreeg',
};

/** Hoe het met de vraag om stukken staat (R-063). */
export function aanvulstand({ stand, uiterlijk }: Pick<Aanvulling, 'stand' | 'uiterlijk'>): string {
  if (stand === 'compleet') return 'Alles waar je om vroeg is binnen.';
  if (stand === 'wacht') return `De inwoner kan de stukken sturen tot en met ${datum(uiterlijk)}.`;
  return `De inwoner kon de stukken sturen tot en met ${datum(uiterlijk)}. Nog niet alles is binnen.`;
}

/** Waarom de gemeente afwijst (R-068), voor de medewerker; wat de inwoner leest, komt uit de API. */
const AFWIJZING: Readonly<Record<Afwijzingsgrond, string>> = {
  kosten: 'de inwoner heeft deze kosten niet',
  noodzaak: 'de kosten zijn niet noodzakelijk',
  omstandigheden: 'de kosten komen niet voort uit bijzondere omstandigheden',
  'te laat': 'de aanvraag was te laat, en de omstandigheden vragen geen uitzondering',
  draagkracht: 'de inwoner kan de kosten volgens de berekening zelf betalen',
  drempelbedrag: 'de kosten komen niet boven het drempelbedrag uit',
};

export function besluitInWoorden(kern: Bijstandsbesluittekst['kern']): string {
  switch (kern.soort) {
    case 'toekenning':
      return `Toekennen: ${toonBedrag(kern.bedrag)}`;
    case 'afwijzing':
      return `Afwijzen: ${AFWIJZING[kern.grond]}`;
    case 'niet behandelen':
      return `Niet behandelen: ${ontbrekend(kern.stukken)}`;
    case 'terugvordering':
      return `Terugvorderen: ${toonBedrag(kern.bedrag)} van hoogstens ${toonBedrag(kern.hoogstens)}`;
    case 'afzien van terugvordering':
      return `Afzien van terugvordering van hoogstens ${toonBedrag(kern.hoogstens)}`;
  }
}

/** Wat er na de toekenning bekend werd (R-070), in één zin. */
export function vervolgfeitInWoorden(feit: Vervolgfeit): string {
  const verbeterd = feit.gecorrigeerd ? ' (later verbeterd)' : '';
  const opDag = datum(feit.geldtVanaf);
  switch (feit.soort) {
    case 'eigen bijdrage':
      return `Nieuw besluit van de Raad van ${opDag}: eigen bijdrage ${toonBedrag(feit.bedrag)}${verbeterd}.`;
    case 'teruggave':
      return `De ${feit.betaaldDoor} betaalde op ${opDag} ${toonBedrag(feit.bedrag)} terug, volgens: ${feit.stuk}${verbeterd}.`;
    case 'toevoeging ingetrokken':
      return `Toevoeging ingetrokken vanaf ${opDag}: ${feit.reden}${verbeterd}.`;
  }
}

/** "a", "a en b" of "a, b en c". */
export const opsomming = (delen: readonly string[]): string =>
  delen.length < 2 ? delen.join('') : `${delen.slice(0, -1).join(', ')} en ${delen.at(-1)}`;

/** Welke gevraagde stukken er niet zijn. */
export const ontbrekend = (stukken: readonly Documentsoort[]): string =>
  `${opsomming(stukken.map((s) => (s.startsWith('opgave ') ? DOCUMENTTEKST[s].toLowerCase() : s)))} ${stukken.length === 1 ? 'ontbreekt' : 'ontbreken'}`;

/** Een bedrag in centen zoals het in een invoerveld staat. */
export const alsInvoer = (centen: number): string => (centen / 100).toFixed(2).replace('.', ',');

/** Een percentage dat in honderdste procenten vastligt (ADR-0048). */
export const procent = (honderdsten: number): string => `${(honderdsten / 100).toLocaleString('nl-NL')}%`;

/** Wat er in de kolom Stand kan staan, op volgorde van het werk. */
export const WERKSTANDEN = [
  'toegewezen',
  'in behandeling',
  'besluit in concept',
  'besluit wacht op vaststellen',
  'besluit teruggestuurd',
  'besluit nog te versturen',
  'besluit bekendgemaakt',
  'ander rekeningnummer nodig',
  'wijziging na het besluit',
  'dossier te sluiten',
] as const;

/** Heeft een aanvraag geen termijn terwijl die niet stilstaat, dan is het besluit bekendgemaakt of het dossier gesloten (R-061). */
export const termijnstandVanBijstand = ({
  beslissing,
  termijn,
}: Pick<Bijstandswerkvoorraad[number], 'beslissing' | 'termijn'>): 'loopt' | 'staat stil' | 'geen' => {
  if (termijn !== null) return 'loopt';
  return beslissing.staatStil ? 'staat stil' : 'geen';
};

/** De stand van de aanvraag, tot er een besluit in voorbereiding is: dan die van het besluit. */
export const werkstand = ({
  stand,
  besluit,
  rekeningnummerNodig,
  vervolgNodig,
  sluitenNodig,
}: Pick<
  Bijstandswerkvoorraad[number],
  'stand' | 'besluit' | 'rekeningnummerNodig' | 'vervolgNodig' | 'sluitenNodig'
>): string =>
  ({
    'geen concept': stand,
    concept: 'besluit in concept',
    'wacht op vaststellen': 'besluit wacht op vaststellen',
    teruggestuurd: 'besluit teruggestuurd',
    'vastgesteld, nog te versturen': 'besluit nog te versturen',
    // De inwoner heeft het geld niet gekregen (R-069), er veranderde iets na de toekenning (R-070), of er is al een maand niets meer te doen (R-071).
    bekendgemaakt: rekeningnummerNodig
      ? 'ander rekeningnummer nodig'
      : vervolgNodig
        ? 'wijziging na het besluit'
        : sluitenNodig
          ? 'dossier te sluiten'
          : 'besluit bekendgemaakt',
  })[besluit];

/**
 * Is het eerste besluit vastgesteld, ook als de brief nog op de post moet? Dan verandert er niets meer aan de beoordeling en de berekening; wat de gemeente daarna
 * hoort, hoort bij "Na het besluit" (R-068 en R-070 van inkomen). De API weigert het ook.
 */
export const isVastgesteld = ({ besluit }: Pick<Bijstandszaakkop, 'besluit'>): boolean =>
  besluit === 'vastgesteld, nog te versturen' || besluit === 'bekendgemaakt';
