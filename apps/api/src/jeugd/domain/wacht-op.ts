import type { Toewijzingsstand } from './aanbiedertoewijzing.js';
import type { Besluitstand } from './besluit.js';
import type { Jeugdstand } from './toewijzen.js';

// R-041 Op wie een aanvraag jeugdhulp wacht (docs/context/jeugd/regels.md; AUD-065). Eigen productregel [P], geen wettelijke eis. Afgeleid
// uit wat er al is vastgelegd en nergens opgeslagen (ADR-0029). Het zegt wie aan zet is en niets over de inhoud van de zaak.

/** `inwoner` is de ouder die aanvroeg: zo heet hij in elk domein, ook in de terugblik (ADR-0053). */
export const WACHT_OP = ['consulent', 'besluitvormer', 'aanbieder', 'inwoner', 'teamleider'] as const;
export type WachtOp = (typeof WACHT_OP)[number];

/** Het bericht is weg, of het gaat vanzelf weg: de aanbieder moet nog antwoorden (R-044, R-045). */
const WACHT_OP_ANTWOORD: readonly (Toewijzingsstand | null)[] = ['klaargezet', 'verzonden'];

/** Zolang de consulent het besluit nog voorbereidt. Dat hij intussen verder kan met een concept, maakt hem niet aan zet. */
const NOG_TE_BESLUITEN: readonly Besluitstand[] = ['geen concept', 'concept'];

export function wachtOp(zaak: {
  readonly stand: Jeugdstand;
  readonly openTaak: boolean;
  readonly besluit: Besluitstand;
  /** Wacht de gemeente op een aanvulling (R-094)? */
  readonly wachtOpAanvulling: boolean;
  /** De stand van de toewijzing aan de aanbieder; null zolang er geen is. */
  readonly toewijzing: Toewijzingsstand | null;
}): WachtOp {
  if (zaak.stand === 'nog niet toegewezen') return 'teamleider';
  // Een open taak voor de consulent gaat altijd voor.
  if (zaak.openTaak || zaak.stand !== 'in behandeling') return 'consulent';
  if (zaak.besluit === 'wacht op vaststellen') return 'besluitvormer';
  if (zaak.wachtOpAanvulling && NOG_TE_BESLUITEN.includes(zaak.besluit)) return 'inwoner';
  return zaak.besluit === 'bekendgemaakt' && WACHT_OP_ANTWOORD.includes(zaak.toewijzing) ? 'aanbieder' : 'consulent';
}
