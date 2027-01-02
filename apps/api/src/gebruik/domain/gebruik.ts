import type { RolInTeam } from '../../autorisatie/domain/teamrollen.js';
import type { Inhoudfout } from '../../documentinhoud/domain/inhoud.js';
import type { Beoordelingsfout as BijstandBeoordelingsfout } from '../../inkomen/domain/beoordeling.js';
import type { Berekeningsfout } from '../../inkomen/domain/bijstandsberekening.js';
import type { Besluitfout as BijstandBesluitfout } from '../../inkomen/domain/inkomensbesluit.js';
import type { Feitfout } from '../../inkomen/domain/inkomensfeit.js';
import type { Papierfout } from '../../inkomen/domain/papieren-aanvraag.js';
import type { Vervolgbesluitfout } from '../../inkomen/domain/vervolgbesluit.js';
import type { Beoordelingsfout as JeugdBeoordelingsfout } from '../../jeugd/domain/beoordeling.js';
import type { Besluitfout as JeugdBesluitfout } from '../../jeugd/domain/besluit.js';
import type { Toetsfout as JeugdToetsfout } from '../../jeugd/domain/verwijzingstoets.js';
import { dagenTussen, type Kalenderdatum, plusDagen, plusMaanden } from '../../kalender/domain/kalenderdatum.js';
import type { Registratiefout } from '../../wmo-aanvraag/domain/aanvraag.js';
import type { Aanvulverzoekfout, Ontvangstfout } from '../../afwijzen/domain/aanvulling.js';
import type { Reactiefout, Reactieverzoekfout } from '../../afwijzen/domain/reactieverzoek.js';
import type { Uitstelfout } from '../../afwijzen/domain/uitstel.js';
import type { Conceptfout } from '../../wmo-aanvraag/domain/conceptbeschikking.js';
import type { Documentfout } from '../../wmo-melding/domain/document.js';

// R-087 Tellen of schermen en formulieren gebruikt worden (docs/context/wmo-melding/regels.md; ADR-0054; akkoord van Matthijs op 2026-12-30). Eigen
// productregel [P]. Alleen tellers per week voor de hele gemeente: nooit wie, welke zaak of hoe laat. Wat er te tellen is, staat hier als gesloten lijst; een
// nieuw scherm of formulier in de werkplek hoort hier ook bij, en de tests van de werkplek falen zonder. Vandaag komt binnen als parameter.

/** Met minder medewerkers zegt een teller te snel iets over één van hen. */
export const MINSTENS_MEDEWERKERS = 5;

/** Zo is een maand nog te vergelijken met dezelfde maand een jaar eerder. */
const MAANDEN_BEWAREN = 13;

/**
 * De schermen van de werkplek, op hun pad (`App.tsx`), bij de rol die ze gebruikt. Alleen rollen uit een team: van een andere rol weet het platform niet
 * hoeveel medewerkers haar hebben, en dan is de ondergrens niet te toetsen.
 */
export const SCHERMEN = {
  consulent: [
    '/',
    '/afgerond',
    '/taken',
    '/contactmoment',
    '/meldingen/:id',
    '/meldingen/:id/verslag',
    '/meldingen/:id/documenten',
    '/meldingen/:id/besluit',
    '/meldingen/:id/einde',
  ],
  teamleider: [
    '/team',
    '/team/waar-ligt-het-werk',
    '/team/waar-ligt-het-werk/:team/:stap',
    '/team/overdragen',
    '/team/afwezigheid',
    '/vernietigingslijst',
  ],
  jeugdconsulent: [
    '/jeugd',
    '/jeugd/aanvragen/:id',
    '/jeugd/aanvragen/:id/beoordeling',
    '/jeugd/aanvragen/:id/verwijzing',
    '/jeugd/aanvragen/:id/documenten',
    '/jeugd/aanvragen/:id/besluit',
    '/jeugd/aanvragen/:id/einde',
  ],
  jeugdteamleider: [
    '/jeugd/team',
    '/jeugd/team/waar-ligt-het-werk',
    '/jeugd/team/waar-ligt-het-werk/:team/:stap',
    '/jeugd/team/overdragen',
  ],
  inkomensconsulent: [
    '/bijstand',
    '/bijstand/aanvragen/:id',
    '/bijstand/aanvragen/:id/beoordeling',
    '/bijstand/aanvragen/:id/berekening',
    '/bijstand/aanvragen/:id/besluit',
    '/bijstand/aanvragen/:id/betaling',
    '/bijstand/aanvragen/:id/vervolg',
    '/bijstand/aanvragen/:id/vervolgbesluit',
    '/bijstand/aanvragen/:id/dossier',
    // Ook voor de inkomensteamleider (R-097); een scherm telt bij één rol.
    '/bijstand/papieren-aanvraag',
  ],
  inkomensteamleider: [
    '/bijstand/team',
    '/bijstand/team/waar-ligt-het-werk',
    '/bijstand/team/waar-ligt-het-werk/:team/:stap',
    '/bijstand/vernietigingslijst',
  ],
} as const satisfies Readonly<Record<RolInTeam, readonly string[]>>;

/** Waarom opslaan niet lukte, bij elk formulier. */
const ALGEMENE_REDENEN = [
  // De werkplek stuurde niets: een veld was leeg of klopte niet.
  'niet compleet',
  'concept veranderd',
  'even bezet',
  'storing',
  'anders',
] as const;

/** Elke reden van een domein precies één keer: komt er een bij of gaat er een weg, dan faalt de typecheck. */
const redenen = <R extends string>(lijst: Readonly<Record<R, true>>): readonly string[] => Object.keys(lijst);

interface Formulier {
  readonly rol: RolInTeam;
  /** De velden waar iemand kan stoppen. Een naam van een veld, nooit wat erin staat. */
  readonly onderdelen: readonly string[];
  readonly redenen: readonly string[];
}

export const FORMULIEREN = {
  verslag: {
    rol: 'consulent',
    onderdelen: ['inhoud', 'niet van toepassing', 'reden', 'herkomst'],
    redenen: [],
  },
  'aanvraag registreren': {
    rol: 'consulent',
    onderdelen: ['voorziening', 'manier', 'dag van ontvangst'],
    redenen: redenen<Registratiefout>({
      'voorziening ontbreekt': true,
      'onbekende weg': true,
      'dag van ontvangst ontbreekt of is geen datum': true,
      'dag van ontvangst in de toekomst': true,
    }),
  },
  besluit: {
    rol: 'consulent',
    onderdelen: [
      'uitkomst',
      'motivering',
      'ingangsdatum',
      'einddatum',
      'omvang',
      'reden buiten berichtenverkeer',
      'gronden',
      'wat er gevraagd is',
      'dagen van vragen',
      'afwijkende gegevens',
    ],
    redenen: redenen<Conceptfout>({
      'onbekende uitkomst': true,
      'toekenning met gegevens van een afwijzing': true,
      'afwijzing met gegevens van een toekenning': true,
      'niet behandelen met andere gegevens': true,
      'grond staat niet in de lijst': true,
      'grond dubbel': true,
      'grond kan niet bij opvang of beschermd wonen': true,
      'wat er gevraagd is te lang': true,
      'te veel dagen': true,
      'dag van vragen is geen datum': true,
      'dag van vragen voor de melding': true,
      'dag van vragen in de toekomst': true,
      'motivering te lang': true,
      'ingangsdatum is geen datum': true,
      'einddatum is geen datum': true,
      'ingangsdatum voor 2015': true,
      'einddatum voor 2015': true,
      'einddatum voor de ingangsdatum': true,
      'volume is geen positief geheel getal': true,
      'eenheid staat niet in de lijst': true,
      'frequentie staat niet in de lijst': true,
      'reden niet via het berichtenverkeer ontbreekt': true,
      'reden niet via het berichtenverkeer te lang': true,
    }),
  },
  'reactie vragen': {
    rol: 'consulent',
    onderdelen: ['wat er afwijkt', 'laatste dag'],
    redenen: redenen<Reactieverzoekfout>({
      'afwijking ontbreekt': true,
      'afwijking te lang': true,
      'uiterste dag is geen datum': true,
      'uiterste dag niet na vandaag': true,
      'uiterste dag te ver weg': true,
    }),
  },
  'reactie vastleggen': {
    rol: 'consulent',
    onderdelen: ['dag', 'manier', 'reactie'],
    redenen: redenen<Reactiefout>({
      'onbekende manier van reageren': true,
      'dag van reageren is geen datum': true,
      'dag van reageren in de toekomst': true,
      'dag van reageren voor de vraag': true,
      'reactie ontbreekt': true,
      'reactie te lang': true,
    }),
  },
  'aanvulling vragen': {
    rol: 'consulent',
    onderdelen: ['wat er ontbreekt', 'laatste dag'],
    redenen: redenen<Aanvulverzoekfout>({
      'geen stuk ingevuld': true,
      'te veel stukken': true,
      'stuk te lang': true,
      'stuk dubbel': true,
      'uiterste dag is geen datum': true,
      'uiterste dag niet na vandaag': true,
      'uiterste dag te ver weg': true,
    }),
  },
  'aanvulling vastleggen': {
    rol: 'consulent',
    onderdelen: ['stuk', 'dag', 'manier'],
    redenen: redenen<Ontvangstfout>({
      'stuk niet gevraagd': true,
      'stuk is er al': true,
      'onbekende manier van ontvangen': true,
      'dag van ontvangen is geen datum': true,
      'dag van ontvangen in de toekomst': true,
      'dag van ontvangen voor de vraag': true,
    }),
  },
  uitstel: {
    rol: 'consulent',
    onderdelen: ['dag van instemmen', 'manier', 'eerste dag', 'laatste dag'],
    redenen: redenen<Uitstelfout>({
      'onbekende manier van instemmen': true,
      'dag van instemmen is geen datum': true,
      'dag van instemmen in de toekomst': true,
      'dag van instemmen voor de aanvraag': true,
      'eerste dag is geen datum': true,
      'laatste dag is geen datum': true,
      'eerste dag voor de dag van instemmen': true,
      'eerste dag na het einde van de termijn': true,
      'laatste dag voor de eerste dag': true,
      'laatste dag te ver weg': true,
    }),
  },
  document: {
    rol: 'consulent',
    onderdelen: ['bestand', 'soort', 'herkomst', 'omschrijving'],
    redenen: redenen<Documentfout | Inhoudfout>({
      'onbekende soort': true,
      'onbekende herkomst': true,
      'onderwerp ontbreekt': true,
      'onderwerp te lang': true,
      'het document is leeg': true,
      'het document is groter dan 5 MB': true,
      'alleen PDF, JPEG of PNG': true,
    }),
  },
  contactmoment: {
    rol: 'consulent',
    onderdelen: ['kanaal', 'onderwerp', 'bsn'],
    redenen: [],
  },
  jeugdbeoordeling: {
    rol: 'jeugdconsulent',
    onderdelen: [
      'hulpvraag',
      'problemen',
      'nodige hulp',
      'eigen mogelijkheden',
      'andere wet',
      'betrokkenheid van het kind',
      'verantwoordelijke',
    ],
    redenen: redenen<JeugdBeoordelingsfout>({
      'tekst te lang': true,
      'verantwoordelijke te lang': true,
      'verantwoordelijke met een nummer': true,
    }),
  },
  jeugdverwijzing: {
    rol: 'jeugdconsulent',
    onderdelen: ['woonplaats', 'grond', 'verwijzing', 'contract', 'toelichting'],
    redenen: redenen<JeugdToetsfout>({
      'uitkomst ontbreekt': true,
      'onbekende uitkomst': true,
      'grond ontbreekt': true,
      'onbekende grond': true,
      'toelichting te lang': true,
    }),
  },
  jeugdbesluit: {
    rol: 'jeugdconsulent',
    onderdelen: [
      'aanbieder',
      'ingangsdatum',
      'einddatum',
      'omvang',
      'motivering',
      'gezagsdrager',
      'telefoonnummer van de ouder',
      'reden buiten berichtenverkeer',
      'uitkomst',
      'gronden',
      'wat er gevraagd is',
      'dagen van vragen',
      'afwijkende gegevens',
    ],
    redenen: redenen<JeugdBesluitfout>({
      'onbekende uitkomst': true,
      'na een verwijzing alleen toekennen': true,
      'onbekende gezagsdrager': true,
      'niet behandelen met andere gegevens': true,
      'toekenning met gegevens van een afwijzing': true,
      'afwijzing met gegevens van een toekenning': true,
      'grond staat niet in de lijst': true,
      'grond dubbel': true,
      'artikel verordening ontbreekt': true,
      'wat er gevraagd is te lang': true,
      'te veel dagen': true,
      'dag van vragen is geen datum': true,
      'dag van vragen voor de aanvraag': true,
      'dag van vragen in de toekomst': true,
      'onbekende aanbieder': true,
      'motivering te lang': true,
      'ingangsdatum is geen datum': true,
      'einddatum is geen datum': true,
      'ingangsdatum voor 2015': true,
      'einddatum voor 2015': true,
      'einddatum voor de ingangsdatum': true,
      'volume is geen positief geheel getal': true,
      'eenheid staat niet in de lijst': true,
      'frequentie staat niet in de lijst': true,
      'reden ontbreekt': true,
      'reden te lang': true,
      'geen Nederlands telefoonnummer': true,
    }),
  },
  'jeugdreactie vragen': {
    rol: 'jeugdconsulent',
    onderdelen: ['wat er afwijkt', 'laatste dag'],
    redenen: redenen<Reactieverzoekfout>({
      'afwijking ontbreekt': true,
      'afwijking te lang': true,
      'uiterste dag is geen datum': true,
      'uiterste dag niet na vandaag': true,
      'uiterste dag te ver weg': true,
    }),
  },
  'jeugdreactie vastleggen': {
    rol: 'jeugdconsulent',
    onderdelen: ['dag', 'manier', 'reactie'],
    redenen: redenen<Reactiefout>({
      'onbekende manier van reageren': true,
      'dag van reageren is geen datum': true,
      'dag van reageren in de toekomst': true,
      'dag van reageren voor de vraag': true,
      'reactie ontbreekt': true,
      'reactie te lang': true,
    }),
  },
  'jeugdaanvulling vragen': {
    rol: 'jeugdconsulent',
    onderdelen: ['wat er ontbreekt', 'laatste dag'],
    redenen: redenen<Aanvulverzoekfout>({
      'geen stuk ingevuld': true,
      'te veel stukken': true,
      'stuk te lang': true,
      'stuk dubbel': true,
      'uiterste dag is geen datum': true,
      'uiterste dag niet na vandaag': true,
      'uiterste dag te ver weg': true,
    }),
  },
  'jeugdaanvulling vastleggen': {
    rol: 'jeugdconsulent',
    onderdelen: ['stuk', 'dag', 'manier'],
    redenen: redenen<Ontvangstfout>({
      'stuk niet gevraagd': true,
      'stuk is er al': true,
      'onbekende manier van ontvangen': true,
      'dag van ontvangen is geen datum': true,
      'dag van ontvangen in de toekomst': true,
      'dag van ontvangen voor de vraag': true,
    }),
  },
  jeugduitstel: {
    rol: 'jeugdconsulent',
    onderdelen: ['dag van instemmen', 'manier', 'eerste dag', 'laatste dag'],
    redenen: redenen<Uitstelfout>({
      'onbekende manier van instemmen': true,
      'dag van instemmen is geen datum': true,
      'dag van instemmen in de toekomst': true,
      'dag van instemmen voor de aanvraag': true,
      'eerste dag is geen datum': true,
      'laatste dag is geen datum': true,
      'eerste dag voor de dag van instemmen': true,
      'eerste dag na het einde van de termijn': true,
      'laatste dag voor de eerste dag': true,
      'laatste dag te ver weg': true,
    }),
  },
  jeugddocument: {
    rol: 'jeugdconsulent',
    onderdelen: ['bestand', 'soort'],
    redenen: redenen<Inhoudfout>({
      'het document is leeg': true,
      'het document is groter dan 5 MB': true,
      'alleen PDF, JPEG of PNG': true,
    }),
  },
  'papieren aanvraag': {
    rol: 'inkomensconsulent',
    onderdelen: [
      'scan',
      'manier',
      'dag van ontvangst',
      'leefvorm',
      'inkomen',
      'vermogen',
      'rekeningnummer',
      'afzender',
    ],
    redenen: redenen<Papierfout | Inhoudfout>({
      'datum in de toekomst': true,
      'geen vermogensgrens bekend': true,
      'grens gewijzigd': true,
      'vermogen niet boven de grens': true,
      'geen naam van het kantoor': true,
      'naam van het kantoor te lang': true,
      'het document is leeg': true,
      'het document is groter dan 5 MB': true,
      'alleen PDF, JPEG of PNG': true,
    }),
  },
  bijstandsbeoordeling: {
    rol: 'inkomensconsulent',
    onderdelen: ['kosten', 'noodzaak', 'omstandigheden', 'uitzondering'],
    redenen: redenen<BijstandBeoordelingsfout>({
      'nee zonder toelichting': true,
      'uitzondering zonder toelichting': true,
      'andere volgorde': true,
      'toelichting te lang': true,
    }),
  },
  bijstandsfeit: {
    rol: 'inkomensconsulent',
    onderdelen: ['leefvorm', 'keuze', 'bedrag', 'dag bekend'],
    redenen: redenen<Feitfout>({
      'datum in de toekomst': true,
      'geen bedrag': true,
      'geen stuk': true,
      'stuk te lang': true,
      'bekend op in de toekomst': true,
      'correctie van een onbekend feit': true,
      'feit is al vervangen': true,
      'inkomen niet vanaf de eerste dag van een maand': true,
    }),
  },
  bijstandsberekening: {
    rol: 'inkomensconsulent',
    onderdelen: ['andere kosten', 'eerdere kosten', 'lagere draagkracht'],
    redenen: redenen<Berekeningsfout>({
      'bedrag zonder herkomst': true,
      'herkomst te lang': true,
      'eerdere kosten nodig': true,
      'eerdere kosten niet nodig': true,
      'draagkracht wordt niet lager': true,
      'verlaging zonder reden': true,
      'reden voor verlaging te lang': true,
    }),
  },
  bijstandsbesluit: {
    rol: 'inkomensconsulent',
    onderdelen: ['niet behandelen', 'drempelbedrag', 'afwijken', 'motivering'],
    redenen: redenen<BijstandBesluitfout>({
      'motivering te lang': true,
      'niet behandelen past niet': true,
      'geen keuze over het drempelbedrag nodig': true,
      'afwijken past niet': true,
      'afwijkend bedrag past niet': true,
      'afwijken zonder reden': true,
      'reden voor afwijken te lang': true,
    }),
  },
  bijstandsvervolgbesluit: {
    rol: 'inkomensconsulent',
    onderdelen: ['keuze', 'bedrag', 'motivering'],
    redenen: redenen<Vervolgbesluitfout>({ 'motivering te lang': true, 'bedrag past niet': true }),
  },
} as const satisfies Readonly<Record<string, Formulier>>;

export type Formuliernaam = keyof typeof FORMULIEREN;

export const SOORTEN = ['geopend', 'begonnen', 'opgeslagen', 'gestopt', 'tegengehouden'] as const;
export type Soort = (typeof SOORTEN)[number];

export function parseSoort(waarde: string): Soort {
  const soort = SOORTEN.find((s) => s === waarde);
  if (soort === undefined) throw new Error(`Onbekende soort teller: ${waarde}`);
  return soort;
}

/** Wat de werkplek meldt; `bij` is het onderdeel waar iemand stopte, of de reden waarom opslaan niet lukte. */
export type Gebeurtenis =
  | { readonly soort: 'geopend'; readonly scherm: string }
  | { readonly soort: 'begonnen' | 'opgeslagen'; readonly formulier: string }
  | { readonly soort: 'gestopt' | 'tegengehouden'; readonly formulier: string; readonly bij: string };

/** Eén teller. */
export interface Teller {
  readonly soort: Soort;
  /** Het pad van een scherm of de naam van een formulier. */
  readonly onderwerp: string;
  /** Het onderdeel of de reden; leeg bij de andere soorten. */
  readonly bij: string;
}

/** Bij welke rol en welke teller een gebeurtenis hoort, of null als ze niet op de lijst staat. */
export function tellerVan(gebeurtenis: Gebeurtenis): { readonly rol: RolInTeam; readonly teller: Teller } | null {
  if (gebeurtenis.soort === 'geopend') {
    const { scherm } = gebeurtenis;
    const rol = (Object.keys(SCHERMEN) as RolInTeam[]).find((r) => (SCHERMEN[r] as readonly string[]).includes(scherm));
    return rol === undefined ? null : { rol, teller: { soort: 'geopend', onderwerp: scherm, bij: '' } };
  }
  const { soort, formulier: naam } = gebeurtenis;
  if (!Object.hasOwn(FORMULIEREN, naam)) return null;
  const formulier: Formulier = FORMULIEREN[naam as Formuliernaam];
  const teller = (bij: string) => ({ rol: formulier.rol, teller: { soort, onderwerp: naam, bij } });
  switch (gebeurtenis.soort) {
    case 'gestopt':
      return formulier.onderdelen.includes(gebeurtenis.bij) ? teller(gebeurtenis.bij) : null;
    case 'tegengehouden': {
      const bekend = [...ALGEMENE_REDENEN, ...formulier.redenen].includes(gebeurtenis.bij);
      // Nooit de tekst van buiten: een onbekende reden telt als `anders`.
      return teller(bekend ? gebeurtenis.bij : 'anders');
    }
    default:
      return teller('');
  }
}

/** Alleen als de gemeente het tellen aanzette, en genoeg medewerkers deze rol hebben. */
export const magTellen = (aan: boolean, medewerkers: number): boolean => aan && medewerkers >= MINSTENS_MEDEWERKERS;

/** 1970-01-05 was een maandag. */
const EEN_MAANDAG = '1970-01-05' as Kalenderdatum;

/** De maandag van de week: preciezer staat nergens wanneer iets gebeurde. */
export const weekVan = (dag: Kalenderdatum): Kalenderdatum => plusDagen(dag, -(dagenTussen(EEN_MAANDAG, dag) % 7));

/** Tellers van vóór deze dag gaan weg. */
export const bewaardVanaf = (vandaag: Kalenderdatum): Kalenderdatum => weekVan(plusMaanden(vandaag, -MAANDEN_BEWAREN));
