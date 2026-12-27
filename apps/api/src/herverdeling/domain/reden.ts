// De reden bij herverdelen en overdragen, voor elk domein dezelfde (R-010 in docs/context/wmo-melding/regels.md; R-041 in
// docs/context/jeugd/regels.md). Eigen productregel [P], geen wettelijke eis.
// - C-R05: een vaste lijst redenen; bij `anders` is een toelichting verplicht. Een lijst is te tellen en houdt inhoud over de
//   inwoner of het gezin uit een veld dat daar niet voor is.
// - [P] Een toelichting is hoogstens 500 tekens: genoeg voor een reden, te kort voor een verslag.

export const HERVERDEELREDENEN = ['afwezig', 'uit dienst', 'te hoge belasting', 'anders'] as const;

export type Herverdeelreden = (typeof HERVERDEELREDENEN)[number];

/**
 * Bij een overdracht aan een ander team een eigen lijst (AUD-017) [P]: dat een consulent afwezig is, is een reden om die te vervangen,
 * niet om de zaak naar een ander team te brengen.
 */
export const TEAMOVERDRACHTREDENEN = ['hoort bij een ander team', 'te hoge belasting', 'anders'] as const;

export type Teamoverdrachtreden = (typeof TEAMOVERDRACHTREDENEN)[number];

const MAX_TOELICHTING = 500;

/** De fouten van `toetsReden`; de API geeft ze bij een 422 als `reden` (ADR-0028, aanvulling 2026-12-04). */
export type Redenfout = 'reden ontbreekt' | 'onbekende reden' | 'toelichting ontbreekt' | 'toelichting te lang';

export type RedentoetsUit<R extends string> =
  | { readonly geldig: true; readonly reden: R; readonly toelichting: string | null }
  | { readonly geldig: false; readonly fout: Redenfout };

export type Redentoets = RedentoetsUit<Herverdeelreden>;

/** Toetst een reden en een toelichting aan een vaste lijst; bij `anders` is een toelichting verplicht. */
export function toetsRedenUit<R extends string>(
  redenen: readonly R[],
  reden: string | undefined,
  toelichting: string | undefined,
): RedentoetsUit<R> {
  if (reden === undefined || reden.trim() === '') return { geldig: false, fout: 'reden ontbreekt' };
  const bekend = redenen.find((r) => r === reden);
  if (bekend === undefined) return { geldig: false, fout: 'onbekende reden' };
  const tekst = toelichting?.trim() ?? '';
  if (tekst.length > MAX_TOELICHTING) return { geldig: false, fout: 'toelichting te lang' };
  if (bekend === 'anders' && tekst === '') return { geldig: false, fout: 'toelichting ontbreekt' };
  return { geldig: true, reden: bekend, toelichting: tekst === '' ? null : tekst };
}

export function toetsReden(reden: string | undefined, toelichting: string | undefined): Redentoets {
  return toetsRedenUit(HERVERDEELREDENEN, reden, toelichting);
}

export type Toewijsredenfout = Redenfout | 'reden hoort niet bij een eerste toewijzing';

export type Toewijsredentoets =
  | { readonly geldig: true; readonly reden: Herverdeelreden | null; readonly toelichting: string | null }
  | { readonly geldig: false; readonly fout: Toewijsredenfout };

/**
 * De reden bij wie de zaak nu heeft. Heeft niemand haar, dan hoort er geen reden bij: de redenen gaan over de consulent die de zaak kwijtraakt
 * (R-041 van Jeugd; R-010 van de Wmo, AUD-067). Van de ene consulent naar de andere is ze verplicht.
 */
export function toetsRedenBijToewijzing(
  huidig: string | null,
  reden: string | undefined,
  toelichting: string | undefined,
): Toewijsredentoets {
  if (huidig !== null) return toetsReden(reden?.trim(), toelichting);
  if ((reden?.trim() ?? '') !== '' || (toelichting?.trim() ?? '') !== '') {
    return { geldig: false, fout: 'reden hoort niet bij een eerste toewijzing' };
  }
  return { geldig: true, reden: null, toelichting: null };
}
