// De reden bij herverdelen en overdragen, voor elk domein dezelfde (R-010 in docs/context/wmo-melding/regels.md; R-041 in
// docs/context/jeugd/regels.md). Eigen productregel [P], geen wettelijke eis.
// - C-R05: een vaste lijst redenen; bij `anders` is een toelichting verplicht. Een lijst is te tellen en houdt inhoud over de
//   inwoner of het gezin uit een veld dat daar niet voor is.
// - [P] Een toelichting is hoogstens 500 tekens: genoeg voor een reden, te kort voor een verslag.

export const HERVERDEELREDENEN = ['afwezig', 'uit dienst', 'te hoge belasting', 'anders'] as const;

export type Herverdeelreden = (typeof HERVERDEELREDENEN)[number];

const MAX_TOELICHTING = 500;

/** De fouten van `toetsReden`; de API geeft ze bij een 422 als `reden` (ADR-0028, aanvulling 2026-12-04). */
export type Redenfout = 'reden ontbreekt' | 'onbekende reden' | 'toelichting ontbreekt' | 'toelichting te lang';

export type Redentoets =
  | { readonly geldig: true; readonly reden: Herverdeelreden; readonly toelichting: string | null }
  | { readonly geldig: false; readonly fout: Redenfout };

export function toetsReden(reden: string | undefined, toelichting: string | undefined): Redentoets {
  if (reden === undefined || reden.trim() === '') return { geldig: false, fout: 'reden ontbreekt' };
  const bekend = HERVERDEELREDENEN.find((r) => r === reden);
  if (bekend === undefined) return { geldig: false, fout: 'onbekende reden' };
  const tekst = toelichting?.trim() ?? '';
  if (tekst.length > MAX_TOELICHTING) return { geldig: false, fout: 'toelichting te lang' };
  if (bekend === 'anders' && tekst === '') return { geldig: false, fout: 'toelichting ontbreekt' };
  return { geldig: true, reden: bekend, toelichting: tekst === '' ? null : tekst };
}
