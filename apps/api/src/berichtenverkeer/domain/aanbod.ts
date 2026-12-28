import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// Tot wanneer de gemeente een product nog toekent, voor de Wmo (R-028 in docs/context/wmo-aanvraag/regels.md) en voor Jeugd (R-043 in
// docs/context/jeugd/regels.md); de laatste dag hoort bij de inrichting (R-050 van wmo-melding; ADR-0051, aanvulling 2026-12-25; AUD-071).
// Eigen productregel [P]. Hulp die al loopt, loopt door: de laatste dag gaat alleen over nieuwe besluiten.
// En wie de hulp levert, met welk product: dat ligt vast bij het aanbieden, zodat de toewijzing gaat naar wie de besluitvormer zag (dezelfde regels;
// ADR-0052, aanvulling 2026-12-28).

/** Wie de hulp levert en met welk product uit de lijst van de gemeente. */
export interface Aanbod {
  /** Het interne ID van de aanbieder. */
  readonly aanbieder: string;
  readonly categorie: string;
  readonly code: string;
}

/** Null is: de gemeente heeft er geen ingesteld. */
export const isZelfdeAanbod = (a: Aanbod | null, b: Aanbod | null): boolean =>
  a === null || b === null ? a === b : a.aanbieder === b.aanbieder && a.categorie === b.categorie && a.code === b.code;

/**
 * Een aanbieding geldt voor de aanbieder en het product van toen. Null is een aanbieding van vóór migratie 0118. Daarvan is niet bekend wat er gold,
 * en dan verandert er niets aan. Zonder aanbod van nu is er niets om naar toe te wijzen; dat weigert de toewijzing zelf (`gemeente niet ingesteld`).
 */
export const isOpHuidigAanbod = (aangebodenOp: Aanbod | null, nu: Aanbod | null): boolean =>
  aangebodenOp === null || nu === null || isZelfdeAanbod(aangebodenOp, nu);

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
