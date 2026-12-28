import { type Besluitbrief, besluitbriefSchema } from '../bff/jeugdbesluit';
import { bekendgemaaktJeugdbesluit } from './jeugdbesluit';

// De brief met een vastgesteld besluit (`POST /api/jeugd/aanvragen/:id/besluit/brief`, R-043 van jeugd). Alleen synthetisch. Elke
// andere export dan `schema` is een voorbeeld.

export const schema = besluitbriefSchema;

const { besluit } = bekendgemaaktJeugdbesluit;
if (besluit === null) throw new Error('Het voorbeeld van een bekendgemaakt besluit heeft geen besluit');
// De laatste dag voor bezwaar is er nog niet: die volgt uit de dag van verzending.
const { bezwaarTot, ...vastgesteld } = besluit;
if (bezwaarTot === null)
  throw new Error('Het voorbeeld van een bekendgemaakt besluit heeft geen laatste dag voor bezwaar');

export const jeugdbesluitBrief: Besluitbrief = { zaaknummer: '2026-000041', aan: 'Olga Synthetisch', ...vastgesteld };
