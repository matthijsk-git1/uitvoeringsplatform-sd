import { type BekendgemaaktBesluit, type Besluitbrief, besluitbriefSchema } from '../bff/jeugdbesluit';
import {
  bekendgemaakteJeugdafwijzing,
  bekendgemaaktJeugdbesluit,
  bekendgemaaktNaVerwijzing,
  bekendgemaaktNietBehandelen,
} from './jeugdbesluit';

// De brief met een vastgesteld besluit (`POST /api/jeugd/aanvragen/:id/besluit/brief`, R-043 van jeugd). Alleen synthetisch. Elke
// andere export dan `schema` is een voorbeeld.

export const schema = besluitbriefSchema;

/** De laatste dag voor bezwaar is er nog niet: die volgt uit de dag van verzending. */
function briefVan(besluit: BekendgemaaktBesluit | null): Besluitbrief {
  if (besluit === null) throw new Error('Het voorbeeld van een bekendgemaakt besluit heeft geen besluit');
  const kop = { zaaknummer: '2026-000041', aan: 'Olga Synthetisch' };
  const vastgesteld = Object.entries(besluit).filter(([veld]) => veld !== 'bezwaarTot');
  return besluitbriefSchema.parse({ ...kop, ...Object.fromEntries(vastgesteld) });
}

export const jeugdbesluitBrief = briefVan(bekendgemaaktJeugdbesluit.besluit);

export const jeugdafwijzingsbrief = briefVan(bekendgemaakteJeugdafwijzing.besluit);

export const jeugdNietBehandelenBrief = briefVan(bekendgemaaktNietBehandelen.besluit);

/** Na een verwijzing: aan één van de ouders met gezag, zonder dat er staat dat er nog een is (R-114). */
export const briefNaVerwijzing = briefVan(bekendgemaaktNaVerwijzing.besluit);
