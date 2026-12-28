import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Gezagsantwoord } from '../domain/gezag.js';
import type { Bsn } from '../domain/koppelen.js';

// Poort naar de bron over gezag (ADR-0043, optie 1A). Alleen het antwoord van de bron: wat het betekent voor wie iets wil
// doen, beslist het domein (R-039 in docs/context/jeugd/regels.md). Een echte bevraging van de BRP of van de
// bevoegdheidsverklaringsdienst vervangt alleen de adapter (ADR-0001).

/** Het antwoord over één kind. */
export interface GezagOverKind {
  readonly kind: Bsn;
  readonly antwoord: Gezagsantwoord;
  /** Wie het gezag heeft, voor zover de bron personen noemt: één ouder bij eenhoofdig gezag, twee bij gezamenlijk. */
  readonly gezagsdragers: readonly Bsn[];
  /** Zegt de bron dat dit gezag in onderzoek is? Dan staat het antwoord ter discussie (B-071). */
  readonly inOnderzoek: boolean;
}

/** De bron gaf geen antwoord, of niet op tijd. Zonder oorzaak: die kan een BSN bevatten. */
export class GezagsbronNietBereikbaar extends Error {
  constructor() {
    super('De gezagsbron is niet bereikbaar');
    this.name = 'GezagsbronNietBereikbaar';
  }
}

export interface Gezagsbron {
  /** Hoe de bron heet in een vaststelling, zodat later te zien is wie het zei (dreigingsmodel `jeugd.md` JG-R2). */
  readonly naam: string;
  /** Het gezag over dit kind; undefined als de bron het kind niet kent. */
  gezagOver(gemeente: GemeenteId, kind: Bsn): Promise<GezagOverKind | undefined>;
  /** De kinderen van wie deze persoon volgens de bron gezag heeft. Leeg als er geen zijn. */
  kinderenVan(gemeente: GemeenteId, ouder: Bsn): Promise<readonly GezagOverKind[]>;
}

/** Hoe lang een vraag aan de bron hoogstens duurt (ADR-0043): te laat telt als niet bereikbaar. [P] */
export const GEZAGSBRON_TIJDSLIMIET_MS = 2000;

/**
 * Dezelfde bron, met een tijdslimiet per vraag. Elke fout van de bron wordt `GezagsbronNietBereikbaar`: wie de poort
 * gebruikt, kent zo maar één manier waarop het misgaat, en die is dicht.
 */
export function metTijdslimiet(bron: Gezagsbron, tijdslimietMs: number = GEZAGSBRON_TIJDSLIMIET_MS): Gezagsbron {
  const binnen = async <T>(vraag: () => Promise<T>): Promise<T> => {
    let klok: NodeJS.Timeout | undefined;
    const teLaat = new Promise<never>((_ok, nee) => {
      klok = setTimeout(() => nee(new GezagsbronNietBereikbaar()), tijdslimietMs);
    });
    try {
      return await Promise.race([vraag(), teLaat]);
    } catch {
      throw new GezagsbronNietBereikbaar();
    } finally {
      clearTimeout(klok);
    }
  };
  return {
    naam: bron.naam,
    gezagOver: (gemeente, kind) => binnen(() => bron.gezagOver(gemeente, kind)),
    kinderenVan: (gemeente, ouder) => binnen(() => bron.kinderenVan(gemeente, ouder)),
  };
}
