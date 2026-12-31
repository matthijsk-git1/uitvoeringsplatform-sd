import { type Kalenderdatum, formatteerLang } from '../../kalender/domain/kalenderdatum.js';
import type { Stilstand } from './aanvulling.js';
import { dagenUitstel, type Uitstelperiode } from './uitstel.js';

// Hoe lang de beslistermijn stilstond, door uitstel met instemming en door een vraag om aanvulling samen: R-026, R-089 en R-090
// (docs/context/wmo-aanvraag/regels.md) en R-038 en R-094 (docs/context/jeugd/regels.md). Gedeeld door Wmo en Jeugd.
// - B-007, Awb art. 4:15 lid 1 onder a en lid 2 onder a [F]. Een dag die in beide valt, telt één keer.
// - Vraagt de gemeente pas op of na de laatste dag van de termijn, dan is er niets meer om stil te zetten.

export interface Stilgestaan {
  readonly dagen: number;
  /** Waarom die dagen erbij komen, als bijzin bij "omdat"; leeg zonder dagen. */
  readonly omdat: string;
  /** De eerste dag, als de termijn nu nog stilstaat: dan is er geen einde te noemen. */
  readonly stilVanaf: Kalenderdatum | null;
}

export function stilgestaan(
  uitstel: readonly Pick<Uitstelperiode, 'eersteDag' | 'laatsteDag'>[],
  aanvulling: Stilstand | null,
  /** Het einde van de termijn met alleen het uitstel erbij. */
  einddatum: (dagen: number) => Kalenderdatum,
): Stilgestaan {
  const instemming = 'er schriftelijk is ingestemd met uitstel';
  const alleenUitstel = dagenUitstel(uitstel);
  const zonder = { dagen: alleenUitstel, omdat: alleenUitstel === 0 ? '' : instemming, stilVanaf: null };
  if (aanvulling === null || aanvulling.eersteDag > einddatum(alleenUitstel)) return zonder;
  const { eersteDag, laatsteDag } = aanvulling;
  if (laatsteDag === null) return { ...zonder, stilVanaf: eersteDag };
  return {
    dagen: dagenUitstel([...uitstel, { eersteDag, laatsteDag }]),
    omdat:
      alleenUitstel === 0
        ? 'de gemeente zo lang op een aanvulling van de aanvraag wachtte'
        : `${instemming} en de gemeente op een aanvulling van de aanvraag wachtte`,
    stilVanaf: null,
  };
}

/** De uitleg bij een termijn die nog stilstaat. */
export const uitlegStilstand = (stilVanaf: Kalenderdatum): string =>
  'De gemeente wacht op een aanvulling van de aanvraag. Daarom staat de termijn om te beslissen stil vanaf ' +
  `${formatteerLang(stilVanaf)}. De dagen waarop de gemeente wacht, komen erbij (Algemene wet bestuursrecht, art. 4:15).`;
