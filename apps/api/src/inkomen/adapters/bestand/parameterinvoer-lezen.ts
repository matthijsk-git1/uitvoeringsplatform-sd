import { z } from 'zod';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { invoerfouten, type Parameterinvoer } from '../../domain/parameterinvoer.js';
import { PARAMETERNAMEN } from '../../domain/parameters.js';

// Bedragen en percentages uit een bestand lezen, vóór er iets naar de database gaat (R-065 en R-066; ADR-0048). Elk veld is verplicht en een onbekend
// veld is een fout. Geld staat in hele centen, een percentage in honderdsten van een procent: dan is er niets af te ronden.

const datum = z.iso.date('een datum als JJJJ-MM-DD').transform(kalenderdatum);

/** Eén rij, ook in het inrichtingsbestand van een gemeente. */
export const parameterinvoerSchema = z.strictObject({
  naam: z.enum(PARAMETERNAMEN),
  waarde: z.int(),
  geldtVan: datum,
  geldtTotEnMet: datum,
  bron: z.string().trim().min(1, 'mag niet leeg zijn'),
});

// Een landelijk bedrag komt altijd uit een openbare bron (ADR-0013).
const normenSchema = z.strictObject({
  normen: z.array(
    parameterinvoerSchema.extend({ bron: z.string().regex(/^B-\d{3}$/, 'een bron uit het bronregister, zoals B-076') }),
  ),
});

export type GelezenNormen = { readonly normen: readonly Parameterinvoer[] } | { readonly fouten: readonly string[] };

/** De landelijke bedragen uit `infra/normen/inkomen.json`, of alles wat er niet aan klopt. */
export function leesNormen(tekst: string): GelezenNormen {
  let json: unknown;
  try {
    json = JSON.parse(tekst);
  } catch {
    return { fouten: ['het bestand is geen geldige JSON'] };
  }
  const gelezen = normenSchema.safeParse(json, { error: z.locales.nl().localeError });
  if (!gelezen.success) {
    return {
      fouten: gelezen.error.issues.map(({ path, message }) => `${path.map(String).join('.') || 'bestand'}: ${message}`),
    };
  }
  const fouten = invoerfouten(gelezen.data.normen, 'landelijk');
  return fouten.length > 0 ? { fouten } : { normen: gelezen.data.normen };
}
