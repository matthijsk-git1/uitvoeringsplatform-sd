// Welke reden van een 422 bij overdragen bij welk veld hoort, en in welke woorden (T3; R-010). De API geeft de fout
// als vaste waarde in `reden` (ADR-0028, aanvulling 2026-12-04). Ze noemt één fout per keer, in deze volgorde: eerst
// de reden, dan van wie, dan naar wie.

import { FOUT_BIJ_REDEN, type Redenfout } from './herverdeeleisen';

export type Overdrachtveld = 'van' | 'naar' | 'reden' | 'toelichting';

/** De redenen van een 422 bij overdragen, zoals ADR-0028 (aanvulling 2026-12-04) ze noemt. */
export type Overdrachtfout =
  Redenfout | 'vorige consulent ontbreekt' | 'consulent ontbreekt' | 'nieuwe consulent is dezelfde als de vorige';

const FOUT_BIJ_OVERDRAGEN: Readonly<Record<Overdrachtfout, { veld: Overdrachtveld; tekst: string }>> = {
  ...FOUT_BIJ_REDEN,
  'vorige consulent ontbreekt': { veld: 'van', tekst: 'Kies van wie het werk overgaat.' },
  'consulent ontbreekt': { veld: 'naar', tekst: 'Kies naar wie het werk gaat.' },
  'nieuwe consulent is dezelfde als de vorige': {
    veld: 'naar',
    tekst: 'Het werk kan niet naar dezelfde consulent. Kies een andere.',
  },
};

/** Het veld en de tekst voor de reden van een 422 bij overdragen, of `undefined` bij een onbekende reden. */
export function foutBijOverdragen(reden: string): { veld: Overdrachtveld; tekst: string } | undefined {
  return Object.hasOwn(FOUT_BIJ_OVERDRAGEN, reden) ? FOUT_BIJ_OVERDRAGEN[reden as Overdrachtfout] : undefined;
}
