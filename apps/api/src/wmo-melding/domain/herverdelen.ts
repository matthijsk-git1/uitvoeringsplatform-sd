import type { Status } from './status.js';

// R-010 Herverdelen en overdragen (docs/context/wmo-melding/regels.md; besluiten-briefing-c.md punt 4
// en 5; ADR-0027). Eigen productregel [P].
// - C-R05: een vaste lijst redenen; bij `anders` is een toelichting verplicht. Een lijst is te tellen
//   en houdt inhoud over de inwoner uit een veld dat daar niet voor is.
// - C-R06: bij overdragen gaat alles over wat niet `afgerond` is.
// - [P] Een toelichting is hoogstens 500 tekens: genoeg voor een reden, te kort voor een verslag.

export const HERVERDEELREDENEN = ['afwezig', 'uit dienst', 'te hoge belasting', 'anders'] as const;

export type Herverdeelreden = (typeof HERVERDEELREDENEN)[number];

const MAX_TOELICHTING = 500;

export type Redentoets =
  | { readonly geldig: true; readonly reden: Herverdeelreden; readonly toelichting: string | null }
  | {
      readonly geldig: false;
      readonly fout: 'reden ontbreekt' | 'onbekende reden' | 'toelichting ontbreekt' | 'toelichting te lang';
    };

export function toetsReden(reden: string | undefined, toelichting: string | undefined): Redentoets {
  if (reden === undefined || reden.trim() === '') return { geldig: false, fout: 'reden ontbreekt' };
  const bekend = HERVERDEELREDENEN.find((r) => r === reden);
  if (bekend === undefined) return { geldig: false, fout: 'onbekende reden' };
  const tekst = toelichting?.trim() ?? '';
  if (tekst.length > MAX_TOELICHTING) return { geldig: false, fout: 'toelichting te lang' };
  if (bekend === 'anders' && tekst === '') return { geldig: false, fout: 'toelichting ontbreekt' };
  return { geldig: true, reden: bekend, toelichting: tekst === '' ? null : tekst };
}

/** De meldingen die bij overdragen meegaan: alles wat niet afgerond is (C-R06, 4b). */
export function teOverdragen(meldingen: readonly { readonly id: string; readonly status: Status }[]): string[] {
  return meldingen.filter((m) => m.status !== 'afgerond').map((m) => m.id);
}
