import type { GemeenteId } from '../../gemeente/gemeente.js';
import { type Gezagsbron, GezagsbronNietBereikbaar, type GezagOverKind } from '../application/gezagsbron.js';
import type { Gezagsantwoord } from '../domain/gezag.js';
import { type Bsn, parseBsn } from '../domain/koppelen.js';
import { type Testinwoner, TESTINWONERS, TESTKINDEREN } from './testinwoners.js';

// De nagebootste gezagsbron (ADR-0043, optie 1A; R-039 in docs/context/jeugd/regels.md). Geen netwerk en geen echte gegevens:
// het gezag over de testkinderen staat hieronder. Met een rij in `nagebootste_gezagsbron_aanwijzing` zegt ze over één kind
// iets anders, zodat een demo of een test elk antwoord kan oproepen zonder testroute, zoals bij de nagebootste keten
// (migratie 0033). Ze bewijst onze verwerking van de antwoorden, niet dat een echte bron juist of op tijd is.

/** Wat de bron over een testkind zegt; personen met het nummer van hun persoonslijst, zonder BSN. */
export interface Gezagsaanwijzing {
  readonly kind: string;
  readonly antwoord: Gezagsantwoord | 'niet bereikbaar';
  readonly gezagsdragers: readonly string[];
  /** Zegt de bron erbij dat dit gezag in onderzoek is? */
  readonly inOnderzoek: boolean;
}

/** De aanwijzingen van één gemeente; alleen de beheerrol schrijft ze. */
export type Gezagsaanwijzingen = (gemeente: GemeenteId) => Promise<readonly Gezagsaanwijzing[]>;

/** Het gezag zonder aanwijzing. [F] B-030: bij Lg01_064 heeft de moeder het gezag, bij Lg01_129 hebben beide ouders het. */
export const GEZAG_IN_DE_TESTSET: readonly Gezagsaanwijzing[] = [
  {
    kind: TESTKINDEREN.kyona.persoonslijst,
    antwoord: 'eenhoofdig ouderlijk gezag',
    gezagsdragers: [TESTINWONERS.karolien.persoonslijst],
    inOnderzoek: false,
  },
  {
    kind: TESTKINDEREN.esmee.persoonslijst,
    antwoord: 'gezamenlijk ouderlijk gezag',
    gezagsdragers: [TESTINWONERS.edwina.persoonslijst, TESTINWONERS.ewald.persoonslijst],
    inOnderzoek: false,
  },
];

const PERSONEN: ReadonlyMap<string, Testinwoner> = new Map(
  [TESTINWONERS, TESTKINDEREN]
    .flatMap((groep) => Object.values<Testinwoner>(groep))
    .map((persoon) => [persoon.persoonslijst, persoon]),
);

function bsnVan(persoonslijst: string): Bsn {
  const persoon = PERSONEN.get(persoonslijst);
  // Een aanwijzing over iemand die we niet kennen: liever stil dan een half antwoord.
  if (persoon === undefined) throw new GezagsbronNietBereikbaar();
  return parseBsn(persoon.bsn);
}

export class NagebootsteGezagsbron implements Gezagsbron {
  readonly naam = 'nagebootste gezagsbron';

  constructor(private readonly aanwijzingen: Gezagsaanwijzingen = async () => []) {}

  async gezagOver(gemeente: GemeenteId, kind: Bsn): Promise<GezagOverKind | undefined> {
    const over = (await this.#standen(gemeente)).find((stand) => bsnVan(stand.kind) === kind);
    return over === undefined ? undefined : this.#alsAntwoord(over);
  }

  async kinderenVan(gemeente: GemeenteId, ouder: Bsn): Promise<readonly GezagOverKind[]> {
    return (await this.#standen(gemeente))
      .filter((stand) => stand.gezagsdragers.some((drager) => bsnVan(drager) === ouder))
      .map((stand) => this.#alsAntwoord(stand));
  }

  /** Per kind van deze gemeente de aanwijzing, of anders het gezag uit de testset. */
  async #standen(gemeente: GemeenteId): Promise<readonly Gezagsaanwijzing[]> {
    const anders = new Map((await this.aanwijzingen(gemeente)).map((a) => [a.kind, a]));
    const inTestset = new Set(GEZAG_IN_DE_TESTSET.map((stand) => stand.kind));
    return [
      ...GEZAG_IN_DE_TESTSET.filter((stand) => PERSONEN.get(stand.kind)?.gemeente === gemeente).map(
        (stand) => anders.get(stand.kind) ?? stand,
      ),
      ...[...anders.values()].filter((stand) => !inTestset.has(stand.kind)),
    ];
  }

  #alsAntwoord({ kind, antwoord, gezagsdragers, inOnderzoek }: Gezagsaanwijzing): GezagOverKind {
    if (antwoord === 'niet bereikbaar') throw new GezagsbronNietBereikbaar();
    return { kind: bsnVan(kind), antwoord, gezagsdragers: gezagsdragers.map(bsnVan), inOnderzoek };
  }
}
