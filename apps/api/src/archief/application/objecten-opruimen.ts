import type { GemeenteId } from '../../gemeente/gemeente.js';

// De tweede helft van het vernietigen (R-036; ADR-0041, optie 4A): de database is al weg, nu de inhoud van de
// documenten in de objectopslag, met alle versies. Per verklaring zonder het tijdstip "objecten verwijderd" de
// objecten die nog wachten; is er geen meer over, dan krijgt de verklaring dat tijdstip en is ze compleet. Wat
// mislukt, blijft op de lijst staan: een volgende run maakt het af, ook voor een zaak van een eerdere run.
//
// Een object gaat alleen weg als geen document in de database er nog naar wijst. Dat hoort niet voor te komen (de
// sleutel is een willekeurig ID per document), maar de inhoud van een levend document is niet terug te halen.

export interface WachtendeZaak {
  readonly zaak: string;
  readonly objectsleutels: readonly string[];
}

export interface Objectwachtrij {
  /** Elke verklaring zonder het tijdstip "objecten verwijderd", met de objecten die nog wachten; op zaak. */
  wachtend(gemeente: GemeenteId): Promise<WachtendeZaak[]>;
  /** Wijst er nog een document in de database naar dit object? */
  nogInGebruik(gemeente: GemeenteId, objectsleutel: string): Promise<boolean>;
  /** Het object is weg: de rij van de lijst. */
  schrap(gemeente: GemeenteId, zaak: string, objectsleutel: string): Promise<void>;
  /**
   * Zet het tijdstip "objecten verwijderd" en schrijft de auditregel, in één transactie, en alleen als er voor de
   * zaak niets meer wacht. Geeft false als er intussen toch iets wacht.
   */
  rondAf(gemeente: GemeenteId, zaak: string, tijdstip: string): Promise<boolean>;
}

export interface Objectverwijderaar {
  /** Verwijdert elke versie en elke delete-marker van het object. Geeft het aantal; nul als het er al niet was. */
  verwijderAlleVersies(gemeente: GemeenteId, objectsleutel: string): Promise<number>;
}

/** Wat de ronde deed, of zou doen: alleen nummers van zaken en aantallen. */
export interface Objectenverslag {
  readonly uitgevoerd: boolean;
  /** Zaken waarvan nu alle objecten weg zijn; als proef: zaken die nog wachten. */
  readonly zaken: readonly string[];
  /** Objecten die weg zijn; als proef: objecten die nog wachten. */
  readonly objecten: number;
  readonly versies: number;
  /** Zaken waarvan een object bleef staan: de opslag weigerde, of een document wijst er nog naar. */
  readonly mislukt: readonly string[];
}

/** De verslagen van de domeinen als één verslag. */
export function voegObjectenSamen(verslagen: readonly Objectenverslag[]): Objectenverslag {
  return {
    uitgevoerd: verslagen.every((v) => v.uitgevoerd),
    zaken: verslagen.flatMap((v) => v.zaken),
    objecten: verslagen.reduce((som, v) => som + v.objecten, 0),
    versies: verslagen.reduce((som, v) => som + v.versies, 0),
    mislukt: verslagen.flatMap((v) => v.mislukt),
  };
}

export const HANDELING_OBJECTEN = 'objecten vernietigen';

export class ObjectenOpruimen {
  readonly #wachtrij: Objectwachtrij;
  readonly #nu: () => string;

  constructor(wachtrij: Objectwachtrij, nu: () => string) {
    this.#wachtrij = wachtrij;
    this.#nu = nu;
  }

  /**
   * Zonder verwijderaar een proef: alleen tellen wat wacht, niets naar de objectopslag. Met `zaken` alleen die
   * zaken; zonder: alles wat wacht, ook van een eerdere run.
   */
  async ronde(
    gemeente: GemeenteId,
    verwijderaar: Objectverwijderaar | undefined,
    opties: { readonly zaken?: readonly string[] | undefined } = {},
  ): Promise<Objectenverslag> {
    const alle = await this.#wachtrij.wachtend(gemeente);
    const { zaken: alleen } = opties;
    const wachtend = alleen === undefined ? alle : alle.filter((w) => alleen.includes(w.zaak));
    if (verwijderaar === undefined) {
      return {
        uitgevoerd: false,
        zaken: wachtend.map((w) => w.zaak),
        objecten: wachtend.reduce((som, w) => som + w.objectsleutels.length, 0),
        versies: 0,
        mislukt: [],
      };
    }
    const zaken: string[] = [];
    const mislukt: string[] = [];
    let objecten = 0;
    let versies = 0;
    for (const { zaak, objectsleutels } of wachtend) {
      let alles = true;
      for (const sleutel of objectsleutels) {
        try {
          if (await this.#wachtrij.nogInGebruik(gemeente, sleutel)) {
            alles = false;
            continue;
          }
          // Eerst de opslag, dan de rij: valt de run ertussen stil, dan vindt de volgende geen versie meer en
          // schrapt ze alleen de rij.
          versies += await verwijderaar.verwijderAlleVersies(gemeente, sleutel);
          await this.#wachtrij.schrap(gemeente, zaak, sleutel);
          objecten += 1;
        } catch {
          // Van de fout niets naar het verslag: de sleutel en de melding van de opslag horen niet in de uitvoer.
          alles = false;
        }
      }
      if (alles && (await this.#wachtrij.rondAf(gemeente, zaak, this.#nu()))) zaken.push(zaak);
      else mislukt.push(zaak);
    }
    return { uitgevoerd: true, zaken, objecten, versies, mislukt };
  }
}
