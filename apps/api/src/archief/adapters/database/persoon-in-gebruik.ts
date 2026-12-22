import type { Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import {
  JEUGD_VERWIJZINGEN_NAAR_PERSOON,
  jeugdKentPersoon,
} from '../../../jeugd/adapters/database/persoon-in-gebruik.js';
import {
  WMO_VERWIJZINGEN_NAAR_PERSOON,
  wmoKentPersoon,
} from '../../../wmo-melding/adapters/database/persoon-in-gebruik.js';

// Een persoon hoort bij de gemeente, niet bij één domein (ADR-0025). Hij gaat dus pas weg als geen enkel domein hem nog kent
// (R-036; R-046 in docs/context/jeugd/regels.md; ADR-0042, optie 4A). Het vernietigen vraagt dat hier, binnen de eigen
// transactie, en krijgt alleen ja of nee: niet welk domein, zodat de uitvoer dat ook niet kan verraden (dreigingsmodel
// `jeugd.md` JG-I7). Ook het herstel gebruikt dit.

/** Kent een domein deze persoon nog? Elk domein levert er één, over de eigen tabellen. */
export type PersoonInGebruik = (trx: Transaction<Schema>, persoon: string) => Promise<boolean>;

/** De domeinen, elk met de kolommen die ze nakijken. Een nieuw domein met een tabel over personen voegt zich hier toe. */
export const DOMEINEN_MET_PERSONEN: readonly {
  readonly kentPersoon: PersoonInGebruik;
  readonly verwijzingen: readonly string[];
}[] = [
  { kentPersoon: wmoKentPersoon, verwijzingen: WMO_VERWIJZINGEN_NAAR_PERSOON },
  { kentPersoon: jeugdKentPersoon, verwijzingen: JEUGD_VERWIJZINGEN_NAAR_PERSOON },
];

/**
 * Wat bij de persoon zelf hoort en met hem meegaat (`verwijderPersoonZonderZaak`): deze kolommen houden hem niet vast.
 */
export const GAAT_MEE_MET_PERSOON = [
  'instemming_portaal.persoon',
  'kennisgeving_opnieuw_instellen.persoon',
  'kennisgevingvoorkeur.persoon',
] as const;

export const persoonInGebruik: PersoonInGebruik = async (trx, persoon) => {
  for (const { kentPersoon } of DOMEINEN_MET_PERSONEN) {
    if (await kentPersoon(trx, persoon)) return true;
  }
  return false;
};
