import type { GemeenteId } from '../../gemeente/gemeente.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type MisluktBericht, perBericht } from '../../wachtrij/per-bericht.js';
import type { MeldingVerdelen } from './melding-verdelen.js';

// R-009 Opnieuw verdelen (docs/context/wmo-melding/regels.md; ADR-0027, aanvulling 2026-12-25; AUD-045). Verdelen gebeurt direct na de
// ontvangst, in een eigen transactie. Mislukt dat, dan bleef de melding liggen tot de teamleider haar zag. Deze ronde pakt haar
// alsnog op: een nieuwe melding zonder consulent en zonder één regel in de geschiedenis van toewijzingen. Heeft de verdeelregel al
// besloten, ook met "niemand gevonden", of wees iemand haar toe, dan is ze niet meer onverdeeld en blijft ze ongemoeid (GC-041).
// Bij een team zonder verdeelregel zoekt de ronde alleen de wijk nog op (R-081).

/** Pas vijf minuten na de ontvangst: eerst loopt het gewone verdelen. */
const OPNIEUW_NA_MS = 5 * 60_000;

/** Per ronde hoogstens zoveel meldingen per gemeente: na een lange storing gaat de rest in de volgende rondes. */
const PER_RONDE = 100;

export interface Onverdeeld {
  readonly id: string;
  /** ISO-tijdstip. */
  readonly ontvangenOp: string;
}

export interface OnverdeeldLezer {
  /**
   * De meldingen met status `nieuw`, ontvangen vóór dit tijdstip (ISO), zonder consulent en zonder toewijzing, bij een team dat op
   * `dag` automatisch verdeelt (R-076) of waarvan de wijk nog niet is opgezocht (R-081). Oudste eerst, hoogstens zoveel, en met `na` alleen wat in die volgorde na die melding komt.
   */
  onverdeeld(
    gemeente: GemeenteId,
    ontvangenVoor: string,
    dag: Kalenderdatum,
    hoogstens: number,
    na?: Onverdeeld,
  ): Promise<readonly Onverdeeld[]>;
}

export interface Rondeverslag {
  /** De meldingen die nu alsnog verdeeld zijn, ook als de regel niemand vond. */
  readonly verdeeld: readonly string[];
  /** Wat opnieuw een fout gaf; de volgende ronde probeert het weer. */
  readonly mislukt: readonly MisluktBericht[];
}

export class OnverdeeldVerdelen {
  /** Per gemeente de laatste melding van een volle ronde. De volgende gaat erachter verder, ook als alles mislukte. */
  readonly #tot = new Map<GemeenteId, Onverdeeld>();

  constructor(
    private readonly lezer: OnverdeeldLezer,
    private readonly verdelen: Pick<MeldingVerdelen, 'verdeel'>,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** Eén ronde voor één gemeente. Een fout bij één melding houdt de andere niet tegen (LES-0033). */
  async ronde(gemeente: GemeenteId): Promise<Rondeverslag> {
    const nu = this.nu();
    const voor = new Date(Date.parse(nu) - OPNIEUW_NA_MS).toISOString();
    const verdeeld: string[] = [];
    const meldingen = await this.lezer.onverdeeld(
      gemeente,
      voor,
      dagInNederland(nu),
      PER_RONDE,
      this.#tot.get(gemeente),
    );
    const mislukt = await perBericht(
      meldingen,
      async ({ id }) => {
        // Kwam iemand ertussen, dan ziet `verdeel` dat na de lock op het team en verandert er niets.
        if ((await this.verdelen.verdeel(gemeente, id)).uitkomst === 'verdeeld') verdeeld.push(id);
      },
      async () => {},
    );
    // Is dit het laatste stuk, dan begint de volgende ronde weer bij de oudste.
    const laatste = meldingen[PER_RONDE - 1];
    if (laatste === undefined) this.#tot.delete(gemeente);
    else this.#tot.set(gemeente, laatste);
    return { verdeeld, mislukt };
  }
}
