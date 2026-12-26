import type { Vergelijking } from '../../personen/domain/vergelijken.js';

// R-006 De taak `mogelijke dubbele persoon` (docs/context/wmo-melding/regels.md; AUD-076; ADR-0029, aanvulling 2026-12-25). Eigen productregel
// [P]: de consulent van de zaak kan zeggen dat het geen dubbele is, met een reden uit een vaste lijst. Geen vrije tekst: die zou over de andere
// persoon gaan. Is het wel een dubbele, dan blijft de taak open; samenvoegen is niet besloten (ADR-0024 P4).

export const REDENEN_GEEN_DUBBELE = ['identiteit vastgesteld', 'gegevens verschillen'] as const;

export type RedenGeenDubbele = (typeof REDENEN_GEEN_DUBBELE)[number];

export type FoutGeenDubbele = 'reden ontbreekt' | 'onbekende reden' | 'gegevens verschillen niet';

export type ToetsGeenDubbele =
  | { readonly geldig: true; readonly reden: RedenGeenDubbele }
  | { readonly geldig: false; readonly fout: FoutGeenDubbele };

/** Alleen bij deze reden hangt de uitkomst af van de gegevens van de andere persoon. */
export const toetstDeGegevens = (reden: string | undefined): boolean =>
  reden === ('gegevens verschillen' satisfies RedenGeenDubbele);

/** De reden "de gegevens verschillen" kan alleen als er echt iets verschilt: ze staat straks bij de afhandeling. */
export function toetsGeenDubbele(reden: string | undefined, vergelijking: Vergelijking): ToetsGeenDubbele {
  if (reden === undefined || reden.trim() === '') return { geldig: false, fout: 'reden ontbreekt' };
  const bekend = REDENEN_GEEN_DUBBELE.find((r) => r === reden);
  if (bekend === undefined) return { geldig: false, fout: 'onbekende reden' };
  if (toetstDeGegevens(bekend) && !Object.values(vergelijking).includes('verschilt')) {
    return { geldig: false, fout: 'gegevens verschillen niet' };
  }
  return { geldig: true, reden: bekend };
}
