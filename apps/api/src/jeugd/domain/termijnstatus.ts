import { dagenTussen, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  type Dringendheid,
  dringendheid,
  grensOp,
  type Signaalgrensrij,
} from '../../signaalgrens/domain/signaalgrens.js';

// R-038 De termijnstatus van een aanvraag jeugdhulp (docs/context/jeugd/regels.md). Eigen productregel [P], geen wettelijke regel: dezelfde
// statussen als R-002 van wmo-melding. Vanaf hoeveel dagen `let op`, kiest de gemeente (R-077 van wmo-melding).

/** `staat stil` zolang de gemeente op een aanvulling wacht (R-094): dan is het einde niet bekend. */
export type Termijnstatus = Dringendheid | 'staat stil';

export interface LopendeTermijn {
  readonly status: Termijnstatus;
  /** Kalenderdagen tot de uiterste beslisdatum; negatief als die voorbij is, en null zolang de termijn stilstaat. */
  readonly resterendeDagen: number | null;
}

/** Null als er geen termijn loopt (bekendgemaakt, of het dossier is dicht) of als de uiterste beslisdatum onbekend is. */
export function lopendeTermijn(
  {
    einddatum,
    staatStil,
    loopt,
  }: { readonly einddatum: Kalenderdatum | null; readonly staatStil: boolean; readonly loopt: boolean },
  peildatum: Kalenderdatum,
  grenzen: readonly Signaalgrensrij[],
): LopendeTermijn | null {
  if (loopt && staatStil) return { status: 'staat stil', resterendeDagen: null };
  if (!loopt || einddatum === null) return null;
  const resterendeDagen = dagenTussen(peildatum, einddatum);
  return { status: dringendheid(resterendeDagen, grensOp(grenzen, 'jeugd-beslissen', peildatum)), resterendeDagen };
}
