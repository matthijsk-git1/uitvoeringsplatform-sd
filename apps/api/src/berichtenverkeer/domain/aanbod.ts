import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// Tot wanneer de gemeente een product nog toekent, voor de Wmo (R-028 in docs/context/wmo-aanvraag/regels.md) en voor Jeugd (R-043 in
// docs/context/jeugd/regels.md); de laatste dag hoort bij de inrichting (R-050 van wmo-melding; ADR-0051, aanvulling 2026-12-25; AUD-071).
// Eigen productregel [P]. Hulp die al loopt, loopt door: de laatste dag gaat alleen over nieuwe besluiten.

/** De vroegste laatste dag van het product en de aanbieder; null als geen van beide stopt. */
export function vroegsteLaatsteDag(
  product: Kalenderdatum | null,
  aanbieder: Kalenderdatum | null,
): Kalenderdatum | null {
  if (product === null || aanbieder === null) return product ?? aanbieder;
  return product < aanbieder ? product : aanbieder;
}

/** Gaat de hulp pas in als het product al is gestopt? Op de laatste dag zelf kan het nog; zonder ingangsdatum is het niet te zeggen. */
export const isGestopt = (laatsteDag: Kalenderdatum | null, ingangsdatum: Kalenderdatum | null): boolean =>
  laatsteDag !== null && ingangsdatum !== null && ingangsdatum > laatsteDag;

/** Kan een medewerker het product vandaag nog kiezen? */
export const isTeKiezen = (laatsteDag: Kalenderdatum | null, vandaag: Kalenderdatum): boolean =>
  laatsteDag === null || vandaag <= laatsteDag;
