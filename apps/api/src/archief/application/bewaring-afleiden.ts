import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  type AfhandelingVanZaak,
  type Bewaarcategorie,
  type BewaringVanZaak,
  bewaringVanZaak,
  GEEN_CATEGORIE,
  type Vastleggingsspoor,
} from '../domain/bewaartermijn.js';

// R-034 De bewaartermijn van een zaak (docs/context/archief/regels.md; ADR-0040). De bewaring wordt bij elke
// opvraging afgeleid op een peildatum: de categorie uit de tabel van de gemeente (1A), de laatste wijziging uit de
// audit (2A) en het resultaat uit de melding en de beschikking (3A). Deze use case schrijft niets, ook geen
// auditregel: wie de zaak of de documenten inziet, heeft de auditregel van dat inzien al (R-034). Hij toetst daarom
// zelf geen toegang; alleen een use case die de toegang al toetste, roept hem aan, met een melding die zij mocht zien.

/** Wat de afleiding van één zaak nodig heeft, in één keer gelezen. */
export interface ZaakVoorBewaring {
  readonly afhandeling: AfhandelingVanZaak;
  /** Tot en met wanneer de voorziening is toegekend, of null als dat niet vastligt. Voor R-035; de termijn van R-034 volgt er niet uit. */
  readonly toegekendTot: Kalenderdatum | null;
  /** Elke auditregel die bij de zaak hoort (ADR-0040, optie 2A: per objecttype afgeleid), in willekeurige volgorde. */
  readonly sporen: readonly Vastleggingsspoor[];
}

export interface Bewaringopslag {
  /** De categorieën uit het selectiebesluit van de gemeente. */
  categorieen(gemeente: GemeenteId): Promise<Bewaarcategorie[]>;
  /** De zaak van deze melding, of undefined als de gemeente de melding niet kent. */
  zaak(gemeente: GemeenteId, melding: string): Promise<ZaakVoorBewaring | undefined>;
}

export class BewaringAfleiden {
  constructor(private readonly opslag: Bewaringopslag) {}

  /** De bewaring van de zaak op de peildatum, "geen categorie", of undefined als de melding niet bestaat. */
  async vanMelding(
    gemeente: GemeenteId,
    melding: string,
    peildatum: Kalenderdatum,
  ): Promise<BewaringVanZaak | typeof GEEN_CATEGORIE | undefined> {
    const zaak = await this.opslag.zaak(gemeente, melding);
    if (zaak === undefined) return undefined;
    return bewaringVanZaak(zaak.afhandeling, zaak.sporen, await this.opslag.categorieen(gemeente), peildatum);
  }
}
