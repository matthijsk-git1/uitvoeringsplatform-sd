import { achtWekenNaDeAanvraag, type TermijnVanAchtWeken } from '../../kalender/domain/acht-weken.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// R-038 De beslistermijn voor een aanvraag jeugdhulp (docs/context/jeugd/regels.md): acht weken, want de Jeugdwet noemt geen termijn (B-024).
// Wachten op de andere ouder of op een document schort niet op.

export interface Beslistermijn extends TermijnVanAchtWeken {
  readonly regel: 'R-038';
}

export function bepaalBeslistermijn(datumVanOntvangst: Kalenderdatum): Beslistermijn {
  return { regel: 'R-038', ...achtWekenNaDeAanvraag(datumVanOntvangst) };
}
