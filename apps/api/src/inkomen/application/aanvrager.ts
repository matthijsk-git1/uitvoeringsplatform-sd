import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { actorVanInwoner } from '../../personen/application/actor-van-inwoner.js';
import { GeenInwoner, type Inwoner } from '../../personen/application/inwoner.js';
import type { Inkomensopslag } from './inkomensopslag.js';

// De inwoner die voor zichzelf bijzondere bijstand aanvraagt of volgt (R-060 en R-072 in docs/context/inkomen/regels.md).

/** Bestaat niet en niet van jou: hetzelfde antwoord. */
export class InkomensaanvraagNietGevonden extends Error {
  constructor() {
    super('Aanvraag niet gevonden');
    this.name = 'InkomensaanvraagNietGevonden';
  }
}

/** Gooit `GeenInwoner` als de rol of het doel niet past; de route weigert dan al met 403. */
export function eisAanvrager(inwoner: Inwoner, doel: Doel): void {
  if (!inwoner.rollen.includes('inwoner') || !toetsDoel(inwoner.rollen, doel).toegestaan) throw new GeenInwoner();
}

export const persoonVan = async (opslag: Inkomensopslag, inwoner: Inwoner): Promise<string | undefined> =>
  (await opslag.personen.metBsn(inwoner.bsn))[0]?.id;

export const AANVRAAG = 'inkomensaanvraag';

/**
 * Een auditregel van de inwoner. Zonder aanvraag is de inwoner zelf het object. Dat heet dan `inkomensaanvrager` en niet `persoon`: alleen een
 * objecttype dat met `inkomen` begint, blijft voor de Wmo en Jeugd verborgen (ADR-0050, optie 2A).
 */
export function auditregelVanAanvrager(
  inwoner: Inwoner,
  persoon: string | undefined,
  regel: Pick<AuditRegel, 'handeling' | 'doel'> & { readonly aanvraag?: string | undefined },
): AuditRegel {
  return {
    ...actorVanInwoner(inwoner, persoon),
    handeling: regel.handeling,
    objecttype: regel.aanvraag === undefined ? 'inkomensaanvrager' : AANVRAAG,
    objectId: regel.aanvraag ?? persoon ?? inwoner.id,
    doel: regel.doel,
  };
}
