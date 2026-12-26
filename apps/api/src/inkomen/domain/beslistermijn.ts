import { achtWekenNaDeAanvraag, type TermijnVanAchtWeken } from '../../kalender/domain/acht-weken.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// R-061 De beslistermijn voor een aanvraag bijzondere bijstand (docs/context/inkomen/regels.md).
// - B-091 r.o. 4.3 en 4.4 [F]: de Participatiewet heeft geen eigen termijn, en haast van de inwoner maakt de acht weken niet korter.
// - De termijn begint bij de aanvraag, niet bij een eerdere melding (V-I24). Opschorten bij een aanvulling komt met stap I5.

export interface Beslistermijn extends TermijnVanAchtWeken {
  readonly regel: 'R-061';
}

export function bepaalBeslistermijn(aangevraagdOp: Kalenderdatum): Beslistermijn {
  const termijn = achtWekenNaDeAanvraag(aangevraagdOp);
  return { regel: 'R-061', ...termijn, bronnen: ['B-091', ...termijn.bronnen] };
}
