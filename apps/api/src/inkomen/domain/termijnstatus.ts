import { dagenTussen, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  type Dringendheid,
  dringendheid,
  grensOp,
  type Signaalgrensrij,
} from '../../signaalgrens/domain/signaalgrens.js';
import type { Beslissing } from './aanvulling.js';

// R-061 Hoe dringend het besluit is (docs/context/inkomen/regels.md). Eigen productregel [P], geen wettelijke regel: dezelfde statussen als R-002 van
// wmo-melding en R-038 van jeugd. Vanaf hoeveel dagen `let op`, kiest de gemeente (R-077 van wmo-melding).

export type Termijnstatus = Dringendheid;

export interface LopendeTermijn {
  readonly status: Termijnstatus;
  /** Kalenderdagen tot de uiterste beslisdatum; negatief als die voorbij is. */
  readonly resterendeDagen: number;
}

/** Null als er niets loopt: het besluit is bekendgemaakt, of de gemeente wacht op stukken en de laatste dag is nog niet bekend. */
export function lopendeTermijn(
  { einddatum, staatStil, loopt }: Pick<Beslissing, 'einddatum' | 'staatStil'> & { readonly loopt: boolean },
  peildatum: Kalenderdatum,
  grenzen: readonly Signaalgrensrij[],
): LopendeTermijn | null {
  if (!loopt || staatStil) return null;
  const resterendeDagen = dagenTussen(peildatum, einddatum);
  return { status: dringendheid(resterendeDagen, grensOp(grenzen, 'inkomen-beslissen', peildatum)), resterendeDagen };
}

/** De beslissing met haar termijn zoals ze er nu voorstaat. Na het bekendmaken staat er niets meer stil. */
export const termijnNu = (
  beslissing: Beslissing,
  loopt: boolean,
  peildatum: Kalenderdatum,
  grenzen: readonly Signaalgrensrij[],
): { readonly beslissing: Beslissing; readonly termijn: LopendeTermijn | null } => ({
  beslissing: { ...beslissing, staatStil: beslissing.staatStil && loopt },
  termijn: lopendeTermijn({ ...beslissing, loopt }, peildatum, grenzen),
});
