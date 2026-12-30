import type { Betaalstand } from './betaling.js';
import type { Besluitstand } from './inkomensbesluit.js';
import type { Inkomensstand } from './toewijzen.js';

// R-072 Op wie een aanvraag bijzondere bijstand wacht (docs/context/inkomen/regels.md). Eigen productregel [P], geen wettelijke eis; zoals R-041 van
// jeugd. Afgeleid uit wat er al is vastgelegd en nergens opgeslagen (ADR-0029). Het zegt wie aan zet is en niets over de inhoud van de zaak.

export const WACHT_OP = ['consulent', 'inwoner', 'besluitvormer', 'uitkeringsadministrateur', 'teamleider'] as const;
export type WachtOp = (typeof WACHT_OP)[number];

export interface Zaakvoortgang {
  readonly stand: Inkomensstand;
  /** De gemeente vroeg om stukken, en de termijn staat daarvoor stil (R-063). */
  readonly wachtOpStukken: boolean;
  /** Het besluit op de aanvraag. */
  readonly besluit: Besluitstand;
  /** Is er na het besluit iets waar de consulent zelf iets mee moet (R-069, R-070)? */
  readonly taakOpen: boolean;
  /** Een besluit over terugvorderen waar iemand aan werkt; null als dat er niet is. */
  readonly laterBesluit: Besluitstand | null;
  /** De laatste betaling; null als er niets te betalen is. */
  readonly betaling: Betaalstand | null;
}

/** Deze betalingen vragen niets meer van de uitkeringsadministrateur; een teruggeboekte is een taak voor de consulent (R-069). */
const AFGEROND: readonly Betaalstand[] = ['uitgevoerd', 'teruggeboekt', 'buiten het systeem betaald'];

/** Moet er nog iets met deze betaling gebeuren door wie betaalt, of door het financiële systeem? */
export const isBetalingOnderweg = (betaling: Betaalstand | null): boolean =>
  betaling !== null && !AFGEROND.includes(betaling);

export function wachtOp({ stand, wachtOpStukken, besluit, taakOpen, laterBesluit, betaling }: Zaakvoortgang): WachtOp {
  if (stand === 'nog niet toegewezen') return 'teamleider';
  if (stand === 'toegewezen') return 'consulent';
  if (besluit === 'wacht op vaststellen') return 'besluitvormer';
  if (besluit !== 'bekendgemaakt') return wachtOpStukken ? 'inwoner' : 'consulent';
  if (taakOpen) return 'consulent';
  if (laterBesluit === 'wacht op vaststellen') return 'besluitvormer';
  return isBetalingOnderweg(betaling) ? 'uitkeringsadministrateur' : 'consulent';
}
