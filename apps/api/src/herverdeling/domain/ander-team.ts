import { type Redenfout, TEAMOVERDRACHTREDENEN, type Teamoverdrachtreden, toetsRedenUit } from './reden.js';

// Een zaak naar een ander team van hetzelfde domein (R-010 in docs/context/wmo-melding/regels.md; R-041 in
// docs/context/jeugd/regels.md; AUD-017, akkoord Matthijs 2026-12-24). Eigen productregel [P], geen wettelijke eis.
// - [P] Alleen naar een team met een teamleider. Na het overdragen heeft de zaak geen consulent; zonder teamleider ziet niemand haar.
//   De laatste teamleider van een team gaat niet weg (R-023), dus daarna blijft het kloppen.

/** De invoerfouten, als vaste waarden (422 met `reden`; ADR-0028, aanvulling 2026-12-04). */
export type Teamoverdrachtfout = 'team ontbreekt' | 'zaak ligt al bij dit team' | 'team zonder teamleider' | Redenfout;

export type Teamoverdrachttoets =
  | { readonly geldig: true; readonly reden: Teamoverdrachtreden; readonly toelichting: string | null }
  | { readonly geldig: false; readonly fout: Exclude<Teamoverdrachtfout, 'team ontbreekt'> };

export function toetsTeamoverdracht(
  huidigTeam: string,
  naar: { readonly id: string; readonly heeftTeamleider: boolean },
  invoer: { readonly reden?: string | undefined; readonly toelichting?: string | undefined },
): Teamoverdrachttoets {
  if (naar.id === huidigTeam) return { geldig: false, fout: 'zaak ligt al bij dit team' };
  if (!naar.heeftTeamleider) return { geldig: false, fout: 'team zonder teamleider' };
  return toetsRedenUit(TEAMOVERDRACHTREDENEN, invoer.reden, invoer.toelichting);
}
