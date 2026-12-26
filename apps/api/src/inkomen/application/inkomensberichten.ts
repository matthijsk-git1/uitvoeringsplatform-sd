import type { Doel } from '../../autorisatie/domain/doel.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import { auditregelVanAanvrager, eisAanvrager, InkomensaanvraagNietGevonden, persoonVan } from './aanvrager.js';
import type { Berichtinhoud, Inkomensbericht, Inkomensberichtsoort } from './inkomensbericht.js';
import type { Inkomenstransacties } from './inkomensopslag.js';

// R-060 en R-072 De berichten over de eigen aanvragen bijzondere bijstand (docs/context/inkomen/regels.md; ADR-0031): de bron van Inkomen voor het
// postvak. Een bericht van een ander en een bericht dat niet bestaat geven hetzelfde antwoord, met een auditregel.

const DOEL: Doel = 'bijstand zaak volgen';

/** In de lijst staat geen inhoud. */
export interface InkomensberichtInDeLijst {
  readonly id: string;
  readonly aanvraag: string;
  readonly soort: Inkomensberichtsoort;
  /** ISO-tijdstip. */
  readonly toegankelijkOp: string;
}

/** Het bericht zoals het is ontstaan, zonder het interne ID van de inwoner. */
export type InkomensberichtVoorDeInwoner = InkomensberichtInDeLijst & Berichtinhoud;

const kort = ({ id, aanvraag, soort, toegankelijkOp }: Inkomensbericht): InkomensberichtInDeLijst => ({
  id,
  aanvraag,
  soort,
  toegankelijkOp,
});

export class Inkomensberichten {
  readonly domein = 'inkomen';

  constructor(private readonly transacties: Inkomenstransacties) {}

  /** Bestaat dit bericht hier? Alleen om te weten welk domein antwoordt; geen raadpleging. */
  kent(gemeente: GemeenteId, id: string): Promise<boolean> {
    return this.transacties.binnen(gemeente, async (opslag) => (await opslag.bericht(id)) !== undefined);
  }

  /** Nieuwste eerst, met een auditregel per bericht. */
  async lijst(inwoner: Inwoner): Promise<InkomensberichtInDeLijst[]> {
    eisAanvrager(inwoner, DOEL);
    return this.transacties.binnen(inwoner.gemeente, async (opslag) => {
      const persoon = await persoonVan(opslag, inwoner);
      const berichten = persoon === undefined ? [] : await opslag.berichtenVan(persoon);
      for (const { id } of berichten) {
        await opslag.schrijfAudit(
          auditregelVanAanvrager(inwoner, persoon, { handeling: 'raadplegen', doel: DOEL, bericht: id }),
        );
      }
      return berichten.map(kort);
    });
  }

  async inzien(inwoner: Inwoner, id: string): Promise<InkomensberichtVoorDeInwoner> {
    eisAanvrager(inwoner, DOEL);
    const gevonden = await this.transacties.binnen(inwoner.gemeente, async (opslag) => {
      const persoon = await persoonVan(opslag, inwoner);
      const bericht = await opslag.bericht(id);
      const eigen = bericht !== undefined && bericht.persoon === persoon;
      await opslag.schrijfAudit(
        auditregelVanAanvrager(inwoner, persoon, {
          handeling: eigen ? 'raadplegen' : 'raadplegen geweigerd',
          doel: DOEL,
          bericht: id,
        }),
      );
      if (bericht === undefined) return undefined;
      const { persoon: eigenaar, ...zonderPersoon } = bericht;
      return eigenaar === persoon ? zonderPersoon : undefined;
    });
    if (gevonden === undefined) throw new InkomensaanvraagNietGevonden();
    return gevonden;
  }
}
