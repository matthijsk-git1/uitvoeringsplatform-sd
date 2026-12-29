// De wijk bij een adres (R-081 in docs/context/wmo-melding/regels.md). De tabel van het CBS (B-108) kent per postcode en huisnummer één wijk en één
// buurt, zonder letter of toevoeging.

/** Wat het opzoeken opleverde. `niet bepaald`: de melding is van vóór deze regel. */
export const WIJKUITKOMSTEN = [
  'gevonden',
  'geen adres',
  'adres niet in de tabel',
  'geen wijktabel',
  'niet bepaald',
] as const;
export type Wijkuitkomst = (typeof WIJKUITKOMSTEN)[number];

export function parseWijkuitkomst(waarde: string): Wijkuitkomst {
  const uitkomst = WIJKUITKOMSTEN.find((u) => u === waarde);
  if (uitkomst === undefined) throw new Error(`Onbekende wijkuitkomst: ${waarde}`);
  return uitkomst;
}

/** Een adres zoals het bij een persoon staat, met een letter of toevoeging in het huisnummer. */
export interface Adres {
  readonly postcode: string | null;
  readonly huisnummer: string | null;
}

/** Waar de tabel op zoekt. */
export interface Zoekadres {
  readonly postcode: string;
  readonly huisnummer: number;
}

/** Het adres zoals de tabel het kent, of undefined als er geen Nederlandse postcode of geen huisnummer staat. */
export function zoekadres(adres: Adres | null): Zoekadres | undefined {
  const postcode = /^([1-9]\d{3})\s?([A-Z]{2})$/i.exec(adres?.postcode?.trim() ?? '');
  const huisnummer = /^\d{1,5}(?!\d)/.exec(adres?.huisnummer?.trim() ?? '');
  if (postcode === null || huisnummer === null || Number(huisnummer[0]) === 0) return undefined;
  return { postcode: `${postcode[1]}${postcode[2]?.toUpperCase()}`, huisnummer: Number(huisnummer[0]) };
}

export type Gevonden =
  | { readonly wijkcode: string; readonly uitkomst: 'gevonden' }
  | { readonly wijkcode: null; readonly uitkomst: Exclude<Wijkuitkomst, 'gevonden' | 'niet bepaald'> };

export const wijkOfNiets = (wijkcode: string | undefined): Gevonden =>
  wijkcode === undefined ? { wijkcode: null, uitkomst: 'adres niet in de tabel' } : { wijkcode, uitkomst: 'gevonden' };
