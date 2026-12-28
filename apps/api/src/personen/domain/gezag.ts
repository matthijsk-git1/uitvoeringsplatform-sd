// Het gezag over een kind zoals een bron het zegt; wat het betekent, staat in R-039 (docs/context/jeugd/regels.md).

/** [F] B-067: de zes antwoorden van de BRP API over het gezag over één kind. */
export const GEZAGSANTWOORDEN = [
  'eenhoofdig ouderlijk gezag',
  'gezamenlijk ouderlijk gezag',
  'gezamenlijk gezag',
  'voogdij',
  'niet te bepalen',
  'tijdelijk geen gezag',
] as const;

export type Gezagsantwoord = (typeof GEZAGSANTWOORDEN)[number];
