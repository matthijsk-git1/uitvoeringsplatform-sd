import { metTweedePoging } from '../../personen/application/koppel-op-bsn.js';
import type { Gezagsvaststelling } from '../domain/gezagsdragers.js';
import { BEOORDELEN, JeugdstandPastNiet, teBehandelen, werkAanEigenAanvraag } from './eigen-aanvraag.js';
import { waaromVast } from './besluitstukken.js';
import type { GezagsdragersVragen } from './gezagsdragers-vragen.js';
import { auditregelVanMedewerker, type Jeugdmedewerker } from './jeugdmedewerker.js';
import { isVanEenOuder, type Jeugdwerktransacties } from './jeugdwerkopslag.js';
import { GEEN_VERWIJZING } from './verwijzing-toetsen.js';

// R-114 De consulent laat na een verwijzing opvragen wie het gezag heeft (docs/context/jeugd/regels.md; ADR-0043, aanvulling 2027-01-02). Het ontvangen van het
// verzoek vraagt de bron niets (R-110), en daarna vraagt het systeem het alleen bij een handeling.

const OPVRAGEN = 'gezag opvragen';

export class GezagOpvragen {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    private readonly gezag: Pick<GezagsdragersVragen, 'vraag'>,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** Kan ook na het vaststellen: staat het gezag dan niet vast, dan gaat er geen brief weg tot het weer vaststaat. Niet na het bekendmaken. */
  async vraagOp(
    consulent: Jeugdmedewerker,
    id: string,
  ): Promise<{ readonly id: string; readonly uitkomst: Gezagsvaststelling }> {
    const tijdstip = this.nu();
    const vooraf = await this.transacties.binnen(consulent.gemeente, async (opslag) => {
      const mag = await teBehandelen(opslag, consulent, id, OPVRAGEN);
      if ('aanvraag' in mag && !isVanEenOuder(mag.aanvraag) && (await waaromVast(opslag, id)) !== BEKENDGEMAAKT) {
        return mag;
      }
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, `${OPVRAGEN} geweigerd`, id, BEOORDELEN));
      if ('weigering' in mag) return mag;
      const reden = isVanEenOuder(mag.aanvraag) ? GEEN_VERWIJZING : BEKENDGEMAAKT;
      return { weigering: new JeugdstandPastNiet(reden) };
    });
    if ('weigering' in vooraf) throw vooraf.weigering;
    const gevraagd = await this.gezag.vraag(consulent.gemeente, vooraf.aanvraag, OPVRAGEN, tijdstip);
    return metTweedePoging(() =>
      werkAanEigenAanvraag(this.transacties, consulent, id, OPVRAGEN, async (opslag) => {
        const { uitkomst } = await gevraagd.legVast(opslag);
        return { klaar: { id, uitkomst } };
      }),
    );
  }
}

const BEKENDGEMAAKT = 'al bekendgemaakt';
