import type { AanleidingRetourtaak } from '../../wmo-melding/domain/taak.js';

/** Een taak `retourbericht` bij een bericht, zoals de verzender haar ziet. */
export interface RetourtaakBijBericht {
  readonly aanleiding: AanleidingRetourtaak;
  readonly afgehandeld: boolean;
}

/**
 * R-032 Vraagt deze aanleiding om een nieuwe taak bij hetzelfde bericht (docs/context/wmo-aanvraag/regels.md; ADR-0038, aanvulling
 * 2026-12-24)? Nooit naast een open taak: daar ziet de consulent al wat er met het bericht is. En per aanleiding hoogstens één, dus een
 * ronde die zich herhaalt, maakt geen tweede. Handelde de consulent de vorige taak af en gebeurt er daarna iets anders, dan is dat
 * nieuw werk. Zelf opvolgen als het retourbericht ontbreekt: B-002 OP090. De taak en hoeveel er zijn: eigen productregel [P].
 */
export const vraagtNieuweTaak = (taken: readonly RetourtaakBijBericht[], aanleiding: AanleidingRetourtaak): boolean =>
  taken.every((taak) => taak.afgehandeld && taak.aanleiding !== aanleiding);
