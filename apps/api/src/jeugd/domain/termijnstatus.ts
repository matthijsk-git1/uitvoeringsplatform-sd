import { dagenTussen, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// R-038 De termijnstatus van een aanvraag jeugdhulp (docs/context/jeugd/regels.md). Eigen productregel [P], geen wettelijke regel: dezelfde
// grenzen als R-002 van wmo-melding. Eigen code, want de domeinen delen geen regels (ADR-0042).

export type Termijnstatus = 'ruim' | 'let op' | 'vandaag' | 'verstreken';

export interface LopendeTermijn {
  readonly status: Termijnstatus;
  /** Kalenderdagen tot de uiterste beslisdatum; negatief als die voorbij is. */
  readonly resterendeDagen: number;
}

/** `let op` vanaf zoveel resterende dagen of minder (en minstens één). */
const LET_OP_VANAF_DAGEN = 14;

function statusBij(resterendeDagen: number): Termijnstatus {
  if (resterendeDagen > LET_OP_VANAF_DAGEN) return 'ruim';
  if (resterendeDagen > 0) return 'let op';
  return resterendeDagen === 0 ? 'vandaag' : 'verstreken';
}

/** Null als er geen termijn loopt (bekendgemaakt, of het dossier is dicht) of als de uiterste beslisdatum onbekend is. */
export function lopendeTermijn(
  { einddatum, loopt }: { readonly einddatum: Kalenderdatum | null; readonly loopt: boolean },
  peildatum: Kalenderdatum,
): LopendeTermijn | null {
  if (!loopt || einddatum === null) return null;
  const resterendeDagen = dagenTussen(peildatum, einddatum);
  return { status: statusBij(resterendeDagen), resterendeDagen };
}
