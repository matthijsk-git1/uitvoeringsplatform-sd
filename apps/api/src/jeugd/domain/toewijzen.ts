// R-041 Behandelen: wie de zaak heeft (docs/context/jeugd/regels.md). Eigen productregel [P], geen wettelijke eis. Zonder
// framework, klok of opslag.
// - Een aanvraag heeft een rij toewijzingen; de laatste geldt. De stand volgt daaruit en staat nergens (ADR-0029).
// - Oppakken hoort bij één toewijzing: na het herverdelen moet de nieuwe consulent zelf oppakken (V-J11).
// - [P] De eerste toewijzing heeft geen reden, want er is niemand van wie de zaak weggaat. Herverdelen heeft er een, uit
//   dezelfde lijst als bij de Wmo (R-010): te tellen, en de inhoud over het gezin blijft uit een veld dat daar niet voor is.

export const HERVERDEELREDENEN = ['afwezig', 'uit dienst', 'te hoge belasting', 'anders'] as const;

export type Herverdeelreden = (typeof HERVERDEELREDENEN)[number];

const MAX_TOELICHTING = 500;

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
  | 'reden ontbreekt'
  | 'onbekende reden'
  | 'toelichting ontbreekt'
  | 'toelichting te lang'
  | 'reden hoort niet bij een eerste toewijzing'
  | 'nieuwe consulent is dezelfde als de huidige';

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
  if (reden === '') return { geldig: false, fout: 'reden ontbreekt' };
  const bekend = HERVERDEELREDENEN.find((r) => r === reden);
  if (bekend === undefined) return { geldig: false, fout: 'onbekende reden' };
  if (toelichting.length > MAX_TOELICHTING) return { geldig: false, fout: 'toelichting te lang' };
  if (bekend === 'anders' && toelichting === '') return { geldig: false, fout: 'toelichting ontbreekt' };
  return { geldig: true, reden: bekend, toelichting: toelichting === '' ? null : toelichting };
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
