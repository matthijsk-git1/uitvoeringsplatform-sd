import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  geldendOp,
  geplandNa,
  isZelfdeOndertekening,
  type Ondertekeningsrij,
} from '../../ondertekening/domain/ondertekening.js';
import type { Beheerfout } from './beheer.js';

// R-074 De beheerder wijzigt wie een besluit ondertekent (docs/context/wmo-melding/regels.md; ADR-0052; akkoord van Matthijs op 2026-12-28).
// Eigen productregel [P]. Vandaag komt binnen als parameter.

/** De lengte van de functie en van de verwijzing naar het mandaatbesluit, in tekens. */
export const ONDERTEKENING_MAX = 200;

/** Allebei ingevuld: zonder functie of mandaatbesluit stelt niemand een besluit vast. */
export interface IngevuldeOndertekening {
  readonly functie: string;
  readonly mandaatbesluit: string;
}

export type Ondertekeningtoets =
  | { readonly geldig: true; readonly ondertekening: IngevuldeOndertekening }
  | { readonly geldig: false; readonly fout: Beheerfout };

const past = (tekst: string) => tekst.length > 0 && tekst.length <= ONDERTEKENING_MAX;

export function toetsOndertekening(invoer: IngevuldeOndertekening): Ondertekeningtoets {
  const functie = invoer.functie.trim();
  const mandaatbesluit = invoer.mandaatbesluit.trim();
  if (!past(functie)) return { geldig: false, fout: 'functie ongeldig' };
  if (!past(mandaatbesluit)) return { geldig: false, fout: 'mandaatbesluit ongeldig' };
  return { geldig: true, ondertekening: { functie, mandaatbesluit } };
}

/** Een wijziging gaat vandaag of later in, en verandert iets aan wat er op die dag zou gelden. */
export function magIngaan(
  rijen: readonly Ondertekeningsrij[],
  nieuw: IngevuldeOndertekening,
  ingangsdag: Kalenderdatum,
  vandaag: Kalenderdatum,
): Beheerfout | null {
  if (ingangsdag < vandaag) return 'dag in het verleden';
  return isZelfdeOndertekening(geldendOp(rijen, ingangsdag), nieuw) ? 'niets veranderd' : null;
}

/** Alleen wat nog moet ingaan, is terug te nemen; daarna is een nieuwe wijziging nodig. */
export const magIntrekken = (
  rijen: readonly Ondertekeningsrij[],
  ingangsdag: Kalenderdatum,
  vandaag: Kalenderdatum,
): Beheerfout | null =>
  geplandNa(rijen, vandaag).some((r) => r.geldtVan === ingangsdag) ? null : 'geen geplande wijziging';
