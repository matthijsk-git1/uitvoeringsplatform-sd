import type { Domein } from '../autorisatie/domain/doelomschrijving.js';
import type { GemeenteId } from '../gemeente/gemeente.js';
import type { Inwoner } from '../personen/application/inwoner.js';

// De berichten van alle domeinen voor een inwoner in één lijst (ADR-0031, aanvulling 2026-12-22): de link in de mail is voor elk
// domein dezelfde. Deze module leest zelf geen bericht. Elk domein levert een bron, en beslist daar of de inwoner het
// bericht nu mag zien en wat er in de audit komt.

interface InDeLijst {
  /** ISO-tijdstip. */
  readonly toegankelijkOp: string;
}

export interface Berichtenbron<L extends InDeLijst = InDeLijst, B extends object = object> {
  readonly domein: Domein;
  /** Alleen of dit domein een bericht met dit ID heeft; zegt niets over wie het mag zien. */
  kent(gemeente: GemeenteId, id: string): Promise<boolean>;
  lijst(inwoner: Inwoner): Promise<readonly L[]>;
  /** Gooit de fout van het domein als het niet mag; de controller maakt er steeds dezelfde 404 van. */
  inzien(inwoner: Inwoner, id: string): Promise<B>;
}

export type MetDomein<T> = T & { readonly domein: Domein };

export class Postvak {
  readonly #bronnen: readonly [Berichtenbron, ...Berichtenbron[]];

  /** Een ID dat niemand kent, gaat naar de eerste bron: die weigert, met een auditregel. */
  constructor(...bronnen: readonly [Berichtenbron, ...Berichtenbron[]]) {
    this.#bronnen = bronnen;
  }

  /** Nieuwste eerst. */
  async lijst(inwoner: Inwoner): Promise<MetDomein<InDeLijst>[]> {
    const berichten: MetDomein<InDeLijst>[] = [];
    for (const bron of this.#bronnen) {
      for (const bericht of await bron.lijst(inwoner)) berichten.push({ ...bericht, domein: bron.domein });
    }
    return berichten.sort((a, b) => Date.parse(b.toegankelijkOp) - Date.parse(a.toegankelijkOp));
  }

  async inzien(inwoner: Inwoner, id: string): Promise<MetDomein<object>> {
    let bron: Berichtenbron = this.#bronnen[0];
    for (const kandidaat of this.#bronnen) {
      if (await kandidaat.kent(inwoner.gemeente, id)) {
        bron = kandidaat;
        break;
      }
    }
    return { ...(await bron.inzien(inwoner, id)), domein: bron.domein };
  }
}
