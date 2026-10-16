import { type Kalenderdatum, dagenTussen } from './kalenderdatum.js';

// R-002 Termijnrisico in de werkvoorraad (docs/context/wmo-melding/regels.md).
// Eigen productregel [P], geen wettelijke regel. Resterende kalenderdagen tot de einddatum
// van R-001 (dus na een eventuele verschuiving door de Atw), op de peildatum.

export type Termijnstatus = 'ruim' | 'let op' | 'vandaag' | 'verstreken';

export interface TermijnstatusUitkomst {
  readonly regel: 'R-002';
  readonly status: Termijnstatus;
  readonly resterendeDagen: number;
}

export function bepaalTermijnstatus(einddatum: Kalenderdatum, peildatum: Kalenderdatum): TermijnstatusUitkomst {
  const resterendeDagen = dagenTussen(peildatum, einddatum);
  const status: Termijnstatus =
    resterendeDagen > 14 ? 'ruim' : resterendeDagen >= 1 ? 'let op' : resterendeDagen === 0 ? 'vandaag' : 'verstreken';
  return { regel: 'R-002', status, resterendeDagen };
}
