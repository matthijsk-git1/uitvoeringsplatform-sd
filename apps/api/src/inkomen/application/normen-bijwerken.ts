import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  type Aandachtspunt,
  aandacht,
  laatsteOver,
  nieuweRijen,
  type Parameterinvoer,
} from '../domain/parameterinvoer.js';
import { PARAMETERNAMEN, type Parameterrij } from '../domain/parameters.js';

// De landelijke bedragen in de database van een gemeente zetten (R-065 en R-066; ADR-0048, optie 2A): een beheercommando, geen route. Zonder
// `voerUit` is het een proef. Alles in één transactie: het slaagt helemaal of er verandert niets.

/** Eén transactie op de database van de gemeente, als beheerrol. */
export interface Normentransactie {
  /** Alle rijen, ook die van de gemeente zelf: wat daarvan afloopt, hoort in het verslag. */
  staand(): Promise<readonly Parameterrij[]>;
  voegToe(rijen: readonly Parameterinvoer[]): Promise<void>;
}

export interface Normenopslag {
  /** Met `alleenLezen` weigert de database elke wijziging; anders wacht elke andere wijziging van de bedragen tot dit klaar is. */
  transactie<T>(gemeente: GemeenteId, alleenLezen: boolean, werk: (t: Normentransactie) => Promise<T>): Promise<T>;
}

export interface Normenverslag {
  readonly uitgevoerd: boolean;
  /** Wat erbij komt, met bij een correctie de rij die tot nu toe telde. */
  readonly nieuw: readonly { readonly rij: Parameterinvoer; readonly vervangt: Parameterrij | undefined }[];
  readonly ongewijzigd: number;
  /** Zoals het er na deze ronde voor staat. */
  readonly aandacht: readonly Aandachtspunt[];
}

export class NormenBijwerken {
  constructor(private readonly opslag: Normenopslag) {}

  ronde(
    gemeente: GemeenteId,
    normen: readonly Parameterinvoer[],
    vandaag: Kalenderdatum,
    voerUit: boolean,
  ): Promise<Normenverslag> {
    return this.opslag.transactie(gemeente, !voerUit, async (t) => {
      const staand = await t.staand();
      const nieuw = nieuweRijen(staand, normen);
      if (voerUit && nieuw.length > 0) await t.voegToe(nieuw);
      const straks = [...staand, ...nieuw];
      // Een gemeente zonder Inkomen heeft geen eigen beleid; dat is dan geen aandachtspunt.
      const namen = PARAMETERNAMEN.filter((naam) => straks.some((r) => r.naam === naam));
      return {
        uitgevoerd: voerUit,
        nieuw: nieuw.map((rij) => ({ rij, vervangt: laatsteOver(staand, rij) })),
        ongewijzigd: normen.length - nieuw.length,
        aandacht: aandacht(straks, namen, vandaag),
      };
    });
  }
}
