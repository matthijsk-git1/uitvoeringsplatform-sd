import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';

// Wie er bij Jeugd werkt, en hoe elke weigering eruitziet (R-041 in docs/context/jeugd/regels.md).

export const JEUGDAANVRAAG = 'jeugdaanvraag';

/** Wie de API aanroept: het interne ID uit het token, de gemeente uit de issuer en de rollen (ADR-0014). */
export interface Jeugdmedewerker {
  readonly id: string;
  readonly gemeente: GemeenteId;
  readonly rollen: readonly string[];
}

/** Bestaat niet, is niet aan jou toegewezen, of je hebt de rol niet: hetzelfde antwoord. */
export class JeugdaanvraagNietGevonden extends Error {
  constructor() {
    super('Aanvraag niet gevonden');
    this.name = 'JeugdaanvraagNietGevonden';
  }
}

/** Een lijst zonder de rol die erbij hoort; de route weigert dan al met 403, zonder auditregel. */
export class GeenJeugdrol extends Error {
  constructor() {
    super('Geen rol van Jeugd');
    this.name = 'GeenJeugdrol';
  }
}

export function heeftDoel(medewerker: Jeugdmedewerker, rol: string, doel: Doel): boolean {
  return medewerker.rollen.includes(rol) && toetsDoel(medewerker.rollen, doel).toegestaan;
}

/** De auditregel van een medewerker van Jeugd: alleen interne ID's. */
export function auditregelVanMedewerker(
  medewerker: Jeugdmedewerker,
  handeling: string,
  objectId: string,
  doel: Doel,
  objecttype: string = JEUGDAANVRAAG,
): AuditRegel {
  return { actor: medewerker.id, actortype: 'medewerker', handeling, objecttype, objectId, doel };
}
