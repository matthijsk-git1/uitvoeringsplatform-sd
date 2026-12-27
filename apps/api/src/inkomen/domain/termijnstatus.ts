import { dagenTussen, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Beslissing } from './aanvulling.js';

// R-061 Hoe dringend het besluit is (docs/context/inkomen/regels.md). Eigen productregel [P], geen wettelijke regel: dezelfde grenzen als R-002 van
// wmo-melding en R-038 van jeugd. Eigen code, want de domeinen delen geen regels (ADR-0042).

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

/** Null als er niets loopt: het besluit is bekendgemaakt, of de gemeente wacht op stukken en de laatste dag is nog niet bekend. */
export function lopendeTermijn(
  { einddatum, staatStil, loopt }: Pick<Beslissing, 'einddatum' | 'staatStil'> & { readonly loopt: boolean },
  peildatum: Kalenderdatum,
): LopendeTermijn | null {
  if (!loopt || staatStil) return null;
  const resterendeDagen = dagenTussen(peildatum, einddatum);
  return { status: statusBij(resterendeDagen), resterendeDagen };
}

/** De beslissing met haar termijn zoals ze er nu voorstaat. Na het bekendmaken staat er niets meer stil. */
export const termijnNu = (
  beslissing: Beslissing,
  loopt: boolean,
  peildatum: Kalenderdatum,
): { readonly beslissing: Beslissing; readonly termijn: LopendeTermijn | null } => ({
  beslissing: { ...beslissing, staatStil: beslissing.staatStil && loopt },
  termijn: lopendeTermijn({ ...beslissing, loopt }, peildatum),
});
