import type { Aanvulling, Beslissing, Bijstandszaak, Documentsoort } from './bff/inkomen';
import { datum } from './opmaak';

// Bijzondere bijstand in woorden (R-061 tot en met R-063 van inkomen). De regels en de datums komen uit de API; hier alleen hoe de consulent ze leest.

/** Zolang de gemeente op stukken wacht, staat de termijn stil en is de laatste dag nog niet bekend (R-061). */
export const besluitUiterlijk = ({ einddatum, staatStil }: Beslissing): string =>
  staatStil ? 'staat stil, wacht op stukken' : datum(einddatum);

export const LEEFVORMTEKST: Readonly<Record<Bijstandszaak['antwoorden']['leefvorm'], string>> = {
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
};

export const DOCUMENTTEKST: Readonly<Record<Documentsoort, string>> = {
  'besluit van de Raad': 'Besluit van de Raad voor Rechtsbijstand',
  'bewijs van inkomen': 'Bewijs van inkomen',
  'nota van de advocaat': 'Nota van de advocaat',
};

/** Hoe het met de vraag om stukken staat (R-063). */
export function aanvulstand({ stand, uiterlijk }: Pick<Aanvulling, 'stand' | 'uiterlijk'>): string {
  if (stand === 'compleet') return 'Alles waar je om vroeg is binnen.';
  if (stand === 'wacht') return `De inwoner kan de stukken sturen tot en met ${datum(uiterlijk)}.`;
  return `De inwoner kon de stukken sturen tot en met ${datum(uiterlijk)}. Nog niet alles is binnen.`;
}
