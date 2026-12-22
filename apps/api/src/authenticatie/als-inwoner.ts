import { ForbiddenException } from '@nestjs/common';
import type { Inwoner } from '../personen/application/inwoner.js';
import type { Gebruiker } from './token-controle.js';

/** De inwoner uit het token. De tokencontrole geeft alleen een inwoner een BSN (ADR-0025). */
export function alsInwoner(gebruiker: Gebruiker): Inwoner {
  if (gebruiker.bsn === undefined) throw new ForbiddenException();
  return { id: gebruiker.id, gemeente: gebruiker.gemeente, rollen: gebruiker.rollen, bsn: gebruiker.bsn };
}
