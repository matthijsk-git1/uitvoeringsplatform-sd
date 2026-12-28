// R-044, R-045 en R-046 Hoe het met de toegekende hulp verder ging als de toewijzing niet als bericht slaagde (docs/context/jeugd/regels.md;
// AUD-028) [P]. Het systeem kan dat niet zien. Daarom kiest de consulent een uitkomst en licht hij die toe; zonder dat kon een dossier
// dicht terwijl nergens stond of het kind hulp kreeg.

export const AFRONDINGSUITKOMSTEN = ['hulp op een andere manier toegewezen', 'hulp gaat niet door', 'anders'] as const;
export type Afrondingsuitkomst = (typeof AFRONDINGSUITKOMSTEN)[number];

/** [P] Kort, zoals de reden bij R-032: het is een toelichting, geen verslag. */
export const TOELICHTING_MAX = 500;

export interface Afronding {
  readonly uitkomst: Afrondingsuitkomst;
  /** Vrije tekst van de consulent, dus misschien met persoonsgegevens: nooit in de audit of de log. */
  readonly toelichting: string;
}

/** Zoals de consulent het invulde. */
export interface Afrondingsinvoer {
  readonly uitkomst: string;
  readonly toelichting: string;
}
export const GEEN_AFRONDING: Afrondingsinvoer = { uitkomst: '', toelichting: '' };

export function toetsAfronding(
  invoer: Afrondingsinvoer,
): { readonly afronding: Afronding } | { readonly fout: string } {
  const gekozen = invoer.uitkomst.trim();
  if (gekozen === '') return { fout: 'uitkomst ontbreekt' };
  const uitkomst = AFRONDINGSUITKOMSTEN.find((u) => u === gekozen);
  if (uitkomst === undefined) return { fout: 'onbekende uitkomst' };
  const toelichting = invoer.toelichting.trim();
  if (toelichting === '') return { fout: 'toelichting ontbreekt' };
  if (toelichting.length > TOELICHTING_MAX) return { fout: 'toelichting te lang' };
  return { afronding: { uitkomst, toelichting } };
}
