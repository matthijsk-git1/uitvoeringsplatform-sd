import { toetsWoonplaats, type Woonplaatsuitkomst } from '../domain/woonplaats.js';
import { waaromVast } from './besluitstukken.js';
import { JeugdinvoerGeweigerd, JeugdstandPastNiet, werkAanAanvraagVanOuder } from './eigen-aanvraag.js';
import type { Jeugdmedewerker } from './jeugdmedewerker.js';
import type { Jeugdwerktransacties } from './jeugdwerkopslag.js';

// R-047 De jeugdconsulent legt vast in welke gemeente het kind zijn woonplaats heeft, vóór het besluit
// (docs/context/jeugd/regels.md). Alles is toevoegen; de laatste rij telt. Na een verwijzing hoort deze vraag bij de toets (R-113).

export class WoonplaatsVastleggen {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  legVast(
    consulent: Jeugdmedewerker,
    id: string,
    invoer: { readonly uitkomst: string; readonly grond: string },
  ): Promise<{ readonly id: string; readonly uitkomst: Woonplaatsuitkomst }> {
    return werkAanAanvraagVanOuder(this.transacties, consulent, id, 'woonplaats vastleggen', async (opslag) => {
      const toets = toetsWoonplaats(invoer);
      if (!toets.geldig) return { weigering: new JeugdinvoerGeweigerd(toets.fout) };
      const vast = await waaromVast(opslag, id);
      if (vast !== null) return { weigering: new JeugdstandPastNiet(vast) };
      await opslag.voegWoonplaatsToe({
        aanvraag: id,
        nummer: ((await opslag.laatsteWoonplaats(id))?.nummer ?? 0) + 1,
        ...toets.woonplaats,
        actor: consulent.id,
        tijdstip: this.nu(),
      });
      return { klaar: { id, uitkomst: toets.woonplaats.uitkomst } };
    });
  }
}
