// De velden van het formulier om te herverdelen (T2), en wat de API bij een 422 noemt (`toetsReden` in
// apps/api/src/wmo-melding/domain/herverdelen.ts en `OngeldigeInvoer` in
// apps/api/src/wmo-melding/application/melding-herverdelen.ts) als tekst bij het veld. [A] De API geeft de fout alleen
// als zin in `message`; een zin die hier niet staat, wordt een algemene melding boven het formulier, geen verkeerde.
// `herverdeeleisen.test.ts` legt elke zin uit de API naast deze sleutels, zodat een nieuwe of veranderde zin opvalt
// (review PR #248, punt 2). Een vaste reden als veld in de 422, zoals bij het verslag (ADR-0028, aanvulling
// 2026-11-14), maakt dit overbodig.

export type Veldnaam = 'naar' | 'reden' | 'toelichting';

/** De grens van de toelichting in de API (R-010); het scherm noemt hem alleen, het toetst hem niet (beslispunt D). */
export const MAX_TOELICHTING = 500;

export const FOUT_BIJ_VELD: Readonly<Record<string, { veld: Veldnaam; tekst: string }>> = {
  'consulent ontbreekt': { veld: 'naar', tekst: 'Kies een consulent.' },
  'nieuwe consulent is dezelfde als de huidige': {
    veld: 'naar',
    tekst: 'Deze consulent heeft de melding al. Kies een andere.',
  },
  'reden ontbreekt': { veld: 'reden', tekst: 'Kies een reden.' },
  'onbekende reden': { veld: 'reden', tekst: 'Kies een reden uit de lijst.' },
  'toelichting ontbreekt': { veld: 'toelichting', tekst: 'Bij de reden Anders is een toelichting nodig.' },
  'toelichting te lang': {
    veld: 'toelichting',
    tekst: `De toelichting is te lang: hoogstens ${MAX_TOELICHTING} tekens.`,
  },
};
