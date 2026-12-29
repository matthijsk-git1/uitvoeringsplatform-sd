import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { geplandeWijkteams, laatsteWijknummer, teamOp, type Wijkteamrij } from '../../wmo-melding/domain/wijkteam.js';
import type { Beheerfout } from './beheer.js';

// R-082 De beheerder koppelt een wijk aan een team (docs/context/wmo-melding/regels.md; ADR-0027, aanvulling 2026-12-29; akkoord van Matthijs op 2026-12-29).
// Eigen productregel [P]. Vandaag komt binnen als parameter. Of het team er is, toetst de use case.

export interface Wijkwens {
  /** Null: vanaf de ingangsdag hoort de wijk bij geen team. */
  readonly team: string | null;
  readonly ingangsdag: Kalenderdatum;
}

export interface Wijkstand {
  readonly wijkcode: string;
  /** Staat niet meer in de laatst ingelezen tabel van het CBS (R-081). */
  readonly vervallen: boolean;
  readonly rijen: readonly Wijkteamrij[];
}

/** Zag de beheerder een oudere stand dan er nu is, dan overschrijft hij niet wat een ander intussen deed. */
const magVerder = ({ rijen, wijkcode }: Wijkstand, gezien: number): Beheerfout | null =>
  gezien === laatsteWijknummer(rijen, wijkcode) ? null : 'intussen gewijzigd';

/** Een wijziging gaat vandaag of later in, en verandert iets. Een team zonder teamleider krijgt geen wijk: dan ziet niemand de meldingen (R-022). */
export function magWijkKoppelen(
  stand: Wijkstand,
  gezien: number,
  { team, ingangsdag }: Wijkwens,
  vandaag: Kalenderdatum,
  heeftTeamleider: boolean,
): Beheerfout | null {
  const fout = magVerder(stand, gezien);
  if (fout !== null) return fout;
  if (ingangsdag < vandaag) return 'dag in het verleden';
  if (teamOp(stand.rijen, stand.wijkcode, ingangsdag) === team) return 'niets veranderd';
  if (team === null) return null;
  if (stand.vervallen) return 'wijk vervallen';
  return heeftTeamleider ? null : 'team zonder teamleider';
}

/** Alleen wat nog moet ingaan, is terug te nemen; daarna is een nieuwe wijziging nodig. */
export function magWijkIntrekken(
  stand: Wijkstand,
  gezien: number,
  ingangsdag: Kalenderdatum,
  vandaag: Kalenderdatum,
): Beheerfout | null {
  const fout = magVerder(stand, gezien);
  if (fout !== null) return fout;
  const gepland = geplandeWijkteams(stand.rijen, stand.wijkcode, vandaag).some((r) => r.geldtVan === ingangsdag);
  return gepland ? null : 'geen geplande wijziging';
}
