import { type Kalenderdatum, kalenderdatum, plusDagen } from './kalenderdatum.js';

// De leeftijd op een dag: R-037 en R-039 (docs/context/jeugd/regels.md), R-062 (docs/context/inkomen/regels.md). Nooit opgeslagen: elke toets rekent haar
// opnieuw uit de geboortedatum. [A] Wie op 29 februari geboren is, wordt in een gewoon jaar op 1 maart een jaar ouder.
// Niet opslaan is een eigen productregel [P]; de bron van een leeftijdsgrens staat bij de regel die haar gebruikt.

/** Hele jaren op `dag`; negatief voor wie nog niet geboren is. */
export function leeftijdOp(geboortedatum: Kalenderdatum, dag: Kalenderdatum): number {
  const jaren = Number(dag.slice(0, 4)) - Number(geboortedatum.slice(0, 4));
  return dag.slice(5) < geboortedatum.slice(5) ? jaren - 1 : jaren;
}

/** De eerste dag waarop iemand `jaren` oud is. */
export function verjaardag(geboortedatum: Kalenderdatum, jaren: number): Kalenderdatum {
  const jaar = Number(geboortedatum.slice(0, 4)) + jaren;
  if (geboortedatum.slice(5) !== '02-29') return kalenderdatum(`${jaar}${geboortedatum.slice(4)}`);
  // De dag na 28 februari: 29 februari in een schrikkeljaar, en anders 1 maart.
  return plusDagen(kalenderdatum(`${jaar}-02-28`), 1);
}
