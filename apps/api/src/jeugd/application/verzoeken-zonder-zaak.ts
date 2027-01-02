import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';
import type { RedenZonderZaak } from '../domain/verzoek.js';
import { auditregelVanMedewerker, GeenJeugdrol, heeftDoel, type Jeugdmedewerker } from './jeugdmedewerker.js';
import type { Jeugdwerktransacties } from './jeugdwerkopslag.js';

// R-110 Verzoeken van een aanbieder waar geen zaak van kwam, voor de jeugdteamleider (docs/context/jeugd/regels.md). Ze horen bij geen team. De gemeente regelt het
// antwoord aan de aanbieder zelf: daarvoor zijn de aanbieder, de referentie en de reden genoeg. Er staat niets in over het kind.

const DOEL: Doel = 'jeugd werk verdelen';
export const JEUGDVERZOEK = 'jeugdontvangenbericht';
/** [P] Acht weken: zolang kan een verzoek volgens de standaard hoogstens open staan (B-061 OP274). */
const ZICHTBAAR_IN_WEKEN = 8;

export interface VerzoekInDeLijst {
  readonly ontvangenOp: Kalenderdatum;
  readonly aanbieder: string;
  readonly referentie: string;
  readonly reden: RedenZonderZaak;
}

export const VERZOEK_ZONDER_ZAAK_VELDEN = [
  'ontvangenOp',
  'aanbieder',
  'referentie',
  'reden',
] as const satisfies readonly (keyof VerzoekInDeLijst)[];

export class VerzoekenZonderZaak {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** Het nieuwste eerst; een auditregel per bericht. */
  async lijst(teamleider: Jeugdmedewerker): Promise<VerzoekInDeLijst[]> {
    if (!heeftDoel(teamleider, 'jeugdteamleider', DOEL)) throw new GeenJeugdrol();
    const vanaf = plusDagen(kalenderdatum(dagInNederland(this.nu())), -7 * ZICHTBAAR_IN_WEKEN);
    return this.transacties.binnen(teamleider.gemeente, async (opslag) => {
      const verzoeken = await opslag.verzoekenZonderZaak(vanaf);
      for (const bericht of new Set(verzoeken.map((v) => v.bericht))) {
        const regel: AuditRegel = auditregelVanMedewerker(teamleider, 'raadplegen', bericht, DOEL, JEUGDVERZOEK);
        await opslag.schrijfAudit(regel);
      }
      return verzoeken.map((v) => ({
        ontvangenOp: kalenderdatum(dagInNederland(v.ontvangenOp)),
        aanbieder: v.naamAanbieder,
        referentie: v.referentie,
        reden: v.reden,
      }));
    });
  }
}
