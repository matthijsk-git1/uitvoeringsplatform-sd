// De inhoud van een document, voor elk domein hetzelfde (ADR-0030; R-018 van de Wmo en R-042 van jeugd). Alleen PDF, JPEG of
// PNG, herkend aan de eerste bytes, niet aan een naam of een opgegeven type; hoogstens 5 MB. Geen bestandsnaam: die kan
// persoonsgegevens bevatten. Welke soorten documenten er zijn en wie ze ziet, bepaalt het domein zelf.

export const MEDIATYPEN = ['application/pdf', 'image/jpeg', 'image/png'] as const;

export type Mediatype = (typeof MEDIATYPEN)[number];

/** [P] Grens tegen misbruik. */
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

/** De fouten van `toetsInhoud`, als vaste waarden: de API geeft ze bij een 422 als `reden` (ADR-0028, aanvulling 2026-12-04). */
export type Inhoudfout = 'het document is leeg' | 'het document is groter dan 5 MB' | 'alleen PDF, JPEG of PNG';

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
