import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { GeenInwoner, type Inwoner } from '../../personen/application/inwoner.js';
import type { GevondenSporen, Raadplegingenbron } from '../../raadplegingen/application/raadplegingen-bekijken.js';
import type { Auditspoor } from '../../raadplegingen/domain/raadpleging.js';
import type { PortaalLezer } from './eigen-zaak-inzien.js';

// R-024 De bron van de Wmo voor "Wie zag mijn gegevens" (docs/context/wmo-melding/regels.md; ADR-0036): de auditregels over de eigen
// persoon en de eigen meldingen. Doel `eigen zaak volgen` (R-005). Elke opvraging schrijft één auditregel `raadplegen` op objecttype
// `raadplegingen` met de persoon als object (WZ5 A); zonder persoon in de gemeente is er niets te tonen en niets geraadpleegd.

const DOEL: Doel = 'eigen zaak volgen';

export interface Raadplegingenopslag {
  /** Elke auditregel die over deze persoon gaat (ADR-0036: afgeleid per objecttype), in willekeurige volgorde. */
  sporenVan(persoon: string): Promise<Auditspoor[]>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Raadplegingtransacties {
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Raadplegingenopslag) => Promise<T>): Promise<T>;
}

export class WmoRaadplegingen implements Raadplegingenbron {
  readonly domein = 'wmo';

  constructor(
    private readonly portaal: PortaalLezer,
    private readonly transacties: Raadplegingtransacties,
  ) {}

  async lees(inwoner: Inwoner): Promise<GevondenSporen | undefined> {
    if (!inwoner.rollen.includes('inwoner') || !toetsDoel(inwoner.rollen, DOEL).toegestaan) throw new GeenInwoner();
    // De eigen persoon opzoeken om te weten wiens regels het zijn, is geen raadpleging (ADR-0025).
    const persoon = await this.portaal.persoonMetBsn(inwoner.gemeente, inwoner.bsn);
    if (persoon === undefined) return undefined;
    return this.transacties.binnen(inwoner.gemeente, async (opslag) => {
      const sporen = await opslag.sporenVan(persoon);
      await opslag.schrijfAudit({
        actor: persoon,
        actortype: 'persoon',
        handeling: 'raadplegen',
        objecttype: 'raadplegingen',
        objectId: persoon,
        doel: DOEL,
      });
      return { persoon, sporen };
    });
  }
}
