// Welke fout van de API bij overdragen bij welk veld hoort, en in welke woorden (T3; R-010). De API geeft bij een
// 422 geen veld, alleen de zin `Ongeldige invoer: <fout>` (`werk-overdragen.ts` en `toetsReden` in
// `domain/herverdelen.ts`). Ze noemt één fout per keer, in deze volgorde: eerst de reden, dan van wie, dan naar wie.
// `overdrachtfouten.test.ts` legt de sleutels naast de fouten in de code van de API.

export type Overdrachtveld = 'van' | 'naar' | 'reden' | 'toelichting';

export const FOUT_BIJ_OVERDRAGEN: Readonly<Record<string, { veld: Overdrachtveld; tekst: string }>> = {
  'reden ontbreekt': { veld: 'reden', tekst: 'Kies een reden.' },
  'onbekende reden': { veld: 'reden', tekst: 'Kies een reden uit de lijst.' },
  'toelichting ontbreekt': { veld: 'toelichting', tekst: 'Bij de reden Anders is een toelichting nodig.' },
  'toelichting te lang': { veld: 'toelichting', tekst: 'De toelichting is te lang: hoogstens 500 tekens.' },
  'vorige consulent ontbreekt': { veld: 'van', tekst: 'Kies van wie het werk overgaat.' },
  'consulent ontbreekt': { veld: 'naar', tekst: 'Kies naar wie het werk gaat.' },
  'nieuwe consulent is dezelfde als de vorige': {
    veld: 'naar',
    tekst: 'Het werk kan niet naar dezelfde consulent. Kies een andere.',
  },
};
