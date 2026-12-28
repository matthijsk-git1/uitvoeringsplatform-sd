import type { AuditRegel } from '../../audit/audittrail.js';
import { type Gebruiker, MEDEWERKERSROLLEN } from '../../authenticatie/token-controle.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { eisDoel } from '../../autorisatie/domain/rol-doel.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Log } from '../../log/log.js';

// Dat een medewerker ooit inlogde (R-009 en R-023 in docs/context/wmo-melding/regels.md; ADR-0027 en ADR-0035, aanvulling 2026-12-24;
// AUD-018). Het beheer neemt een account-ID over dat iemand intypt. Pas als er met dat ID is ingelogd, weet het platform dat er
// een account bij hoort: tot dan krijgt de medewerker niet automatisch meldingen, en toont het beheer het.
// - De BFF van de werkplek vraagt bij elke inlog `GET /ik`; daar wordt het vastgelegd, alleen de eerste keer, en zonder tijdstip.
// - Alleen voor wie een rol van een medewerker heeft: een inwoner en een beheerder krijgen geen zaken.

/** De vaste systeemactor die de eerste inlog vastlegt. */
export const INLOGACTOR = { id: 'inloggen', rollen: ['systeem'] } as const;

const DOEL: Doel = 'werk verdelen';

export interface Inlogopslag {
  /** Zet de medewerker erbij met deze auditregel, in één transactie. Stond de medewerker er al, dan gebeurt er niets. */
  legEersteInlogVast(gemeente: GemeenteId, medewerker: string, regel: AuditRegel): Promise<void>;
}

export class InlogVastleggen {
  constructor(
    private readonly opslag: Inlogopslag,
    private readonly logboek: Pick<Log, 'fout'>,
  ) {
    eisDoel(INLOGACTOR, DOEL);
  }

  /** Lukt het niet, dan gaat het inloggen gewoon door: bij de volgende inlog wordt het opnieuw geprobeerd. */
  async legVast(gebruiker: Gebruiker): Promise<void> {
    if (!MEDEWERKERSROLLEN.some((rol) => gebruiker.rollen.includes(rol))) return;
    try {
      await this.opslag.legEersteInlogVast(gebruiker.gemeente, gebruiker.id, {
        actor: INLOGACTOR.id,
        actortype: 'systeem',
        handeling: 'eerste inlog vastleggen',
        objecttype: 'medewerker',
        objectId: gebruiker.id,
        doel: DOEL,
      });
    } catch (fout) {
      this.logboek.fout(gebruiker.gemeente, 'eerste inlog vastleggen mislukt', fout);
    }
  }
}
