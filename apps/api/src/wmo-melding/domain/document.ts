// R-018 Documenten bij een melding (docs/context/wmo-melding/regels.md; besluiten-briefing-d.md punt 7;
// ADR-0030). Medisch advies en offertes horen bij het onderzoek (I-004, I-006: praktijk). Eigen
// productregels [P]:
// - soort en herkomst uit een vaste lijst, het onderwerp als korte vrije tekst;
// - een nieuw document is niet zichtbaar voor de inwoner; de consulent geeft het bewust vrij;
// - de inhoud zelf toetst `documentinhoud/domain/inhoud.ts`, voor elk domein hetzelfde.

export const DOCUMENTSOORTEN = ['medisch advies', 'offerte', 'persoonlijk plan', 'overig'] as const;
export const HERKOMSTEN = ['inwoner', 'consulent', 'externe partij'] as const;

export type Documentsoort = (typeof DOCUMENTSOORTEN)[number];
export type Herkomst = (typeof HERKOMSTEN)[number];

/** [P] Grens tegen misbruik. */
export const MAX_ONDERWERP = 200;

export interface DocumentInvoer {
  readonly soort?: string | undefined;
  readonly herkomst?: string | undefined;
  readonly onderwerp?: string | undefined;
}

export interface Documentgegevens {
  readonly soort: Documentsoort;
  readonly herkomst: Herkomst;
  readonly onderwerp: string;
}

/**
 * De fouten van `toetsDocument`, als vaste waarden: de API geeft ze bij een 422 als `reden`
 * (ADR-0028, aanvulling 2026-12-04). Een nieuwe fout is een wijziging van dit contract.
 */
export type Documentfout = 'onbekende soort' | 'onbekende herkomst' | 'onderwerp ontbreekt' | 'onderwerp te lang';

const kies = <T extends string>(lijst: readonly T[], waarde: string | undefined): T | undefined =>
  lijst.find((w) => w === waarde);

/** Toetst soort, herkomst en onderwerp. De fout noemt het veld, nooit de inhoud. */
export function toetsDocument(
  invoer: DocumentInvoer,
):
  | { readonly geldig: true; readonly gegevens: Documentgegevens }
  | { readonly geldig: false; readonly fout: Documentfout } {
  const soort = kies(DOCUMENTSOORTEN, invoer.soort);
  if (soort === undefined) return { geldig: false, fout: 'onbekende soort' };
  const herkomst = kies(HERKOMSTEN, invoer.herkomst);
  if (herkomst === undefined) return { geldig: false, fout: 'onbekende herkomst' };
  const onderwerp = invoer.onderwerp?.trim() ?? '';
  if (onderwerp === '') return { geldig: false, fout: 'onderwerp ontbreekt' };
  if (onderwerp.length > MAX_ONDERWERP) return { geldig: false, fout: 'onderwerp te lang' };
  return { geldig: true, gegevens: { soort, herkomst, onderwerp } };
}
