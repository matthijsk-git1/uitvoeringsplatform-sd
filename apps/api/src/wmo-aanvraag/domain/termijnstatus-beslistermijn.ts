import { type Kalenderdatum, dagenTussen } from '../../wmo-melding/domain/kalenderdatum.js';

// R-027 De beslistermijn in werkvoorraad en teamwerkvoorraad (docs/context/wmo-aanvraag/regels.md).
// Eigen productregel [P] (besluit 8), geen wettelijke regel. Resterende kalenderdagen tot het einde van de
// beslistermijn (R-026, dus na een eventuele verschuiving door de Atw), op de peildatum. De grenzen zijn krapper dan
// bij de onderzoekstermijn (R-002), omdat de termijn twee weken is en geen zes; ze zijn een voorstel en worden later
// per gemeente instelbaar.

export type TermijnstatusBeslistermijn = 'ruim' | 'let op' | 'vandaag' | 'verstreken';

export interface TermijnstatusBeslistermijnUitkomst {
  readonly regel: 'R-027';
  readonly status: TermijnstatusBeslistermijn;
  readonly resterendeDagen: number;
}

/** `let op` vanaf zoveel resterende dagen of minder (en minstens één). */
export const LET_OP_VANAF_DAGEN = 5;

export function bepaalTermijnstatusBeslistermijn(
  einddatum: Kalenderdatum,
  peildatum: Kalenderdatum,
): TermijnstatusBeslistermijnUitkomst {
  const resterendeDagen = dagenTussen(peildatum, einddatum);
  const status: TermijnstatusBeslistermijn =
    resterendeDagen > LET_OP_VANAF_DAGEN
      ? 'ruim'
      : resterendeDagen >= 1
        ? 'let op'
        : resterendeDagen === 0
          ? 'vandaag'
          : 'verstreken';
  return { regel: 'R-027', status, resterendeDagen };
}
