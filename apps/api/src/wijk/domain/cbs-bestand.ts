import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Adresregel, Wijk } from './wijktabel.js';

// De twee bestanden van het CBS (R-081, B-108): per postcode en huisnummer de buurt, de wijk en de gemeente, en per wijkcode de naam. Ze gelden voor heel
// Nederland; alleen de regels van de eigen gemeente tellen mee. Een regel van de eigen gemeente die niet klopt, is een fout en geen overgeslagen regel.

const KOP_ADRESSEN = /^PC6;Huisnummer;Buurt(\d{4});Wijk\1;Gemeente\1$/;
const KOP_WIJKEN = /^Wijk(\d{4});wijknaam\1$/i;
const ADRES = /^([1-9]\d{3}[A-Z]{2});([1-9]\d{0,4});(\d{4}[0-9A-Z]{4});(\d{4}[0-9A-Z]{2});(\d{4})$/;
const WIJK = /^(\d{4}[0-9A-Z]{2});([^;]+)$/;

/** Meer fouten helpen niet: dan is het een ander bestand. */
const HOOGSTENS = 10;

export type Gelezen<T> = { readonly rijen: readonly T[] } | { readonly fouten: readonly string[] };

type Regels = AsyncIterable<string> | Iterable<string>;

/** Leest regel voor regel, zodat een bestand van heel Nederland niet in het geheugen hoeft. */
async function lees<T>(
  regels: Regels,
  bestand: string,
  kop: RegExp,
  jaar: string,
  regelVan: (regel: string) => T | string | undefined,
): Promise<Gelezen<T>> {
  const rijen: T[] = [];
  const fouten: string[] = [];
  let nummer = 0;
  for await (const ruw of regels) {
    nummer += 1;
    // Het bestand met de namen begint met een BOM.
    const regel = nummer === 1 ? ruw.replace(/^\uFEFF/, '').trimEnd() : ruw.trimEnd();
    if (nummer === 1) {
      const gevonden = kop.exec(regel);
      if (gevonden === null) return { fouten: [`${bestand}, regel 1: dit is niet het bestand van het CBS`] };
      if (gevonden[1] !== jaar)
        return { fouten: [`${bestand}, regel 1: het bestand is van ${gevonden[1]}, de peildatum van ${jaar}`] };
      continue;
    }
    if (regel === '') continue;
    const rij = regelVan(regel);
    if (rij === undefined) continue;
    if (typeof rij === 'string') fouten.push(`${bestand}, regel ${nummer}: ${rij}`);
    else rijen.push(rij);
    if (fouten.length === HOOGSTENS) return { fouten };
  }
  if (fouten.length > 0) return { fouten };
  if (rijen.length === 0) return { fouten: [`${bestand}: geen enkele regel van deze gemeente`] };
  return { rijen };
}

export function leesAdressen(
  regels: Regels,
  gemeentecode: string,
  peildatum: Kalenderdatum,
): Promise<Gelezen<Adresregel>> {
  const gezien = new Set<string>();
  const achter = `;${gemeentecode}`;
  return lees(regels, 'adressen', KOP_ADRESSEN, peildatum.slice(0, 4), (regel) => {
    if (!regel.endsWith(achter)) return undefined;
    const [, postcode = '', huisnummer = '', buurtcode = '', wijkcode = ''] = ADRES.exec(regel) ?? [];
    if (postcode === '') return 'geen postcode, huisnummer, buurt, wijk en gemeente';
    if (!buurtcode.startsWith(wijkcode) || !wijkcode.startsWith(gemeentecode))
      return `buurt ${buurtcode}, wijk ${wijkcode} en gemeente ${gemeentecode} horen niet bij elkaar`;
    const adres = `${postcode} ${huisnummer}`;
    if (gezien.has(adres)) return `${adres} staat er al`;
    gezien.add(adres);
    return { postcode, huisnummer: Number(huisnummer), wijkcode, buurtcode };
  });
}

export function leesWijken(regels: Regels, gemeentecode: string, peildatum: Kalenderdatum): Promise<Gelezen<Wijk>> {
  const gezien = new Set<string>();
  return lees(regels, 'wijken', KOP_WIJKEN, peildatum.slice(0, 4), (regel) => {
    if (!regel.startsWith(gemeentecode)) return undefined;
    const [, code = '', naam = ''] = WIJK.exec(regel) ?? [];
    if (code === '' || naam.trim() === '') return 'geen wijkcode met een naam';
    if (gezien.has(code)) return `wijk ${code} staat er al`;
    gezien.add(code);
    return { code, naam: naam.trim() };
  });
}

/** De wijken die bij een adres staan maar geen naam hebben: dan horen de twee bestanden niet bij elkaar. */
export function zonderNaam(adressen: readonly Adresregel[], wijken: readonly Wijk[]): string[] {
  const bekend = new Set(wijken.map((w) => w.code));
  return [...new Set(adressen.map((a) => a.wijkcode))].filter((code) => !bekend.has(code)).sort();
}
