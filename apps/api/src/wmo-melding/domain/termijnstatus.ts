import { type Kalenderdatum, dagenTussen } from '../../kalender/domain/kalenderdatum.js';
import { type Dringendheid, dringendheid } from '../../signaalgrens/domain/signaalgrens.js';

// R-002 Termijnrisico in de werkvoorraad (docs/context/wmo-melding/regels.md).
// Eigen productregel [P], geen wettelijke regel. Resterende kalenderdagen tot de einddatum
// van R-001 (dus na een eventuele verschuiving door de Atw), op de peildatum.
// Is het onderzoek op of vóór de peildatum uitgevoerd (R-013: de dag van de eerste verstrekking, in Nederlandse
// tijd), dan `onderzoek uitgevoerd`, zonder resterende dagen [P] (besluit 9, Matthijs 2026-12-05; concept V-TS1).

export type Termijnstatus = Dringendheid | 'onderzoek uitgevoerd';

export interface TermijnstatusUitkomst {
  readonly regel: 'R-002';
  readonly status: Termijnstatus;
  /** Null bij `onderzoek uitgevoerd`: de termijn loopt dan niet meer. */
  readonly resterendeDagen: number | null;
}

/** De status als het onderzoek is uitgevoerd; daarvoor is het einde van de termijn niet nodig. */
export const ONDERZOEK_UITGEVOERD: TermijnstatusUitkomst = {
  regel: 'R-002',
  status: 'onderzoek uitgevoerd',
  resterendeDagen: null,
};

/** Is het onderzoek op de peildatum al uitgevoerd? `uitgevoerdOp`: de dag van de eerste verstrekking (R-013). */
export function uitgevoerdOpPeildatum(uitgevoerdOp: Kalenderdatum | null, peildatum: Kalenderdatum): boolean {
  return uitgevoerdOp !== null && uitgevoerdOp <= peildatum;
}

export function bepaalTermijnstatus(
  einddatum: Kalenderdatum,
  peildatum: Kalenderdatum,
  /** De signaalgrens van de gemeente op de peildatum (R-077). */
  letOpVanaf: number,
  uitgevoerdOp: Kalenderdatum | null = null,
): TermijnstatusUitkomst {
  if (uitgevoerdOpPeildatum(uitgevoerdOp, peildatum)) return ONDERZOEK_UITGEVOERD;
  const resterendeDagen = dagenTussen(peildatum, einddatum);
  return { regel: 'R-002', status: dringendheid(resterendeDagen, letOpVanaf), resterendeDagen };
}
