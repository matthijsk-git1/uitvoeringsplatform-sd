import type { HERVERDEELREDENEN, TEAMOVERDRACHTREDENEN } from './bff/herverdelen';
import type { Zaakwoord } from './teamnamen';

// De velden van het formulier om te herverdelen (T2), en de tekst bij het veld voor elke reden die de API bij een 422
// geeft (ADR-0028, aanvulling 2026-12-04: de fout als vaste waarde in `reden`). Een reden die hier niet staat, wordt
// een algemene melding boven het formulier, geen verkeerde. Ook de woorden bij de herverdeelredenen staan hier, voor
// herverdelen en overdragen samen (#263).

export type Veldnaam = 'naar' | 'reden' | 'toelichting';

/** De grens van de toelichting in de API (R-010); het scherm noemt hem alleen, het toetst hem niet (beslispunt D). */
export const MAX_TOELICHTING = 500;

/** De woorden bij de redenen van de API (C-R05), in het formulier van herverdelen en van overdragen. */
export const WOORDEN_BIJ_REDEN: Readonly<Record<(typeof HERVERDEELREDENEN)[number], string>> = {
  afwezig: 'Afwezig',
  'uit dienst': 'Uit dienst',
  'te hoge belasting': 'Te hoge belasting',
  anders: 'Anders',
};

/** De woorden bij de redenen om een zaak naar een ander team te brengen (AUD-017). */
export const WOORDEN_BIJ_TEAMREDEN: Readonly<Record<(typeof TEAMOVERDRACHTREDENEN)[number], string>> = {
  'hoort bij een ander team': 'Hoort bij een ander team',
  'te hoge belasting': 'Te hoge belasting',
  anders: 'Anders',
};

/** De redenen van een 422 over de reden en de toelichting, bij herverdelen en overdragen (`toetsReden` in de API). */
export type Redenfout = 'reden ontbreekt' | 'onbekende reden' | 'toelichting ontbreekt' | 'toelichting te lang';

/** De redenen van een 422 bij herverdelen, zoals ADR-0028 (aanvulling 2026-12-04) ze noemt. */
export type Herverdeelfout =
  | Redenfout
  | 'consulent ontbreekt'
  | 'nieuwe consulent is dezelfde als de huidige'
  // Naar een ander team (`Teamoverdrachtfout` in apps/api/src/herverdeling/domain/ander-team.ts).
  | 'team ontbreekt'
  | 'zaak ligt al bij dit team'
  | 'team zonder teamleider';

type Veldfout<V extends string> = { readonly veld: V; readonly tekst: string };

/** Bij herverdelen en overdragen dezelfde tekst. */
export const FOUT_BIJ_REDEN: Readonly<Record<Redenfout, Veldfout<'reden' | 'toelichting'>>> = {
  'reden ontbreekt': { veld: 'reden', tekst: 'Kies een reden.' },
  'onbekende reden': { veld: 'reden', tekst: 'Kies een reden uit de lijst.' },
  'toelichting ontbreekt': { veld: 'toelichting', tekst: 'Bij de reden Anders is een toelichting nodig.' },
  'toelichting te lang': {
    veld: 'toelichting',
    tekst: `De toelichting is te lang: hoogstens ${MAX_TOELICHTING} tekens.`,
  },
};

const FOUT_BIJ_VELD: Readonly<Record<Herverdeelfout, Veldfout<Veldnaam>>> = {
  ...FOUT_BIJ_REDEN,
  'consulent ontbreekt': { veld: 'naar', tekst: 'Kies een consulent.' },
  'nieuwe consulent is dezelfde als de huidige': {
    veld: 'naar',
    tekst: 'Deze consulent heeft de melding al. Kies een andere.',
  },
  'team ontbreekt': { veld: 'naar', tekst: 'Kies een team.' },
  'zaak ligt al bij dit team': { veld: 'naar', tekst: 'De melding ligt al bij dit team. Kies een ander team.' },
  'team zonder teamleider': {
    veld: 'naar',
    tekst: 'Dit team heeft geen teamleider meer, dus niemand kan de melding daar toewijzen. Kies een ander team.',
  },
};

/**
 * Het veld en de tekst voor de reden van een 422 bij herverdelen, of `undefined` bij een onbekende reden. De API van
 * Jeugd geeft dezelfde redenen, over een aanvraag (R-041 van jeugd).
 */
export function foutBijHerverdelen(reden: string, woord: Zaakwoord = 'melding'): Veldfout<Veldnaam> | undefined {
  if (!Object.hasOwn(FOUT_BIJ_VELD, reden)) return undefined;
  const { veld, tekst } = FOUT_BIJ_VELD[reden as Herverdeelfout];
  return { veld, tekst: tekst.replace('melding', woord) };
}
