import type { GemeenteId } from '../../gemeente/gemeente.js';
import { type MisluktBericht, perBericht } from '../../wachtrij/per-bericht.js';
import type { MeldingVerdelen } from './melding-verdelen.js';

// R-009 Opnieuw verdelen (docs/context/wmo-melding/regels.md; ADR-0027, aanvulling 2026-12-25; AUD-045). Verdelen gebeurt direct na de
// ontvangst, in een eigen transactie. Mislukt dat, dan bleef de melding liggen tot de teamleider haar zag. Deze ronde pakt haar
// alsnog op: een nieuwe melding zonder consulent en zonder één regel in de geschiedenis van toewijzingen. Heeft de verdeelregel al
// besloten, ook met "niemand gevonden", of wees iemand haar toe, dan is ze niet meer onverdeeld en blijft ze ongemoeid (GC-041).

/** Pas vijf minuten na de ontvangst: eerst loopt het gewone verdelen. */
const OPNIEUW_NA_MS = 5 * 60_000;

export interface OnverdeeldLezer {
  /**
   * De meldingen met status `nieuw`, ontvangen vóór dit tijdstip (ISO), zonder consulent en zonder toewijzing, bij een team met een
   * verdeelregel. Oudste eerst, hoogstens een vast aantal.
   */
  onverdeeld(gemeente: GemeenteId, ontvangenVoor: string): Promise<string[]>;
}

export interface Rondeverslag {
  /** De meldingen die nu alsnog verdeeld zijn, ook als de regel niemand vond. */
  readonly verdeeld: readonly string[];
  /** Wat opnieuw een fout gaf; de volgende ronde probeert het weer. */
  readonly mislukt: readonly MisluktBericht[];
}

export class OnverdeeldVerdelen {
  constructor(
    private readonly lezer: OnverdeeldLezer,
    private readonly verdelen: Pick<MeldingVerdelen, 'verdeel'>,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** Eén ronde voor één gemeente. Een fout bij één melding houdt de andere niet tegen (LES-0033). */
  async ronde(gemeente: GemeenteId): Promise<Rondeverslag> {
    const voor = new Date(Date.parse(this.nu()) - OPNIEUW_NA_MS).toISOString();
    const verdeeld: string[] = [];
    const mislukt = await perBericht(
      await this.lezer.onverdeeld(gemeente, voor),
      async (id) => {
        // Kwam iemand ertussen, dan ziet `verdeel` dat na de lock op het team en verandert er niets.
        if ((await this.verdelen.verdeel(gemeente, id)).uitkomst === 'verdeeld') verdeeld.push(id);
      },
      async () => {},
    );
    return { verdeeld, mislukt };
  }
}
