import type { Doel } from '../../autorisatie/domain/doel.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import { type Antwoorden, antwoordenUit, inkomensmaand } from '../domain/aanvraagformulier.js';
import { bepaalBeslistermijn } from '../domain/beslistermijn.js';
import type { Inkomensdocumentsoort } from '../domain/document.js';
import { MEDEWERKER_BEHANDELT } from '../domain/ontvangstbevestiging.js';
import { auditregelVanAanvrager, eisAanvrager, InkomensaanvraagNietGevonden, persoonVan } from './aanvrager.js';
import type { Inkomensaanvraag, Inkomenstransacties } from './inkomensopslag.js';

// R-060 tot en met R-062 en R-072 De eigen aanvragen bijzondere bijstand van een inwoner (docs/context/inkomen/regels.md). Alleen wie aanvroeg,
// ziet de aanvraag. Een nummer dat niet bestaat en een nummer van een ander geven hetzelfde antwoord, met een auditregel.

const DOEL: Doel = 'bijstand zaak volgen';

/** Een aanvraag in de lijst. */
export interface EigenBijstandsaanvraag {
  readonly id: string;
  /** Hetzelfde nummer als de medewerker ziet (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  readonly datumVanOntvangst: Kalenderdatum;
  readonly beslissing: { readonly einddatum: Kalenderdatum; readonly uitleg: string };
  /** Alleen als de aanvraag buiten de route valt (V-I16); zonder de reden. */
  readonly behandeling: { readonly uitleg: string } | null;
}

export interface EigenDocument {
  readonly id: string;
  readonly soort: Inkomensdocumentsoort;
  /** ISO-tijdstip. */
  readonly toegevoegdOp: string;
}

/** Een aanvraag met wat de inwoner zelf invulde. */
export interface EigenBijstandsaanvraagDetail extends EigenBijstandsaanvraag, Antwoorden {
  /** De eerste dag van de maand waarover het inkomen gaat. */
  readonly inkomensmaand: Kalenderdatum;
  readonly rekeningnummer: string;
  readonly instemmingPortaal: boolean;
  /** Wat de inwoner toevoegde, zonder de inhoud. */
  readonly documenten: readonly EigenDocument[];
}

export const EIGEN_BIJSTANDSAANVRAAG_VELDEN = [
  'id',
  'zaaknummer',
  'datumVanOntvangst',
  'beslissing',
  'behandeling',
  'leefvorm',
  'maandinkomen',
  'inkomensmaand',
  'getoondeGrens',
  'vermogen',
  'rekeningnummer',
  'instemmingPortaal',
  'documenten',
] as const satisfies readonly (keyof EigenBijstandsaanvraagDetail)[];

function kort({ id, zaaknummer, datumVanOntvangst, buitenDeRoute }: Inkomensaanvraag): EigenBijstandsaanvraag {
  const { einddatum, uitleg } = bepaalBeslistermijn(datumVanOntvangst);
  return {
    id,
    zaaknummer,
    datumVanOntvangst,
    beslissing: { einddatum, uitleg },
    behandeling: buitenDeRoute.length === 0 ? null : { uitleg: MEDEWERKER_BEHANDELT },
  };
}

export class EigenBijstandsaanvragen {
  constructor(private readonly transacties: Inkomenstransacties) {}

  /** Nieuwste eerst, met een auditregel per aanvraag. */
  async bekijk(inwoner: Inwoner): Promise<EigenBijstandsaanvraag[]> {
    eisAanvrager(inwoner, DOEL);
    return this.transacties.binnen(inwoner.gemeente, async (opslag) => {
      const persoon = await persoonVan(opslag, inwoner);
      const aanvragen = persoon === undefined ? [] : await opslag.aanvragenVan(persoon);
      for (const { id } of aanvragen) {
        await opslag.schrijfAudit(
          auditregelVanAanvrager(inwoner, persoon, { handeling: 'raadplegen', doel: DOEL, aanvraag: id }),
        );
      }
      return aanvragen.map(kort);
    });
  }

  async inzien(inwoner: Inwoner, id: string): Promise<EigenBijstandsaanvraagDetail> {
    eisAanvrager(inwoner, DOEL);
    const gevonden = await this.transacties.binnen(inwoner.gemeente, async (opslag) => {
      const persoon = await persoonVan(opslag, inwoner);
      const aanvraag = await opslag.aanvraag(id);
      const eigen = aanvraag !== undefined && aanvraag.persoon === persoon;
      await opslag.schrijfAudit(
        auditregelVanAanvrager(inwoner, persoon, {
          handeling: eigen ? 'raadplegen' : 'raadplegen geweigerd',
          doel: DOEL,
          aanvraag: id,
        }),
      );
      if (!eigen) return undefined;
      const [rekeningnummer] = (await opslag.rekeningnummers(id)).slice(-1);
      if (rekeningnummer === undefined) throw new Error('Bij de aanvraag ontbreekt een rekeningnummer');
      return {
        ...kort(aanvraag),
        ...antwoordenUit(await opslag.feiten(id)),
        inkomensmaand: inkomensmaand(aanvraag.datumVanOntvangst),
        rekeningnummer,
        instemmingPortaal: aanvraag.instemmingPortaalOp !== null,
        documenten: (await opslag.documenten(id)).map((d) => ({
          id: d.id,
          soort: d.soort,
          toegevoegdOp: d.toegevoegdOp,
        })),
      };
    });
    if (gevonden === undefined) throw new InkomensaanvraagNietGevonden();
    return gevonden;
  }
}
