import { binnenDeTabel } from '../../kalender/domain/feestdagen.js';
import { jaar, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { zesWekenVanaf } from '../../kalender/domain/zes-weken.js';
import type { Centen } from './centen.js';

// R-060 en R-064 Wat de consulent uit het besluit van de Raad voor Rechtsbijstand overneemt (docs/context/inkomen/regels.md).
// - B-090 r.o. 4.4.2 [F]: de kosten ontstaan op de dag waarop de advocaat het besluit ontvangt. Is die dag niet bekend, dan telt de datum op het
//   besluit [P] (J4).
// - B-079 art. 2, 3 en 4 [F]: de bedragen van 2027, en de verlaging van € 72,00. B-078 art. 2 lid 8 [F]: die verlaging geldt niet bij eenvoudig
//   rechtskundig advies.
// - B-077 art. 34c [F]: daalde het inkomen of vermogen met minstens 15% sinds het peiljaar, dan kan de inwoner binnen zes weken na de bekendmaking een
//   nieuw besluit vragen. Het systeem telt vanaf de datum op het besluit, de vroegste dag van bekendmaking [P]: zo noemt het geen te late dag.
// - De gemeente rekent de eigen bijdrage niet na en trekt zelf niets af: het systeem waarschuwt alleen [P] (J5).

export const TOEVOEGINGSOORTEN = ['gewone toevoeging', 'eenvoudig rechtskundig advies'] as const;
export type Toevoegingsoort = (typeof TOEVOEGINGSOORTEN)[number];

export interface Raadsbesluit {
  readonly datum: Kalenderdatum;
  readonly kenmerk: string;
  readonly soort: Toevoegingsoort;
  /** Staat in het besluit dat de verlaging is toegepast? */
  readonly verlaging: boolean;
  /** De dag waarop de advocaat het besluit ontving, als die bekend is. */
  readonly ontvangenDoorAdvocaat: Kalenderdatum | null;
}

export const kostenOntstaanOp = (besluit: Pick<Raadsbesluit, 'datum' | 'ontvangenDoorAdvocaat'>): Kalenderdatum =>
  besluit.ontvangenDoorAdvocaat ?? besluit.datum;

/**
 * Tot en met welke dag de inwoner de Raad om een nieuw besluit kan vragen, omdat het inkomen of vermogen sterk daalde. Null bij een besluit van buiten
 * de feestdagentabel: dan is niet te zeggen op welke dag de termijn eindigt (ADR-0015).
 */
export const nieuwBesluitTotEnMet = (besluit: Pick<Raadsbesluit, 'datum'>): Kalenderdatum | null =>
  binnenDeTabel(
    () => zesWekenVanaf(besluit.datum).laatsteDag,
    () => null,
  );

/** [P] Een grens tegen misbruik. */
const MAX_KENMERK = 40;

export type Raadsbesluitfout =
  'datum in de toekomst' | 'ontvangen vóór het besluit' | 'geen kenmerk' | 'kenmerk te lang';

export function raadsbesluitfout(besluit: Raadsbesluit, vandaag: Kalenderdatum): Raadsbesluitfout | null {
  const { datum, ontvangenDoorAdvocaat: ontvangen, kenmerk } = besluit;
  if (datum > vandaag || (ontvangen !== null && ontvangen > vandaag)) return 'datum in de toekomst';
  if (ontvangen !== null && ontvangen < datum) return 'ontvangen vóór het besluit';
  if (kenmerk === '') return 'geen kenmerk';
  return kenmerk.length > MAX_KENMERK ? 'kenmerk te lang' : null;
}

/** Per kalenderjaar wat bekend is gemaakt voor wie alleen met het eigen inkomen telt, in centen (B-079). */
const BEKENDGEMAAKT: Readonly<
  Record<number, Readonly<Record<Toevoegingsoort, readonly number[]>> & { readonly verlaging: number }>
> = {
  2027: {
    'gewone toevoeging': [26_800, 49_600, 70_800, 92_100, 113_100],
    'eenvoudig rechtskundig advies': [10_500, 17_700],
    verlaging: 7_200,
  },
};

export type Raadsbesluitsignaal = 'verlaging ontbreekt' | 'bedrag niet bekend' | 'bedragen van dat jaar niet bekend';

/** Waar de consulent op let; nooit een weigering. Het jaar van het besluit bepaalt welke bedragen gelden [P]. */
export function signalenBij(besluit: Raadsbesluit, eigenBijdrage: Centen): readonly Raadsbesluitsignaal[] {
  const gewoon = besluit.soort === 'gewone toevoeging';
  const signalen: Raadsbesluitsignaal[] = gewoon && !besluit.verlaging ? ['verlaging ontbreekt'] : [];
  const bedragen = BEKENDGEMAAKT[jaar(besluit.datum)];
  if (bedragen === undefined) return [...signalen, 'bedragen van dat jaar niet bekend'];
  const zonderVerlaging = eigenBijdrage + (besluit.verlaging ? bedragen.verlaging : 0);
  const klopt = bedragen[besluit.soort].includes(zonderVerlaging) && (gewoon || !besluit.verlaging);
  return klopt ? signalen : [...signalen, 'bedrag niet bekend'];
}
