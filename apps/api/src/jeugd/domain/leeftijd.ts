import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// De leeftijd op een dag, voor R-037 en R-039 (docs/context/jeugd/regels.md). Nooit opgeslagen: elke toets rekent haar
// opnieuw uit de geboortedatum. [A] Wie op 29 februari geboren is, wordt in een gewoon jaar op 1 maart een jaar ouder.

/** Hele jaren op `dag`; negatief voor wie nog niet geboren is. */
export function leeftijdOp(geboortedatum: Kalenderdatum, dag: Kalenderdatum): number {
  const jaren = Number(dag.slice(0, 4)) - Number(geboortedatum.slice(0, 4));
  return dag.slice(5) < geboortedatum.slice(5) ? jaren - 1 : jaren;
}
