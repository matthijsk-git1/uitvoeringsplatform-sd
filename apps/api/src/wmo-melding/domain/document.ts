// R-018 Documenten bij een melding (docs/context/wmo-melding/regels.md; besluiten-briefing-d.md punt 7;
// ADR-0030). Medisch advies en offertes horen bij het onderzoek (I-004, I-006: praktijk). Eigen
// productregels [P]:
// - soort en herkomst uit een vaste lijst, het onderwerp als korte vrije tekst;
// - een nieuw document is niet zichtbaar voor de inwoner; de consulent geeft het bewust vrij;
// - alleen PDF, JPEG of PNG, herkend aan de eerste bytes, niet aan een naam of een opgegeven type;
//   hoogstens 5 MB. Geen bestandsnaam: die kan persoonsgegevens bevatten.

export const DOCUMENTSOORTEN = ['medisch advies', 'offerte', 'persoonlijk plan', 'overig'] as const;
export const HERKOMSTEN = ['inwoner', 'consulent', 'externe partij'] as const;

export type Documentsoort = (typeof DOCUMENTSOORTEN)[number];
export type Herkomst = (typeof HERKOMSTEN)[number];
export type Mediatype = 'application/pdf' | 'image/jpeg' | 'image/png';

/** [P] Grenzen tegen misbruik. */
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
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
 * De fouten van `toetsDocument` en `toetsInhoud`, als vaste waarden: de API geeft ze bij een 422 als `reden`
 * (ADR-0028, aanvulling 2026-12-04). Een nieuwe fout is een wijziging van dit contract.
 */
export type Documentfout = 'onbekende soort' | 'onbekende herkomst' | 'onderwerp ontbreekt' | 'onderwerp te lang';
export type Inhoudfout = 'het document is leeg' | 'het document is groter dan 5 MB' | 'alleen PDF, JPEG of PNG';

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

const begintMet = (inhoud: Uint8Array, bytes: readonly number[]) => bytes.every((b, i) => inhoud[i] === b);

/** Het type aan de eerste bytes (magic numbers); undefined als het geen PDF, JPEG of PNG is. */
export function herkenMediatype(inhoud: Uint8Array): Mediatype | undefined {
  if (begintMet(inhoud, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf'; // %PDF-
  if (begintMet(inhoud, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (begintMet(inhoud, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  return undefined;
}

/** Toetst de inhoud: niet leeg, niet te groot, en een bekend type. */
export function toetsInhoud(
  inhoud: Uint8Array,
): { readonly geldig: true; readonly mediatype: Mediatype } | { readonly geldig: false; readonly fout: Inhoudfout } {
  if (inhoud.byteLength === 0) return { geldig: false, fout: 'het document is leeg' };
  if (inhoud.byteLength > MAX_DOCUMENT_BYTES) return { geldig: false, fout: 'het document is groter dan 5 MB' };
  const mediatype = herkenMediatype(inhoud);
  if (mediatype === undefined) return { geldig: false, fout: 'alleen PDF, JPEG of PNG' };
  return { geldig: true, mediatype };
}
