import { binnenDeTabel } from '../../kalender/domain/feestdagen.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bepaalBeslistermijn } from '../domain/beslistermijn.js';

/** De uiterste beslisdatum met uitleg (R-038); `einddatum` is null als de feestdagentabel het jaar niet kent (ADR-0015). */
export interface Beslissing {
  readonly einddatum: Kalenderdatum | null;
  readonly uitleg: string;
}

const ONBEKENDE_TERMIJN = 'De uiterste datum van het besluit is voor deze aanvraag niet te berekenen.';

export function beslissingVoor(datumVanOntvangst: Kalenderdatum): Beslissing {
  return binnenDeTabel(
    () => {
      const { einddatum, uitleg } = bepaalBeslistermijn(datumVanOntvangst);
      return { einddatum, uitleg };
    },
    () => ({ einddatum: null, uitleg: ONBEKENDE_TERMIJN }),
  );
}
