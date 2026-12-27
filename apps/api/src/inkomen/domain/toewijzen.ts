import {
  type Herverdeelreden,
  toetsRedenBijToewijzing,
  type Toewijsredenfout,
} from '../../herverdeling/domain/reden.js';

// R-072 Behandelen: wie de aanvraag heeft (docs/context/inkomen/regels.md). Eigen productregel [P], geen wettelijke eis; dezelfde keuzes als bij Jeugd
// (R-041 van jeugd).
// - Een aanvraag heeft een rij toewijzingen; de laatste geldt. De stand volgt daaruit en staat nergens (ADR-0029).
// - Oppakken hoort bij één toewijzing: na het herverdelen moet de nieuwe consulent zelf oppakken.
// - De eerste toewijzing heeft geen reden, want er is niemand van wie de zaak weggaat. Herverdelen heeft er een, uit dezelfde lijst als bij de andere
//   domeinen (R-010 van wmo-melding).

/** De toewijzing die nu geldt. */
export interface HuidigeToewijzing {
  readonly nummer: number;
  readonly consulent: string;
  readonly opgepakt: boolean;
}

export type Inkomensstand = 'nog niet toegewezen' | 'toegewezen' | 'in behandeling';

export function standVan(toewijzing: HuidigeToewijzing | null): Inkomensstand {
  if (toewijzing === null) return 'nog niet toegewezen';
  return toewijzing.opgepakt ? 'in behandeling' : 'toegewezen';
}

/** De invoerfouten bij toewijzen, als vaste waarden (422 met `reden`). */
export type Toewijsfout = 'consulent ontbreekt' | Toewijsredenfout | 'nieuwe consulent is dezelfde als de huidige';

export interface Toewijsinvoer {
  /** Leeg als er niemand is gekozen. */
  readonly naar: string;
  readonly reden?: string | undefined;
  readonly toelichting?: string | undefined;
}

export type Toewijstoets =
  | { readonly geldig: true; readonly reden: Herverdeelreden | null; readonly toelichting: string | null }
  | { readonly geldig: false; readonly fout: Toewijsfout };

/** Klopt de invoer bij wie de aanvraag nu heeft (null als niemand)? */
export function toetsToewijzing(huidig: string | null, invoer: Toewijsinvoer): Toewijstoets {
  if (invoer.naar === '') return { geldig: false, fout: 'consulent ontbreekt' };
  if (invoer.naar === huidig) return { geldig: false, fout: 'nieuwe consulent is dezelfde als de huidige' };
  return toetsRedenBijToewijzing(huidig, invoer.reden, invoer.toelichting);
}

interface MetBeslisdatum {
  readonly id: string;
  readonly beslissing: { readonly einddatum: string };
  /** Bij niet behandelen: de laatste dag om het besluit bekend te maken (R-063). */
  readonly bekendTotEnMet?: string | null | undefined;
}

const uiterlijkBesloten = ({ beslissing: { einddatum }, bekendTotEnMet }: MetBeslisdatum): string =>
  bekendTotEnMet != null && bekendTotEnMet < einddatum ? bekendTotEnMet : einddatum;

/** De volgorde van een werkvoorraad: wat het eerst besloten moet zijn bovenaan. */
export function opBeslisdatum(a: MetBeslisdatum, b: MetBeslisdatum): number {
  const [x, y] = [uiterlijkBesloten(a), uiterlijkBesloten(b)];
  if (x !== y) return x < y ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
