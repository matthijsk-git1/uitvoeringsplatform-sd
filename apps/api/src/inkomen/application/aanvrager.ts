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
const DOCUMENT = 'inkomensdocument';
const BERICHT = 'inkomensbericht';
/** Iemand zocht een ander op, voor een aanvraag die er nog niet is. */
export const OPZOEKING = 'inkomensopzoeking';

/** Waar een auditregel over gaat; een document of bericht gaat vóór de aanvraag. */
interface Auditobject {
  readonly aanvraag?: string | undefined;
  readonly document?: string | undefined;
  readonly bericht?: string | undefined;
  /** De partner die de aanvrager opgaf: het interne ID, of een los nummer als de gemeente die niet kent. Nooit het BSN. */
  readonly opgezocht?: string | undefined;
}

const objectVan = ({ document, bericht, aanvraag, opgezocht }: Auditobject) => {
  if (opgezocht !== undefined) return { objecttype: OPZOEKING, objectId: opgezocht };
  if (bericht !== undefined) return { objecttype: BERICHT, objectId: bericht };
  if (document !== undefined) return { objecttype: DOCUMENT, objectId: document };
  return aanvraag === undefined ? undefined : { objecttype: AANVRAAG, objectId: aanvraag };
};

/**
 * Een auditregel van de inwoner. Zonder aanvraag is de inwoner zelf het object. Dat heet dan `inkomensaanvrager` en niet `persoon`: alleen een
 * objecttype dat met `inkomen` begint, blijft voor de Wmo en Jeugd verborgen (ADR-0050, optie 2A).
 */
export function auditregelVanAanvrager(
  inwoner: Inwoner,
  persoon: string | undefined,
  regel: Pick<AuditRegel, 'handeling' | 'doel'> & Auditobject,
): AuditRegel {
  return {
    ...actorVanInwoner(inwoner, persoon),
    handeling: regel.handeling,
    ...(objectVan(regel) ?? { objecttype: 'inkomensaanvrager', objectId: persoon ?? inwoner.id }),
    doel: regel.doel,
  };
}
