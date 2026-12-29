import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  isHetzelfde,
  type StaandeWijktabel,
  vergelijk,
  type Wijktabel,
  type Wijktabelverschil,
} from '../domain/wijktabel.js';

// De tabel van het CBS in de database van een gemeente zetten (R-081; ADR-0027, aanvulling 2026-12-29): een beheercommando, geen route. Zonder `voerUit`
// is het een proef. Alles in één transactie: tot het klaar is, zoekt een nieuwe melding nog in de vorige tabel.

/** Eén transactie op de database van de gemeente, als beheerrol. */
export interface Wijktabeltransactie {
  staand(): Promise<StaandeWijktabel>;
  /** Vervangt alle adressen, zet de wijken goed en legt vast dat dit is ingelezen, met een auditregel. */
  vervang(tabel: Wijktabel): Promise<void>;
}

export interface Wijktabelopslag {
  /** Met `alleenLezen` weigert de database elke wijziging. */
  transactie<T>(gemeente: GemeenteId, alleenLezen: boolean, werk: (t: Wijktabeltransactie) => Promise<T>): Promise<T>;
}

export type Wijktabelverslag =
  | { readonly uitkomst: 'ouder dan wat er staat'; readonly staat: Kalenderdatum }
  | {
      readonly uitkomst: 'ingelezen' | 'proef' | 'niets veranderd';
      readonly was: Kalenderdatum | null;
      readonly tabel: Wijktabel;
      readonly verschil: Wijktabelverschil;
    };

export class WijktabelInlezen {
  constructor(private readonly opslag: Wijktabelopslag) {}

  ronde(gemeente: GemeenteId, tabel: Wijktabel, voerUit: boolean): Promise<Wijktabelverslag> {
    return this.opslag.transactie(gemeente, !voerUit, async (t): Promise<Wijktabelverslag> => {
      const staand = await t.staand();
      if (staand.peildatum !== null && tabel.peildatum < staand.peildatum)
        return { uitkomst: 'ouder dan wat er staat', staat: staand.peildatum };
      const verschil = vergelijk(staand, tabel);
      const zelfde = isHetzelfde(staand, tabel, verschil);
      if (voerUit && !zelfde) await t.vervang(tabel);
      const uitkomst = zelfde ? 'niets veranderd' : voerUit ? 'ingelezen' : 'proef';
      return { uitkomst, was: staand.peildatum, tabel, verschil };
    });
  }
}
