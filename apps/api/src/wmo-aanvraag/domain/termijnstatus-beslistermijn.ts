import { type Kalenderdatum, dagenTussen } from '../../kalender/domain/kalenderdatum.js';
import { type Dringendheid, dringendheid } from '../../signaalgrens/domain/signaalgrens.js';

// R-027 De beslistermijn in werkvoorraad en teamwerkvoorraad (docs/context/wmo-aanvraag/regels.md).
// Eigen productregel [P] (besluit 8), geen wettelijke regel. Resterende kalenderdagen tot het einde van de
// beslistermijn (R-026, dus na een eventuele verschuiving door de Atw), op de peildatum. De signaalgrens is krapper
// dan bij de onderzoekstermijn (R-002), omdat de termijn twee weken is en geen zes; de gemeente kan haar wijzigen (R-077 van wmo-melding).

/** `staat stil` zolang de gemeente op een aanvulling wacht (R-090): dan is het einde niet bekend. */
export type TermijnstatusBeslistermijn = Dringendheid | 'staat stil';

export interface TermijnstatusBeslistermijnUitkomst {
  readonly regel: 'R-027';
  readonly status: Dringendheid;
  readonly resterendeDagen: number;
}

export function bepaalTermijnstatusBeslistermijn(
  einddatum: Kalenderdatum,
  peildatum: Kalenderdatum,
  /** De signaalgrens van de gemeente op de peildatum (R-077 van wmo-melding). */
  letOpVanaf: number,
): TermijnstatusBeslistermijnUitkomst {
  const resterendeDagen = dagenTussen(peildatum, einddatum);
  return { regel: 'R-027', status: dringendheid(resterendeDagen, letOpVanaf), resterendeDagen };
}
