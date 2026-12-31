import { type BekendgemaaktBesluit, type Besluitbrief, besluitbriefSchema } from '../bff/jeugdbesluit';
import { bekendgemaakteJeugdafwijzing, bekendgemaaktJeugdbesluit } from './jeugdbesluit';

// De brief met een vastgesteld besluit (`POST /api/jeugd/aanvragen/:id/besluit/brief`, R-043 van jeugd). Alleen synthetisch. Elke
// andere export dan `schema` is een voorbeeld.

export const schema = besluitbriefSchema;

/** De laatste dag voor bezwaar is er nog niet: die volgt uit de dag van verzending. */
function briefVan(besluit: BekendgemaaktBesluit | null): Besluitbrief {
  if (besluit === null) throw new Error('Het voorbeeld van een bekendgemaakt besluit heeft geen besluit');
  const kop = { zaaknummer: '2026-000041', aan: 'Olga Synthetisch' };
  if (besluit.uitkomst === 'afwijzing') {
    const { bezwaarTot: _, ...vastgesteld } = besluit;
    return { ...kop, ...vastgesteld };
  }
  const { bezwaarTot: _, ...vastgesteld } = besluit;
  return { ...kop, ...vastgesteld };
}

export const jeugdbesluitBrief = briefVan(bekendgemaaktJeugdbesluit.besluit);

export const jeugdafwijzingsbrief = briefVan(bekendgemaakteJeugdafwijzing.besluit);
