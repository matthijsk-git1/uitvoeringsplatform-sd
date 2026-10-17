/**
 * Hoe vaak één afzender iets mag binnen een venster (dreigingsmodel M4). Een vast venster per
 * sleutel, in het geheugen van één BFF-instantie, zonder extra pakket. Verlopen vensters worden
 * opgeruimd zodra er veel sleutels zijn, zodat de limiet zelf het geheugen niet vult.
 */
export class Snelheidslimiet {
  readonly #vensters = new Map<string, { start: number; aantal: number }>();

  constructor(
    private readonly nu: () => number,
    private readonly maximaal: number,
    private readonly vensterMs: number,
    private readonly opruimenVanaf = 10_000,
  ) {}

  /** Telt de aanvraag mee en zegt of hij binnen de limiet valt. */
  mag(sleutel: string): boolean {
    const nu = this.nu();
    if (this.#vensters.size >= this.opruimenVanaf) this.#ruimOp(nu);
    const venster = this.#vensters.get(sleutel);
    if (!venster || nu - venster.start >= this.vensterMs) {
      this.#vensters.set(sleutel, { start: nu, aantal: 1 });
      return true;
    }
    venster.aantal += 1;
    return venster.aantal <= this.maximaal;
  }

  /** Seconden tot het venster van deze sleutel afloopt, voor Retry-After. */
  wachttijdSeconden(sleutel: string): number {
    const venster = this.#vensters.get(sleutel);
    if (!venster) return 0;
    return Math.max(1, Math.ceil((venster.start + this.vensterMs - this.nu()) / 1000));
  }

  #ruimOp(nu: number): void {
    for (const [sleutel, venster] of this.#vensters) {
      if (nu - venster.start >= this.vensterMs) this.#vensters.delete(sleutel);
    }
  }
}
