import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { type Auditspoor, type Raadpleging, samenvatten } from '../domain/raadpleging.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import type { PortaalLezer } from './eigen-zaak-inzien.js';
import { GeenInwoner, type Inwoner } from '../../personen/application/inwoner.js';

// R-024 Wie zag mijn gegevens (docs/context/wmo-melding/regels.md; ADR-0036). De inwoner ziet de auditregels over de
// eigen persoon en de eigen meldingen als cliënt, per dag samengevat (domain/raadpleging.ts). Doel `eigen zaak volgen`
// (R-005). Elke opvraging schrijft één auditregel `raadplegen` op objecttype `raadplegingen` met de persoon als object
// (WZ5 A); zonder persoon in de gemeente is er niets te tonen en niets geraadpleegd.

const DOEL: Doel = 'eigen zaak volgen';

/** De velden van een regel in het antwoord, met een test erop (ADR-0024, aanvulling 2026-12-03). Geen ID, naam van een persoon of tijd; de naam van de aanbieder wel (R-031, K6). */
export const RAADPLEGINGEN_VELDEN = [
  'datum',
  'rol',
  'wat',
  'doel',
  'aantal',
  'meldingsdatum',
] as const satisfies readonly (keyof Raadpleging)[];

/** Het ene veld dat er alleen bij een verstrekking aan de aanbieder bij komt: de naam van de aanbieder (R-031, K6). */
export const RAADPLEGING_VELD_BIJ_VERSTREKKING = 'aanbieder' as const satisfies keyof Raadpleging;

export interface Raadplegingenopslag {
  /** Elke auditregel die over deze persoon gaat (ADR-0036: afgeleid per objecttype), in willekeurige volgorde. */
  sporenVan(persoon: string): Promise<Auditspoor[]>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Raadplegingtransacties {
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Raadplegingenopslag) => Promise<T>): Promise<T>;
}

export class RaadplegingenBekijken {
  constructor(
    private readonly portaal: PortaalLezer,
    private readonly transacties: Raadplegingtransacties,
  ) {}

  async bekijk(inwoner: Inwoner): Promise<Raadpleging[]> {
    if (!inwoner.rollen.includes('inwoner') || !toetsDoel(inwoner.rollen, DOEL).toegestaan) throw new GeenInwoner();
    // De eigen persoon opzoeken om te weten wiens regels het zijn, is geen raadpleging (ADR-0025).
    const persoon = await this.portaal.persoonMetBsn(inwoner.gemeente, inwoner.bsn);
    if (persoon === undefined) return [];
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
      // Veld voor veld uit de samenvatting, niets met `...` (ADR-0024, aanvulling 2026-12-03).
      return samenvatten(sporen, { persoon, inlog: inwoner.id }).map(
        ({ datum, rol, wat, doel, aantal, meldingsdatum, aanbieder }) => ({
          datum,
          rol,
          wat,
          doel,
          aantal,
          meldingsdatum,
          ...(aanbieder === undefined ? {} : { aanbieder }),
        }),
      );
    });
  }
}
