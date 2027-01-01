import { binnenDeTabel } from '../../kalender/domain/feestdagen.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bepaalBeslistermijn } from '../domain/beslistermijn.js';
import type { Jeugdaanvraag } from './jeugdopslag.js';

/** De uiterste beslisdatum met uitleg (R-038); `einddatum` is null als de feestdagentabel het jaar niet kent (ADR-0015). */
export interface Beslissing {
  readonly einddatum: Kalenderdatum | null;
  readonly uitleg: string;
}

const ONBEKENDE_TERMIJN = 'De uiterste datum van het besluit is voor deze aanvraag niet te berekenen.';

/** Met het uitstel waarmee de ouder instemde (R-094). */
export function beslissingVoor({
  datumVanOntvangst,
  uitstel,
}: Pick<Jeugdaanvraag, 'datumVanOntvangst' | 'uitstel'>): Beslissing {
  return binnenDeTabel(
    () => {
      const { einddatum, uitleg } = bepaalBeslistermijn(datumVanOntvangst, uitstel);
      return { einddatum, uitleg };
    },
    () => ({ einddatum: null, uitleg: ONBEKENDE_TERMIJN }),
  );
}
