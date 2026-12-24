import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Mediatype } from '../domain/inhoud.js';

/** De inhoud in de objectopslag (ADR-0030); de adapter is `Objectopslag`. */
export interface Inhoudsopslag {
  bewaar(
    gemeente: GemeenteId,
    inhoud: Uint8Array,
    mediatype: string,
  ): Promise<{ readonly sleutel: string; readonly versie: string; readonly sha256: string; readonly grootte: number }>;
  haal(
    gemeente: GemeenteId,
    opgeslagen: { readonly sleutel: string; readonly versie: string; readonly sha256: string },
  ): Promise<Uint8Array>;
}

/** Een document om te downloaden. */
export interface Documentinhoud {
  readonly id: string;
  readonly mediatype: Mediatype;
  readonly inhoud: Uint8Array;
}
