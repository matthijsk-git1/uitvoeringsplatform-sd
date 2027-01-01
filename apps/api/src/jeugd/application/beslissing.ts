import { stilstandVan } from '../../afwijzen/domain/aanvulling.js';
import { binnenDeTabel } from '../../kalender/domain/feestdagen.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { geldendeAanvulling } from '../domain/aanvulvraag.js';
import { bepaalBeslistermijn } from '../domain/beslistermijn.js';
import type { Jeugdaanvraag } from './jeugdopslag.js';

/** De uiterste beslisdatum met uitleg (R-038); `einddatum` is null als de feestdagentabel het jaar niet kent (ADR-0015), en zolang de termijn stilstaat. */
export interface Beslissing {
  readonly einddatum: Kalenderdatum | null;
  readonly uitleg: string;
  /** Wacht de gemeente op een aanvulling (R-094)? Dan is er nog geen einddatum. */
  readonly staatStil: boolean;
}

const ONBEKENDE_TERMIJN = 'De uiterste datum van het besluit is voor deze aanvraag niet te berekenen.';

/** Met het uitstel waarmee de ouder instemde, en de dagen waarop de gemeente op een aanvulling wachtte (R-094). */
export function beslissingVoor(
  { datumVanOntvangst, uitstel, aanvulling }: Pick<Jeugdaanvraag, 'datumVanOntvangst' | 'uitstel' | 'aanvulling'>,
  vandaag: Kalenderdatum,
): Beslissing {
  return binnenDeTabel(
    () => {
      const geldend = geldendeAanvulling(aanvulling);
      const stilstand = geldend === undefined ? null : stilstandVan(geldend, vandaag);
      const { einddatum, uitleg } = bepaalBeslistermijn(datumVanOntvangst, uitstel, stilstand);
      return { einddatum, uitleg, staatStil: einddatum === null };
    },
    () => ({ einddatum: null, uitleg: ONBEKENDE_TERMIJN, staatStil: false }),
  );
}
