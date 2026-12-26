import { type Herverdeelreden, type Redenfout, toetsReden } from '../../herverdeling/domain/reden.js';

// R-041 Behandelen: wie de zaak heeft (docs/context/jeugd/regels.md). Eigen productregel [P], geen wettelijke eis. Zonder
// framework, klok of opslag.
// - Een aanvraag heeft een rij toewijzingen; de laatste geldt. De stand volgt daaruit en staat nergens (ADR-0029).
// - Oppakken hoort bij één toewijzing: na het herverdelen moet de nieuwe consulent zelf oppakken (V-J11).
// - [P] De eerste toewijzing heeft geen reden, want er is niemand van wie de zaak weggaat. Herverdelen heeft er een, uit
//   dezelfde lijst als bij de Wmo (R-010): te tellen, en de inhoud over het gezin blijft uit een veld dat daar niet voor is.

export { HERVERDEELREDENEN } from '../../herverdeling/domain/reden.js';
export type { Herverdeelreden };

/** De toewijzing die nu geldt. */
export interface HuidigeToewijzing {
  readonly nummer: number;
  readonly consulent: string;
  readonly opgepakt: boolean;
}

export const JEUGDSTANDEN = ['nog niet toegewezen', 'toegewezen', 'in behandeling', 'gesloten'] as const;

export type Jeugdstand = (typeof JEUGDSTANDEN)[number];

export function standVan(
  toewijzing: HuidigeToewijzing | null,
  /** Wanneer het dossier is gesloten (R-046), of null. */
  geslotenOp: string | null,
): Jeugdstand {
  if (geslotenOp !== null) return 'gesloten';
  if (toewijzing === null) return 'nog niet toegewezen';
  return toewijzing.opgepakt ? 'in behandeling' : 'toegewezen';
}

/** De invoerfouten bij toewijzen, als vaste waarden (422 met `reden`). */
export type Toewijsfout =
  | 'consulent ontbreekt'
  | Redenfout
  | 'reden hoort niet bij een eerste toewijzing'
  | 'nieuwe consulent is dezelfde als de huidige';

/** De invoerfouten bij werk overdragen in één keer; dezelfde woorden als bij de Wmo (R-010). */
export type Overdraagfout =
  Redenfout | 'vorige consulent ontbreekt' | 'consulent ontbreekt' | 'nieuwe consulent is dezelfde als de vorige';

export type Overdraagtoets =
  | {
      readonly geldig: true;
      readonly van: string;
      readonly naar: string;
      readonly reden: Herverdeelreden;
      readonly toelichting: string | null;
    }
  | { readonly geldig: false; readonly fout: Overdraagfout };

/** Klopt de invoer bij werk overdragen? Eén fout per keer: eerst de reden, dan van wie, dan naar wie. */
export function toetsOverdracht(invoer: {
  readonly van?: string | undefined;
  readonly naar?: string | undefined;
  readonly reden?: string | undefined;
  readonly toelichting?: string | undefined;
}): Overdraagtoets {
  const reden = toetsReden(invoer.reden, invoer.toelichting);
  if (!reden.geldig) return reden;
  const van = invoer.van?.trim() ?? '';
  const naar = invoer.naar?.trim() ?? '';
  if (van === '') return { geldig: false, fout: 'vorige consulent ontbreekt' };
  if (naar === '') return { geldig: false, fout: 'consulent ontbreekt' };
  if (van === naar) return { geldig: false, fout: 'nieuwe consulent is dezelfde als de vorige' };
  return { ...reden, van, naar };
}

export interface Toewijsinvoer {
  /** Leeg als er niemand is gekozen. */
  readonly naar: string;
  readonly reden?: string | undefined;
  readonly toelichting?: string | undefined;
}

export type Toewijstoets =
  | { readonly geldig: true; readonly reden: Herverdeelreden | null; readonly toelichting: string | null }
  | { readonly geldig: false; readonly fout: Toewijsfout };

/** Klopt de invoer bij wie de zaak nu heeft (null als niemand)? */
export function toetsToewijzing(huidig: string | null, invoer: Toewijsinvoer): Toewijstoets {
  const reden = invoer.reden?.trim() ?? '';
  const toelichting = invoer.toelichting?.trim() ?? '';
  if (invoer.naar === '') return { geldig: false, fout: 'consulent ontbreekt' };
  if (huidig === null) {
    if (reden !== '' || toelichting !== '') {
      return { geldig: false, fout: 'reden hoort niet bij een eerste toewijzing' };
    }
    return { geldig: true, reden: null, toelichting: null };
  }
  if (invoer.naar === huidig) return { geldig: false, fout: 'nieuwe consulent is dezelfde als de huidige' };
  return toetsReden(reden, toelichting);
}

/** De volgorde van een werkvoorraad van Jeugd: wat het eerst besloten moet zijn bovenaan; zonder einddatum onderaan. */
export function opBeslisdatum(
  a: { readonly id: string; readonly beslissing: { readonly einddatum: string | null } },
  b: { readonly id: string; readonly beslissing: { readonly einddatum: string | null } },
): number {
  const [x, y] = [a.beslissing.einddatum, b.beslissing.einddatum];
  if (x !== y) {
    if (x === null) return 1;
    if (y === null) return -1;
    return x < y ? -1 : 1;
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
