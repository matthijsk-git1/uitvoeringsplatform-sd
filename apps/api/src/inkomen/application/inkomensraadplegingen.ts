import type { Doel } from '../../autorisatie/domain/doel.js';
import { actorVanInwoner } from '../../personen/application/actor-van-inwoner.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import type { GevondenSporen, Raadplegingenbron } from '../../raadplegingen/application/raadplegingen-bekijken.js';
import { eisAanvrager, persoonVan } from './aanvrager.js';
import type { Inkomenstransacties } from './inkomensopslag.js';

// R-072 De bron van Inkomen voor "Wie zag mijn gegevens" (docs/context/inkomen/regels.md; R-024 van wmo-melding; ADR-0036, ADR-0050): de auditregels
// over de eigen aanvragen bijzondere bijstand. Is er iets te lezen, dan komt er één auditregel bij, met een objecttype van Inkomen: anders zou de Wmo
// zien dat iemand bijstand aanvroeg. Wie geen aanvraag heeft, krijgt geen regel.

const DOEL: Doel = 'bijstand zaak volgen';

export class Inkomensraadplegingen implements Raadplegingenbron {
  readonly domein = 'inkomen';

  constructor(private readonly transacties: Inkomenstransacties) {}

  async lees(inwoner: Inwoner): Promise<GevondenSporen | undefined> {
    eisAanvrager(inwoner, DOEL);
    return this.transacties.binnen(inwoner.gemeente, async (opslag) => {
      // De eigen persoon opzoeken om te weten wiens regels het zijn, is geen raadpleging (ADR-0025).
      const persoon = await persoonVan(opslag, inwoner);
      if (persoon === undefined) return undefined;
      const sporen = await opslag.sporenVan(persoon);
      if (sporen.length > 0) {
        await opslag.schrijfAudit({
          ...actorVanInwoner(inwoner, persoon),
          handeling: 'raadplegen',
          objecttype: 'inkomensraadplegingen',
          objectId: persoon,
          doel: DOEL,
        });
      }
      return { persoon, sporen };
    });
  }
}
