import type { AuditRegel } from '../../audit/audittrail.js';
import { pakOp, type Status } from '../domain/status.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import type { AuditSchrijver, Consulent, MeldingenLezer, MeldingenSchrijver } from './poorten.js';

/** De consulent heeft toegang, maar de melding kan niet (meer) worden opgepakt (R-004). */
export class OppakkenNietMogelijk extends Error {
  constructor(reden: string) {
    super(reden);
    this.name = 'OppakkenNietMogelijk';
  }
}

export interface Opgepakt {
  readonly id: string;
  readonly status: Status;
}

const DOEL = 'melding behandelen';

/**
 * Een melding oppakken (R-004, besluiten S1 t/m S5): alleen de consulent aan wie de melding is
 * toegewezen. Een geslaagde overgang en elke geweigerde poging geven een auditregel in de eigen
 * gemeente; opnieuw oppakken wijzigt niets en geeft geen auditregel (S4).
 */
export class MeldingOppakken {
  constructor(
    private readonly lezer: MeldingenLezer,
    private readonly schrijver: MeldingenSchrijver,
    private readonly audit: AuditSchrijver,
  ) {}

  async pakOp(consulent: Consulent, id: string): Promise<Opgepakt> {
    const regel = (handeling: string): AuditRegel => ({
      actor: consulent.id,
      handeling,
      objecttype: 'melding',
      objectId: id,
      doel: DOEL,
    });
    const weiger = async (fout: Error): Promise<never> => {
      await this.audit.schrijf(consulent.gemeente, regel('oppakken geweigerd'));
      throw fout;
    };

    const melding = await this.lezer.haal(consulent.gemeente, id);
    if (melding === undefined || melding.toegewezenAan !== consulent.id) return weiger(new MeldingNietGevonden());

    const uitkomst = pakOp(melding.status);
    if (uitkomst.uitkomst === 'geweigerd') return weiger(new OppakkenNietMogelijk(uitkomst.uitleg));
    if (uitkomst.uitkomst === 'ongewijzigd') return { id, status: uitkomst.status };

    const gewijzigd = await this.schrijver.wijzigStatus(
      consulent.gemeente,
      { id, van: melding.status, naar: uitkomst.status, toegewezenAan: consulent.id },
      regel('oppakken'),
    );
    if (!gewijzigd) return weiger(new OppakkenNietMogelijk('De melding is intussen gewijzigd.'));
    return { id, status: uitkomst.status };
  }
}
