import type { OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import type { GemeenteId } from '../gemeente/gemeente.js';

/**
 * Een ronde langs alle gemeenten in het proces van de API, telkens een vaste tijd na de vorige (ADR-0027, aanvulling 2026-12-25). Wat er in een gemeente gebeurt, zegt
 * `inGemeente`; die vangt zijn eigen fouten, zodat de andere gemeenten doorgaan. Draait de API meer dan één keer, dan beslist een slot in de database wie iets doet.
 */
export abstract class Gemeenteronde implements OnApplicationBootstrap, OnModuleDestroy {
  #wekker: NodeJS.Timeout | undefined;
  #lopend: Promise<void> = Promise.resolve();
  #gestopt = false;

  constructor(
    private readonly gemeenten: readonly GemeenteId[],
    private readonly intervalMs: number,
  ) {}

  protected abstract inGemeente(gemeente: GemeenteId): Promise<void>;

  onApplicationBootstrap(): void {
    this.#plan();
  }

  /** Eerst de lopende ronde af, zodat de database niet dichtgaat onder een transactie. */
  async onModuleDestroy(): Promise<void> {
    this.#gestopt = true;
    clearTimeout(this.#wekker);
    await this.#lopend;
  }

  async ronde(): Promise<void> {
    for (const gemeente of this.gemeenten) {
      if (this.#gestopt) return;
      await this.inGemeente(gemeente);
    }
  }

  /** Pas na een ronde de volgende: twee rondes van één proces lopen nooit door elkaar. */
  #plan(): void {
    this.#wekker = setTimeout(() => {
      this.#lopend = this.ronde().finally(() => {
        if (!this.#gestopt) this.#plan();
      });
    }, this.intervalMs);
    // De ronde houdt het proces niet in leven.
    this.#wekker.unref();
  }
}
