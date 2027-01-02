import type { GemeenteId } from '../gemeente/gemeente.js';
import { log, type Log } from '../log/log.js';
import { Gemeenteronde } from '../wachtrij/gemeenteronde.js';
import type { OnverdeeldVerdelen } from './application/onverdeeld-verdelen.js';

/** Elke vijf minuten een ronde: een melding wordt zo vijf tot tien minuten na de ontvangst opnieuw geprobeerd. */
const INTERVAL_MS = 5 * 60_000;

/**
 * De ronde langs onverdeelde meldingen, in het proces van de API (ADR-0027, aanvulling 2026-12-25). Verdelen hoort bij de app-rol en
 * bij dezelfde code als na de ontvangst; een eigen proces zou een eigen rol met dezelfde rechten vragen. Draait de API meer dan één
 * keer, dan beslist de lock op het team wie een melding verdeelt.
 */
export class Verdeelronde extends Gemeenteronde {
  constructor(
    gemeenten: readonly GemeenteId[],
    private readonly onverdeeld: Pick<OnverdeeldVerdelen, 'ronde'>,
    private readonly logboek: Log = log,
  ) {
    super(gemeenten, INTERVAL_MS);
  }

  /** Valt één gemeente uit, dan gaan de andere door. In de log nummers en aantallen, nooit inhoud. */
  protected override async inGemeente(gemeente: GemeenteId): Promise<void> {
    try {
      const { verdeeld, mislukt } = await this.onverdeeld.ronde(gemeente);
      if (verdeeld.length > 0)
        this.logboek.info(gemeente, `alsnog verdeeld na een mislukte poging: ${verdeeld.length}`);
      for (const { bericht, fout } of mislukt) {
        this.logboek.fout(gemeente, `verdelen van melding ${bericht} mislukt`, fout);
      }
    } catch (fout) {
      this.logboek.fout(gemeente, 'ronde langs onverdeelde meldingen mislukt', fout);
    }
  }
}
