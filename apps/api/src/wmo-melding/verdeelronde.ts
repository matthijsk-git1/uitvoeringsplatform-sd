import type { OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import type { GemeenteId } from '../gemeente/gemeente.js';
import { log, type Log } from '../log/log.js';
import type { OnverdeeldVerdelen } from './application/onverdeeld-verdelen.js';

/** Elke vijf minuten een ronde: een melding wordt zo vijf tot tien minuten na de ontvangst opnieuw geprobeerd. */
const INTERVAL_MS = 5 * 60_000;

/**
 * De ronde langs onverdeelde meldingen, in het proces van de API (ADR-0027, aanvulling 2026-12-25). Verdelen hoort bij de app-rol en
 * bij dezelfde code als na de ontvangst; een eigen proces zou een eigen rol met dezelfde rechten vragen. Draait de API meer dan één
 * keer, dan beslist de lock op het team wie een melding verdeelt.
 */
export class Verdeelronde implements OnApplicationBootstrap, OnModuleDestroy {
  #wekker: NodeJS.Timeout | undefined;
  #lopend: Promise<void> = Promise.resolve();
  #gestopt = false;

  constructor(
    private readonly gemeenten: readonly GemeenteId[],
    private readonly onverdeeld: Pick<OnverdeeldVerdelen, 'ronde'>,
    private readonly logboek: Log = log,
  ) {}

  onApplicationBootstrap(): void {
    this.#plan();
  }

  /** Eerst de lopende ronde af, zodat de database niet dichtgaat onder een transactie. */
  async onModuleDestroy(): Promise<void> {
    this.#gestopt = true;
    clearTimeout(this.#wekker);
    await this.#lopend;
  }

  /** Eén ronde langs alle gemeenten; valt er één uit, dan gaan de andere door. In de log nummers en aantallen, nooit inhoud. */
  async ronde(): Promise<void> {
    for (const gemeente of this.gemeenten) {
      if (this.#gestopt) return;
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

  /** Pas na een ronde de volgende: twee rondes van één proces lopen nooit door elkaar. */
  #plan(): void {
    this.#wekker = setTimeout(() => {
      this.#lopend = this.ronde().finally(() => {
        if (!this.#gestopt) this.#plan();
      });
    }, INTERVAL_MS);
    // De ronde houdt het proces niet in leven.
    this.#wekker.unref();
  }
}
