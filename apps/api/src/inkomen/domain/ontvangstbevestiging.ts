import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bepaalBeslistermijn } from './beslistermijn.js';

// R-060 De ontvangstbevestiging van een aanvraag bijzondere bijstand (docs/context/inkomen/regels.md).
// - De datum van ontvangst en de uiterste beslisdatum (R-061; B-007 art. 4:13).
// - Past iemand niet in de route (R-062), dan staat er dat een medewerker de aanvraag behandelt (V-I16). De reden staat er niet bij: die is een
//   eigen indeling van het systeem en zegt niets over het recht op bijstand [P].

export const MEDEWERKER_BEHANDELT =
  'Een medewerker van de gemeente behandelt uw aanvraag. Heeft die nog iets nodig, dan hoort u dat.';

export interface Ontvangstbevestiging {
  readonly regel: 'R-060';
  readonly datumVanOntvangst: Kalenderdatum;
  readonly beslissing: { readonly einddatum: Kalenderdatum; readonly uitleg: string };
  /** Alleen als de aanvraag buiten de route valt. */
  readonly behandeling: { readonly uitleg: string } | null;
  readonly bronnen: readonly string[];
}

export function bevestigOntvangst(aanvraag: {
  readonly datumVanOntvangst: Kalenderdatum;
  readonly buitenDeRoute: readonly string[];
}): Ontvangstbevestiging {
  const termijn = bepaalBeslistermijn(aanvraag.datumVanOntvangst, null);
  return {
    regel: 'R-060',
    datumVanOntvangst: aanvraag.datumVanOntvangst,
    beslissing: { einddatum: termijn.einddatum, uitleg: termijn.uitleg },
    behandeling: aanvraag.buitenDeRoute.length === 0 ? null : { uitleg: MEDEWERKER_BEHANDELT },
    bronnen: termijn.bronnen,
  };
}
