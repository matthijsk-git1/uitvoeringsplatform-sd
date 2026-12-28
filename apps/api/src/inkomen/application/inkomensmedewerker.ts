import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { AANVRAAG } from './aanvrager.js';

// Wie er bij Inkomen werkt (R-072 in docs/context/inkomen/regels.md). Een weigering op een aanvraag is altijd `InkomensaanvraagNietGevonden`: bestaat
// niet, is niet aan jou toegewezen, of je hebt de rol niet.

/** Wie de API aanroept: het interne ID uit het token, de gemeente uit de issuer en de rollen (ADR-0014). */
export interface Inkomensmedewerker {
  readonly id: string;
  readonly gemeente: GemeenteId;
  readonly rollen: readonly string[];
}

/** Een lijst zonder de rol die erbij hoort; de route weigert dan al met 403, zonder auditregel. */
export class GeenInkomensrol extends Error {
  constructor() {
    super('Geen rol van Inkomen');
    this.name = 'GeenInkomensrol';
  }
}

export function heeftDoel(medewerker: Inkomensmedewerker, rol: string, doel: Doel): boolean {
  return medewerker.rollen.includes(rol) && toetsDoel(medewerker.rollen, doel).toegestaan;
}

/** De auditregel van een medewerker van Inkomen: alleen interne ID's. Het objecttype begint altijd met `inkomen` (ADR-0050, optie 2A). */
export function auditregelVanMedewerker(
  medewerker: Inkomensmedewerker,
  handeling: string,
  objectId: string,
  doel: Doel,
  objecttype: `inkomen${string}` = AANVRAAG,
): AuditRegel {
  return { actor: medewerker.id, actortype: 'medewerker', handeling, objecttype, objectId, doel };
}
