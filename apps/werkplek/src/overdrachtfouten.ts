// Welke fout van de API bij overdragen bij welk veld hoort, en in welke woorden (T3; R-010). De API geeft bij een
// 422 geen veld, alleen de zin `Ongeldige invoer: <fout>` (`werk-overdragen.ts` en `toetsReden` in
// `domain/herverdelen.ts`). Ze noemt één fout per keer, in deze volgorde: eerst de reden, dan van wie, dan naar wie.
// `overdrachtfouten.test.ts` legt de sleutels naast de fouten in de code van de API.

import { FOUT_BIJ_VELD } from './herverdeeleisen';

export type Overdrachtveld = 'van' | 'naar' | 'reden' | 'toelichting';

/**
 * De fouten van `toetsReden` (reden en toelichting) zijn bij herverdelen en overdragen dezelfde, met dezelfde tekst:
 * die komen uit `herverdeeleisen.ts`. Wat daar bij `naar` staat, hoort bij herverdelen alleen.
 */
const VAN_TOETS_REDEN = Object.fromEntries(Object.entries(FOUT_BIJ_VELD).filter(([, { veld }]) => veld !== 'naar'));

export const FOUT_BIJ_OVERDRAGEN: Readonly<Record<string, { veld: Overdrachtveld; tekst: string }>> = {
  ...VAN_TOETS_REDEN,
  'vorige consulent ontbreekt': { veld: 'van', tekst: 'Kies van wie het werk overgaat.' },
  'consulent ontbreekt': { veld: 'naar', tekst: 'Kies naar wie het werk gaat.' },
  'nieuwe consulent is dezelfde als de vorige': {
    veld: 'naar',
    tekst: 'Het werk kan niet naar dezelfde consulent. Kies een andere.',
  },
};
