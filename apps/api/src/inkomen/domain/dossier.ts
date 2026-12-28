import { type Kalenderdatum, plusMaanden } from '../../kalender/domain/kalenderdatum.js';
import { type Betaalstand, isBetaald } from './betaling.js';

// R-071 Een dossier sluiten (docs/context/inkomen/regels.md; ADR-0047; V-I15). Eigen productregels [P]:
// - Sluiten is een eigen handeling van de consulent, en kan pas als er niets meer openstaat.
// - Staat er een maand na de laatste stap niets meer open, dan is sluiten een taak (A1).
// - Heropenen is geen handeling. Komt er een feit bij, of blijkt een betaling teruggekomen, dan is het dossier vanzelf weer open. Dat staat nergens: het volgt uit
//   wat er bij het sluiten lag (de view `gesloten_inkomensdossier`, migratie 0109). Het sluit opnieuw met een eigen rij.

export const DOSSIERPUNTEN = [
  'besluit niet bekendgemaakt',
  'betaling niet uitgevoerd',
  'mail niet verstuurd',
  'open taak',
] as const;
export type Dossierpunt = (typeof DOSSIERPUNTEN)[number];

export interface Dossierinhoud {
  /** Per vastgesteld besluit in de reeks: is het bekendgemaakt? */
  readonly besluiten: readonly { readonly bekendgemaakt: boolean }[];
  readonly toegekend: boolean;
  /** De stand van de laatste betaalopdracht; een vervangen opdracht telt niet. Null als er geen is. */
  readonly betaling: Betaalstand | null;
  /** Is er een bericht aan de inwoner waarover de kennisgever nog niet klaar is? */
  readonly mailOpen: boolean;
  /** Is er na de toekenning nog iets te doen (R-070)? */
  readonly taakOpen: boolean;
}

/** Wat het sluiten nu in de weg staat; leeg als het kan. Een lopende bezwaartermijn houdt niets tegen, zoals bij Jeugd. */
export function watNogOpenstaat({
  besluiten,
  toegekend,
  betaling,
  mailOpen,
  taakOpen,
}: Dossierinhoud): readonly Dossierpunt[] {
  const punten: Dossierpunt[] = [];
  if (besluiten.length === 0 || besluiten.some((b) => !b.bekendgemaakt)) punten.push('besluit niet bekendgemaakt');
  // Na een herstel kan er ook zonder toekenning een betaling zijn (ADR-0049); ook die moet klaar zijn.
  if (betaling === null ? toegekend : !isBetaald(betaling)) punten.push('betaling niet uitgevoerd');
  if (mailOpen) punten.push('mail niet verstuurd');
  if (taakOpen) punten.push('open taak');
  return punten;
}

/** Vanaf deze dag vraagt een dossier waarin niets openstaat om sluiten. `stappen` zijn de dagen waarop er iets gebeurde; null zonder stap. */
export function sluitenVanaf(stappen: readonly Kalenderdatum[]): Kalenderdatum | null {
  const laatste = [...stappen].sort().at(-1);
  return laatste === undefined ? null : plusMaanden(laatste, 1);
}
