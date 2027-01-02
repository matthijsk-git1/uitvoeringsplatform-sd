import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { pakOp, type Status } from '../domain/status.js';
import { metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import {
  type AuditSchrijver,
  type MeldingenLezer,
  type MeldingenSchrijver,
  type Medewerker,
  magBehandelen,
} from './poorten.js';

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

/** Vaste velden van het antwoord (ADR-0024 P6, aanvulling 2026-12-03); een test bewaakt ze. */
export const OPGEPAKT_VELDEN = ['id', 'status'] as const satisfies readonly (keyof Opgepakt)[];

const DOEL: Doel = 'onderzoek';

/**
 * Een melding oppakken (R-004, besluiten S1 t/m S5): alleen met de rol consulent en als de melding
 * aan jou is toegewezen (ADR-0020). Een geslaagde overgang en elke geweigerde poging geven een auditregel in de eigen
 * gemeente; opnieuw oppakken wijzigt niets en geeft geen auditregel (S4).
 */
export class MeldingOppakken {
  constructor(
    private readonly lezer: MeldingenLezer,
    private readonly schrijver: MeldingenSchrijver,
    private readonly audit: AuditSchrijver,
  ) {}

  async pakOp(medewerker: Medewerker, id: string): Promise<Opgepakt> {
    const regel = (handeling: string): AuditRegel => ({
      actor: medewerker.id,
      actortype: 'medewerker',
      handeling,
      objecttype: 'melding',
      objectId: id,
      doel: DOEL,
    });
    const weiger = async (fout: Error): Promise<never> => {
      await this.audit.schrijf(medewerker.gemeente, regel('oppakken geweigerd'));
      throw fout;
    };

    const melding = await this.lezer.haal(medewerker.gemeente, id);
    if (!magBehandelen(medewerker, melding, DOEL)) return weiger(new MeldingNietGevonden());

    const uitkomst = pakOp(melding.status, melding.gesloten);
    if (uitkomst.uitkomst === 'geweigerd') return weiger(new OppakkenNietMogelijk(uitkomst.uitleg));
    if (uitkomst.uitkomst === 'ongewijzigd') return { id, status: uitkomst.status };

    // De update wacht op een lock op de melding. Bij een lock_timeout een auditregel apart (ADR-0033, aanvulling
    // 2026-11-14); de transactie van de update is dan al teruggedraaid.
    const gewijzigd = await metAuditBijBezet(
      () =>
        this.schrijver.wijzigStatus(
          medewerker.gemeente,
          { id, van: melding.status, naar: uitkomst.status, toegewezenAan: medewerker.id },
          regel('oppakken'),
        ),
      () => this.audit.schrijf(medewerker.gemeente, regel('oppakken bezet')),
    );
    if (!gewijzigd) return weiger(new OppakkenNietMogelijk('De melding is intussen gewijzigd.'));
    return { id, status: uitkomst.status };
  }
}
