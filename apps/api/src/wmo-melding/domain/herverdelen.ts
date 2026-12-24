import type { Status } from './status.js';

// R-010 Herverdelen en overdragen (docs/context/wmo-melding/regels.md; besluiten-briefing-c.md punt 4
// en 5; ADR-0027). Eigen productregel [P].
// - C-R05: een vaste lijst redenen; bij `anders` is een toelichting verplicht (`herverdeling/domain/reden.ts`).
// - C-R06: bij overdragen gaat alles over wat niet `afgerond` is. [P] ADR-0038, optie 6A (besloten 2026-12-10): ook
//   een afgeronde melding met een open taak gaat mee, zodat de taak een eigenaar houdt.
// - [P] Herverdelen naar de consulent die de melding al heeft, en overdragen met `van` gelijk aan `naar`
//   (na het weghalen van spaties), verandert niets: een invoerfout. Besluit van de eigenaar (Matthijs,
//   2026-11-13); T4 en W5 in docs/dreigingsmodel/verdelen.md.

/**
 * R-010 [P]: de invoerfouten over de consulent bij herverdelen en overdragen, als vaste waarden. De use case noemt
 * ze; de API geeft ze bij een 422 als `reden` (ADR-0028, aanvulling 2026-12-04).
 */
export type Consulentfout =
  | 'consulent ontbreekt'
  | 'vorige consulent ontbreekt'
  | 'nieuwe consulent is dezelfde als de huidige'
  | 'nieuwe consulent is dezelfde als de vorige';

/** De reden zelf is voor elk domein dezelfde. */
export { HERVERDEELREDENEN, toetsReden } from '../../herverdeling/domain/reden.js';
export type { Herverdeelreden, Redenfout, Redentoets } from '../../herverdeling/domain/reden.js';

/**
 * De meldingen die bij overdragen meegaan: alles wat niet afgerond is (C-R06, 4b), en een afgeronde melding met een
 * open taak (ADR-0038, optie 6A).
 */
export function teOverdragen(
  meldingen: readonly { readonly id: string; readonly status: Status; readonly openTaak?: boolean }[],
): string[] {
  return meldingen.filter((m) => m.status !== 'afgerond' || m.openTaak === true).map((m) => m.id);
}

/**
 * R-010 [P]: herverdelen naar de consulent die de melding al heeft, is een invoerfout (besluit 2026-11-13). Een
 * melding zonder toewijzing (`huidig` is null) valt hier niet onder. Spaties tellen niet mee. De use case geeft dan
 * de `Consulentfout` `nieuwe consulent is dezelfde als de huidige`.
 */
export function naarHuidigeConsulent(huidig: string | null, naar: string): boolean {
  return huidig !== null && huidig.trim() === naar.trim();
}

/**
 * R-010 [P], besluit 11 (Matthijs, 2026-12-05): ligt de melding nog bij wie de teamleider zag (`gezien`, null als ze
 * aan niemand was toegewezen)? Spaties tellen niet mee. Zo niet, dan weigert de use case met 409 `toewijzing veranderd`
 * (ADR-0027, aanvulling 2026-12-06; dreigingsmodel verdelen T6).
 */
export function zelfdeToewijzing(gezien: string | null, huidig: string | null): boolean {
  return (gezien?.trim() ?? null) === (huidig?.trim() ?? null);
}

/**
 * R-010 [P]: overdragen met `van` gelijk aan `naar` is een invoerfout (besluit 2026-11-13). Spaties tellen niet mee.
 * De use case geeft dan de `Consulentfout` `nieuwe consulent is dezelfde als de vorige`.
 */
export function overdrachtAanZelfde(van: string, naar: string): boolean {
  return van.trim() === naar.trim();
}
