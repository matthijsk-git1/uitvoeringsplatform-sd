import type { GemeenteId } from '../../gemeente/gemeente.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import {
  type Inrichtingsbestand,
  type Stand,
  vergelijk,
  type Verschil,
  type Wijziging,
} from '../domain/inrichtingsbestand.js';

// Een gemeente inrichten uit een bestand (R-050; ADR-0051, aanvulling 2026-12-25, AUD-050): een beheercommando, geen route. Zonder `voerUit`
// is het een proef. Alles in één transactie: het slaagt helemaal of er verandert niets.

/** Eén transactie op de database van de gemeente, als beheerrol. */
export interface Inrichttransactie {
  stand(): Promise<Stand>;
  /** In de volgorde van de lijst. De geschiedenis en de auditregels schrijft de database zelf (ADR-0051, ADR-0035). */
  schrijf(wijzigingen: readonly Wijziging[]): Promise<void>;
}

export interface Inrichtopslag {
  /** Met `alleenLezen` weigert de database elke wijziging; anders wacht elke andere wijziging van de inrichting tot dit klaar is. */
  transactie<T>(gemeente: GemeenteId, alleenLezen: boolean, werk: (t: Inrichttransactie) => Promise<T>): Promise<T>;
}

export interface Inrichtverslag extends Verschil {
  readonly uitgevoerd: boolean;
}

export class Inrichten {
  constructor(
    private readonly opslag: Inrichtopslag,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** `ookVanDeGemeente` is voor een noodgeval: dan zet het bestand ook goed wat de gemeente zelf beheert (ADR-0052). */
  ronde(
    gemeente: GemeenteId,
    bestand: Inrichtingsbestand,
    voerUit: boolean,
    ookVanDeGemeente = false,
  ): Promise<Inrichtverslag> {
    if (bestand.gemeente !== gemeente) throw new Error('Het bestand is van een andere gemeente');
    return this.opslag.transactie(gemeente, !voerUit, async (t) => {
      const verschil = vergelijk(await t.stand(), bestand, {
        vandaag: dagInNederland(this.nu()),
        ookVanDeGemeente,
      });
      const uitgevoerd = voerUit && verschil.fouten.length === 0;
      if (uitgevoerd) await t.schrijf(verschil.wijzigingen);
      return { ...verschil, uitgevoerd };
    });
  }
}
