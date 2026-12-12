// R-033 Opnieuw versturen zonder dubbel bericht (docs/context/wmo-aanvraag/regels.md; ADR-0038, optie 7A).
// - [F] B-002 TR056, IV066: een nieuw bericht krijgt een nieuwe identificatie; het toewijzingsnummer blijft.
// - [F] B-002 OP080: wacht op het retourbericht voor een vervolgbericht. [P] Zolang een later bericht van dezelfde
//   toewijzing bestaat dan dat van de taak, komt er geen nieuw bericht bij (409).
// - [P] Kwam er na een taak `uitgebleven` toch nog een goedkeurend retourbericht, dan is er niets meer te versturen:
//   de handeling handelt de taak af zonder nieuw bericht. [Q] in R-033.
// De handeling gaat altijd uit van een open taak `retourbericht` (R-032): die noemt het bericht waar ze over gaat.

/** Eén bericht van een toewijzing, zonder inhoud. */
export interface BerichtVanToewijzing {
  readonly id: string;
  /** De uitkomst van het retourbericht, of null zolang er geen is. */
  readonly retour: 'goedgekeurd' | 'afgekeurd' | null;
}

export type OordeelOpnieuwVersturen = 'nieuw bericht' | 'intussen goedgekeurd' | 'al een bericht onderweg';

/**
 * Wat opnieuw versturen vanuit een open taak doet. `berichten` zijn alle berichten van de toewijzing, het oudste
 * eerst; `berichtVanTaak` is het bericht waar de taak over gaat.
 */
export function oordeelOpnieuwVersturen(
  berichten: readonly BerichtVanToewijzing[],
  berichtVanTaak: string,
): OordeelOpnieuwVersturen {
  const laatste = berichten.at(-1);
  if (laatste === undefined || laatste.id !== berichtVanTaak) return 'al een bericht onderweg';
  return laatste.retour === 'goedgekeurd' ? 'intussen goedgekeurd' : 'nieuw bericht';
}
