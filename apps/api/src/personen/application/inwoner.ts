import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Bsn } from '../domain/koppelen.js';

/** Wie in het portaal is ingelogd: intern ID, gemeente, rollen en het BSN uit de gesimuleerde DigiD (ADR-0025). */
export interface Inwoner {
  readonly id: string;
  readonly gemeente: GemeenteId;
  readonly rollen: readonly string[];
  readonly bsn: Bsn;
}

/** Zonder de rol inwoner; de route weigert dan al met 403. */
export class GeenInwoner extends Error {
  constructor() {
    super('Geen inwoner');
    this.name = 'GeenInwoner';
  }
}
