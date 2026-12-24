import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// De bewaring bij de zaak, de documenten en "mijn zaak" (R-034 in docs/context/archief/regels.md; ADR-0040, optie
// 4A). De regel en de afleiding staan in de module archief; wmo-melding kent die module niet en vraagt de bewaring
// via deze poort. De controller voegt haar bij het antwoord, nadat de use case de toegang toetste en de auditregel
// van het inzien schreef: de bewaring is geen nieuwe raadpleging (R-034). Hier alleen de vaste velden per antwoord
// (ADR-0024 P6): veld voor veld gekozen, niets met `...`.

/** De bewaring van een zaak met een categorie, zoals de module archief haar afleidt. */
export interface BewaringVanDeZaak {
  readonly categorie: { readonly nummer: string; readonly omschrijving: string };
  readonly grondslag: string;
  readonly bewaartermijnJaren: number;
  readonly laatsteWijziging: Kalenderdatum;
  readonly vroegsteDagVanVernietigen: Kalenderdatum;
}

export const GEEN_CATEGORIE = 'geen categorie';

/**
 * De poort naar de module archief. Zonder peildatum geldt vandaag in Nederlandse tijd. `undefined` als de gemeente
 * de melding niet kent; dat komt hier niet voor, want de use case vond de melding al.
 */
export abstract class Bewaringlezer {
  abstract vanMelding(
    gemeente: GemeenteId,
    melding: string,
    peildatum?: Kalenderdatum,
  ): Promise<BewaringVanDeZaak | typeof GEEN_CATEGORIE | undefined>;
}

/** Bij de zaak in de werkplek: de vier gegevens van R-034, of null bij "geen categorie". */
export interface BewaringBijDeZaak {
  readonly categorie: { readonly nummer: string; readonly omschrijving: string };
  readonly grondslag: string;
  readonly laatsteWijziging: Kalenderdatum;
  readonly vroegsteDagVanVernietigen: Kalenderdatum;
}

/** Bij een document: de categorie, de grondslag en de vroegste dag van de zaak (B-052 par. 1.5), of null. */
export interface BewaringBijEenDocument {
  readonly categorie: { readonly nummer: string; readonly omschrijving: string };
  readonly grondslag: string;
  readonly vroegsteDagVanVernietigen: Kalenderdatum;
}

/** Voor de inwoner: het criterium, zonder datum (ST8; B-020 art. 15 lid 1 onder d), of null. */
export interface BewaartermijnVoorDeInwoner {
  readonly jaren: number;
  readonly grondslag: string;
}

export const BEWARING_VELDEN = {
  zaak: ['categorie', 'grondslag', 'laatsteWijziging', 'vroegsteDagVanVernietigen'],
  document: ['categorie', 'grondslag', 'vroegsteDagVanVernietigen'],
  inwoner: ['jaren', 'grondslag'],
  categorie: ['nummer', 'omschrijving'],
} as const satisfies {
  readonly zaak: readonly (keyof BewaringBijDeZaak)[];
  readonly document: readonly (keyof BewaringBijEenDocument)[];
  readonly inwoner: readonly (keyof BewaartermijnVoorDeInwoner)[];
  readonly categorie: readonly (keyof BewaringVanDeZaak['categorie'])[];
};

type Afgeleid = BewaringVanDeZaak | typeof GEEN_CATEGORIE | undefined;

const heeftCategorie = (bewaring: Afgeleid): bewaring is BewaringVanDeZaak =>
  bewaring !== undefined && bewaring !== GEEN_CATEGORIE;

export function bewaringBijDeZaak(bewaring: Afgeleid): BewaringBijDeZaak | null {
  if (!heeftCategorie(bewaring)) return null;
  return {
    categorie: { nummer: bewaring.categorie.nummer, omschrijving: bewaring.categorie.omschrijving },
    grondslag: bewaring.grondslag,
    laatsteWijziging: bewaring.laatsteWijziging,
    vroegsteDagVanVernietigen: bewaring.vroegsteDagVanVernietigen,
  };
}

export function bewaringBijEenDocument(bewaring: Afgeleid): BewaringBijEenDocument | null {
  if (!heeftCategorie(bewaring)) return null;
  return {
    categorie: { nummer: bewaring.categorie.nummer, omschrijving: bewaring.categorie.omschrijving },
    grondslag: bewaring.grondslag,
    vroegsteDagVanVernietigen: bewaring.vroegsteDagVanVernietigen,
  };
}

/** Geen datum en geen nummer van de categorie: alleen hoe lang en op grond waarvan (GC-179). */
export function bewaartermijnVoorDeInwoner(bewaring: Afgeleid): BewaartermijnVoorDeInwoner | null {
  if (!heeftCategorie(bewaring)) return null;
  return { jaren: bewaring.bewaartermijnJaren, grondslag: bewaring.grondslag };
}
