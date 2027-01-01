import { achtWekenNaDeAanvraag, type TermijnVanAchtWeken } from '../../kalender/domain/acht-weken.js';
import type { Stilstand } from '../../afwijzen/domain/aanvulling.js';
import { stilgestaan, uitlegStilstand } from '../../afwijzen/domain/stilstand.js';
import type { Uitstelperiode } from '../../afwijzen/domain/uitstel.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// R-038 De beslistermijn voor een aanvraag jeugdhulp (docs/context/jeugd/regels.md): acht weken, want de Jeugdwet noemt geen termijn (B-024).
// Uitstel waarmee de ouder schriftelijk instemde en het wachten op een aanvulling tellen erbij (R-094). Wachten op de andere ouder schort niet op.

export interface Beslistermijn extends Omit<TermijnVanAchtWeken, 'einddatum'> {
  readonly regel: 'R-038';
  /** Null zolang de termijn stilstaat, omdat de gemeente op een aanvulling wacht. */
  readonly einddatum: Kalenderdatum | null;
}

type Uitstel = readonly Pick<Uitstelperiode, 'eersteDag' | 'laatsteDag'>[];

export function bepaalBeslistermijn(
  datumVanOntvangst: Kalenderdatum,
  uitstel?: Uitstel,
): Beslistermijn & { readonly einddatum: Kalenderdatum };
export function bepaalBeslistermijn(
  datumVanOntvangst: Kalenderdatum,
  uitstel: Uitstel,
  aanvulling: Stilstand | null,
): Beslistermijn;
export function bepaalBeslistermijn(
  datumVanOntvangst: Kalenderdatum,
  uitstel: Uitstel = [],
  aanvulling: Stilstand | null = null,
): Beslistermijn {
  const stil = stilgestaan(
    uitstel,
    aanvulling,
    (dagen) => achtWekenNaDeAanvraag(datumVanOntvangst, { dagen, omdat: '' }).einddatum,
  );
  const termijn = achtWekenNaDeAanvraag(datumVanOntvangst, stil);
  if (stil.stilVanaf === null) return { regel: 'R-038', ...termijn };
  const uitleg = uitlegStilstand(stil.stilVanaf);
  return { regel: 'R-038', ...termijn, einddatum: null, verschuiving: null, uitleg, bronnen: ['B-007'] };
}
