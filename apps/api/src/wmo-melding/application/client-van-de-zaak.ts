import type { PersoonInHetKort } from '../../personen/application/personenopslag.js';
import { naamVan } from '../../personen/domain/naam.js';

// R-052 Van wie de zaak is (docs/context/wmo-melding/regels.md; ADR-0024, aanvulling 2026-12-25). Alleen de consulent aan wie de
// melding is toegewezen, ziet dit: de use case toetst eerst de toegang (`magBehandelen`) en leest dan pas de persoon. Een teamleider,
// toetser of besluitvormer krijgt het niet, en het staat niet in een lijst. Geen BSN en geen adres.

export interface CliëntVanDeZaak {
  /** Voornamen en achternaam, of null als de gemeente ze niet kent. Nooit loggen. */
  readonly naam: string | null;
  /** JJJJ-MM-DD, of null. */
  readonly geboortedatum: string | null;
}

/** Vaste velden (ADR-0024 P6); een test bewaakt dat er niets bij komt. */
export const CLIËNT_VELDEN = ['naam', 'geboortedatum'] as const satisfies readonly (keyof CliëntVanDeZaak)[];

export const cliëntOmTeTonen = (persoon: PersoonInHetKort | null): CliëntVanDeZaak => ({
  naam: naamVan(persoon) || null,
  geboortedatum: persoon?.geboortedatum ?? null,
});
