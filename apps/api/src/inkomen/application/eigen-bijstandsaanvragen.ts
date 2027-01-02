import type { Doel } from '../../autorisatie/domain/doel.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import { antwoordenUit, type Opgegeven } from '../domain/aanvraagformulier.js';
import { uitlegVanStuk } from '../domain/aanvulbrief.js';
import { type Aanvulling, type Beslissing, beslissingOver, standVanDeAanvulling } from '../domain/aanvulling.js';
import type { Centen } from '../domain/centen.js';
import { type Aanvulstuk, type Inkomensdocumentsoort, stukkenNa, type StukNaBesluit } from '../domain/document.js';
import { type Aanvraagweg, vermogensgrensOp } from '../domain/papieren-aanvraag.js';
import { MEDEWERKER_BEHANDELT } from '../domain/ontvangstbevestiging.js';
import { auditregelVanAanvrager, eisAanvrager, InkomensaanvraagNietGevonden, persoonVan } from './aanvrager.js';
import { huishoudenBij } from './partner.js';
import type { BekendgemaaktBesluit, Inkomensaanvraag, Inkomenstransacties } from './inkomensopslag.js';

// R-060 tot en met R-062 en R-072 De eigen aanvragen bijzondere bijstand van een inwoner (docs/context/inkomen/regels.md). Alleen wie aanvroeg,
// ziet de aanvraag. Een nummer dat niet bestaat en een nummer van een ander geven hetzelfde antwoord, met een auditregel.

const DOEL: Doel = 'bijstand zaak volgen';

/** Een aanvraag in de lijst. */
export interface EigenBijstandsaanvraag {
  readonly id: string;
  /** Hetzelfde nummer als de medewerker ziet (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  readonly datumVanOntvangst: Kalenderdatum;
  readonly beslissing: Beslissing;
  /** Alleen als de aanvraag buiten de route valt (V-I16); zonder de reden. */
  readonly behandeling: { readonly uitleg: string } | null;
  /** De dag waarop het laatste besluit is bekendgemaakt; null zolang dat er niet is. */
  readonly beslotenOp: Kalenderdatum | null;
}

export interface EigenDocument {
  readonly id: string;
  readonly soort: Inkomensdocumentsoort;
  /** ISO-tijdstip. */
  readonly toegevoegdOp: string;
}

/** Waar de gemeente om vroeg (R-063). */
export interface GevraagdeAanvulling {
  /** De laatste dag om de stukken te sturen. */
  readonly uiterlijk: Kalenderdatum;
  readonly stukken: readonly {
    readonly soort: Aanvulstuk;
    readonly uitleg: string;
    /** Null zolang het er nog niet is. */
    readonly ontvangenOp: Kalenderdatum | null;
  }[];
}

/** Een aanvraag met wat de inwoner zelf opgaf; null waar een brief niets zegt (R-097). */
export interface EigenBijstandsaanvraagDetail extends EigenBijstandsaanvraag, Opgegeven {
  readonly weg: Aanvraagweg;
  readonly rekeningnummer: string | null;
  readonly instemmingPortaal: boolean;
  /** Tot het besluit is vastgesteld (R-060). */
  readonly kanNogInstemmen: boolean;
  /** Wat de inwoner toevoegde, zonder de inhoud. */
  readonly documenten: readonly EigenDocument[];
  /** Null als de gemeente nergens om vroeg. */
  readonly aanvulling: GevraagdeAanvulling | null;
  /** Wat de inwoner na het besluit nog kan sturen (V-I34); leeg na een ander besluit dan een toekenning, en null zolang er geen besluit is. */
  readonly stukkenNaBesluit: readonly StukNaBesluit[] | null;
  /** De bekendgemaakte besluiten met de berekening, op volgorde (R-068). Ook als het besluit per post kwam. */
  readonly besluiten: readonly BekendgemaaktBesluit[];
}

export const EIGEN_BIJSTANDSAANVRAAG_VELDEN = [
  'id',
  'zaaknummer',
  'datumVanOntvangst',
  'beslissing',
  'behandeling',
  'beslotenOp',
  'weg',
  'leefvorm',
  'maandinkomen',
  'inkomensmaand',
  'getoondeGrens',
  'vermogen',
  'rekeningnummer',
  'instemmingPortaal',
  'kanNogInstemmen',
  'documenten',
  'aanvulling',
  'stukkenNaBesluit',
  'besluiten',
] as const satisfies readonly (keyof EigenBijstandsaanvraagDetail)[];

function kort(
  { id, zaaknummer, datumVanOntvangst, buitenDeRoute }: Inkomensaanvraag,
  aanvulling: Aanvulling | undefined,
  besluiten: readonly BekendgemaaktBesluit[] | undefined,
  vandaag: Kalenderdatum,
): EigenBijstandsaanvraag {
  return {
    id,
    zaaknummer,
    datumVanOntvangst,
    beslissing: beslissingOver(datumVanOntvangst, aanvulling, vandaag),
    behandeling: buitenDeRoute.length === 0 ? null : { uitleg: MEDEWERKER_BEHANDELT },
    beslotenOp: besluiten?.at(-1)?.bekendgemaaktOp ?? null,
  };
}

const gevraagd = (
  { datumVanOntvangst }: Inkomensaanvraag,
  aanvulling: Aanvulling,
  grens: Centen | null,
  vandaag: Kalenderdatum,
): GevraagdeAanvulling => ({
  uiterlijk: aanvulling.verzoek.uiterlijk,
  stukken: standVanDeAanvulling(aanvulling, vandaag).stukken.map(({ soort, ontvangenOp }) => ({
    soort,
    uitleg: uitlegVanStuk(soort, datumVanOntvangst, grens),
    ontvangenOp,
  })),
});

export class EigenBijstandsaanvragen {
  constructor(
    private readonly transacties: Inkomenstransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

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
      const nummers = aanvragen.map((a) => a.id);
      const aanvullingen = await opslag.aanvullingen(nummers);
      const besluiten = await opslag.bekendgemaakteBesluiten(nummers);
      const vandaag = dagInNederland(this.nu());
      return aanvragen.map((a) => kort(a, aanvullingen.get(a.id), besluiten.get(a.id), vandaag));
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
      const aanvulling = (await opslag.aanvullingen([id])).get(id);
      const besluiten = (await opslag.bekendgemaakteBesluiten([id])).get(id) ?? [];
      const vandaag = dagInNederland(this.nu());
      const [eerste] = besluiten;
      const grens = vermogensgrensOp(await opslag.parameters(), aanvraag.datumVanOntvangst, huishoudenBij(aanvraag));
      return {
        ...kort(aanvraag, aanvulling, besluiten, vandaag),
        ...antwoordenUit(await opslag.feiten(id)),
        weg: aanvraag.weg,
        rekeningnummer: rekeningnummer ?? null,
        instemmingPortaal: aanvraag.instemmingPortaalOp !== null,
        kanNogInstemmen: aanvraag.instemmingPortaalOp === null && !(await opslag.heeftBesluit(id)),
        documenten: (await opslag.documenten(id)).map((d) => ({
          id: d.id,
          soort: d.soort,
          toegevoegdOp: d.toegevoegdOp,
        })),
        aanvulling: aanvulling ? gevraagd(aanvraag, aanvulling, grens, vandaag) : null,
        stukkenNaBesluit: eerste === undefined ? null : stukkenNa(eerste.kern.soort === 'toekenning'),
        besluiten,
      };
    });
    if (gevonden === undefined) throw new InkomensaanvraagNietGevonden();
    return gevonden;
  }
}
