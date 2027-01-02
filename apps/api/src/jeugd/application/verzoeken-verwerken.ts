import type { AuditRegel } from '../../audit/audittrail.js';
import { eisDoel } from '../../autorisatie/domain/rol-doel.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Brp } from '../../personen/application/brp.js';
import { koppelOpBsn } from '../../personen/application/koppel-op-bsn.js';
import { BsnBestaatAl } from '../../personen/application/personenopslag.js';
import { type Bsn, isBsn, parseBsn } from '../../personen/domain/koppelen.js';
import { type MisluktBericht, perBericht } from '../../wachtrij/per-bericht.js';
import type { GevraagdProduct, RedenZonderZaak, Verzoekbericht } from '../domain/verzoek.js';
import { type JeugdvoorzieningId, voorzieningBij } from '../domain/voorziening.js';
import { ONTVANGEN_BERICHT, VERZOEK_ONTVANGEN, type Verzoekformaat } from './jeugdontvanger.js';
import { JEUGDAANVRAAG } from './jeugdmedewerker.js';
import type { Jeugdopslag } from './jeugdopslag.js';

// R-110 en R-111 Van een goedgekeurd verzoek zaken maken (docs/context/jeugd/regels.md; ADR-0058): per gevraagd product één, zonder aanvrager en zonder hulpvraag. In het
// proces van de API, in een eigen ronde: zwijgt de BRP, dan blijft het bericht liggen tot een volgende ronde, en de datum van ontvangst blijft de dag waarop het is
// bewaard. Kent de BRP het kind niet, of is er geen Jeugdteam, dan is er geen zaak en ziet de jeugdteamleider het verzoek met de reden.
// [P] Hoort er volgens de BRP een andere geboortedatum bij het BSN, dan geldt het kind ook als onbekend: anders komt een tikfout van de aanbieder bij een ander kind terecht.
// Het systeem vraagt hier de gezagsbron niets.

/** De vaste systeemactor die van een verzoek een zaak maakt. */
export const VERZOEKVERWERKER = { id: 'verzoeken verwerken', rollen: ['systeem'] } as const;

export const JEUGDVERZOEK = 'jeugdverzoek';

/** [P] Hoogstens zoveel berichten per gemeente per ronde; de rest volgt in de volgende. */
const PER_RONDE = 100;

/** Een bewaard en goedgekeurd bericht waarvan nog geen zaak is gemaakt. */
export interface TeVerwerkenBericht {
  readonly id: string;
  /** De XML, met gegevens van een kind: nooit loggen. */
  readonly inhoud: string;
  /** ISO-tijdstip. */
  readonly ontvangenOp: string;
}

export interface NieuwVerzoek {
  readonly id: string;
  readonly bericht: string;
  /** De plek van het product in het bericht, vanaf 1. */
  readonly volgnummer: number;
  /** De zaak, of waarom die er niet is. */
  readonly uitkomst: { readonly aanvraag: string } | { readonly reden: RedenZonderZaak };
  /** De aanbieder uit de inrichting. */
  readonly aanbieder: string;
  readonly gezagsdragerBekend: boolean | null;
  readonly product: GevraagdProduct;
  /** ISO-tijdstip. */
  readonly verwerktOp: string;
}

export interface NieuweZaakNaVerwijzing {
  readonly id: string;
  readonly team: string;
  /** ISO-tijdstip. */
  readonly ontvangenOp: string;
  readonly datumVanOntvangst: Kalenderdatum;
  readonly voorziening: JeugdvoorzieningId;
}

/** Binnen één transactie. */
export interface Verwerkopslag extends Pick<
  Jeugdopslag,
  'personen' | 'jeugdteam' | 'voegBetrokkenheidToe' | 'schrijfAudit'
> {
  /** Het slot op dit bericht; daarna pas `isVerwerkt`. */
  vergrendelBericht(bericht: string): Promise<void>;
  isVerwerkt(bericht: string): Promise<boolean>;
  aanbiederMet(agbCode: string): Promise<string | undefined>;
  voegZaakToe(zaak: NieuweZaakNaVerwijzing): Promise<void>;
  voegVerzoekToe(verzoek: NieuwVerzoek): Promise<void>;
}

export interface Verwerktransacties {
  /** De oudste eerst. */
  teVerwerken(gemeente: GemeenteId, hoogstens: number): Promise<readonly TeVerwerkenBericht[]>;
  /** Faalt met `BsnBestaatAl` als een gelijktijdige transactie dezelfde persoon aanmaakte. */
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Verwerkopslag) => Promise<T>): Promise<T>;
}

/** Alleen aantallen en interne ID's. */
export interface Verwerkverslag {
  readonly zaken: number;
  readonly zonderZaak: number;
  readonly mislukt: readonly MisluktBericht[];
}

export class VerzoekenVerwerken {
  constructor(
    private readonly transacties: Verwerktransacties,
    private readonly formaat: Pick<Verzoekformaat, 'leesVerzoekbericht'>,
    private readonly brp: Brp,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    private readonly nieuwId: () => string,
  ) {
    eisDoel(VERZOEKVERWERKER, VERZOEK_ONTVANGEN);
  }

  async ronde(gemeente: GemeenteId): Promise<Verwerkverslag> {
    const telling = { zaken: 0, zonderZaak: 0 };
    const mislukt = await perBericht(
      await this.transacties.teVerwerken(gemeente, PER_RONDE),
      async (bericht) => {
        const { zaken, zonderZaak } = await this.#verwerk(gemeente, bericht);
        telling.zaken += zaken;
        telling.zonderZaak += zonderZaak;
      },
      async () => {},
    );
    return { ...telling, mislukt };
  }

  async #verwerk(
    gemeente: GemeenteId,
    bericht: TeVerwerkenBericht,
  ): Promise<Pick<Verwerkverslag, 'zaken' | 'zonderZaak'>> {
    const verzoek = this.formaat.leesVerzoekbericht(bericht.inhoud);
    if (verzoek === null) throw new Error('Een goedgekeurd verzoek is niet te lezen');
    // Buiten de transactie: zwijgt de BRP, dan houdt niets een verbinding of een slot vast.
    const bsn = await this.#bevestigdBsn(gemeente, verzoek.kind);
    const werk = () =>
      this.transacties.binnen(gemeente, (opslag) => this.#maakZaken(gemeente, opslag, bericht, verzoek, bsn));
    try {
      return await werk();
    } catch (fout) {
      if (!(fout instanceof BsnBestaatAl)) throw fout;
      // Een ander maakte tegelijk dezelfde persoon aan: de tweede poging vindt die (RG2 van R-006).
      return werk();
    }
  }

  /** Het BSN als de BRP het kind met deze geboortedatum kent, anders undefined. */
  async #bevestigdBsn(gemeente: GemeenteId, kind: Verzoekbericht['kind']): Promise<Bsn | undefined> {
    if (!isBsn(kind.bsn)) return undefined;
    const bsn = parseBsn(kind.bsn);
    return (await this.brp.bevraag(gemeente, bsn))?.geboortedatum === kind.geboortedatum ? bsn : undefined;
  }

  async #maakZaken(
    gemeente: GemeenteId,
    opslag: Verwerkopslag,
    bericht: TeVerwerkenBericht,
    verzoek: Verzoekbericht,
    bsn: Bsn | undefined,
  ): Promise<Pick<Verwerkverslag, 'zaken' | 'zonderZaak'>> {
    await opslag.vergrendelBericht(bericht.id);
    if (await opslag.isVerwerkt(bericht.id)) return { zaken: 0, zonderZaak: 0 };
    const aanbieder = await opslag.aanbiederMet(verzoek.afzender);
    if (aanbieder === undefined)
      throw new Error('De aanbieder van een goedgekeurd verzoek staat niet meer in de inrichting');
    const team = await opslag.jeugdteam();
    const regel = (handeling: string, objecttype: string, objectId: string): AuditRegel => ({
      actor: VERZOEKVERWERKER.id,
      actortype: 'systeem',
      handeling,
      objecttype,
      objectId,
      doel: VERZOEK_ONTVANGEN,
    });
    const producten = verzoek.producten.map((product, i) => ({
      id: `JZ-${this.nieuwId()}`,
      bericht: bericht.id,
      volgnummer: i + 1,
      aanbieder,
      gezagsdragerBekend: verzoek.gezagsdragerBekend,
      product,
      verwerktOp: this.nu(),
    }));

    if (bsn === undefined || team === undefined) {
      const reden: RedenZonderZaak = bsn === undefined ? 'kind onbekend' : 'geen jeugdteam';
      for (const nieuw of producten) await opslag.voegVerzoekToe({ ...nieuw, uitkomst: { reden } });
      await opslag.schrijfAudit(regel('verzoek zonder zaak', ONTVANGEN_BERICHT, bericht.id));
      return { zaken: 0, zonderZaak: producten.length };
    }

    const { persoon, grond, koppelherkomst } = await koppelOpBsn(
      { brp: this.brp, nieuwId: this.nieuwId },
      gemeente,
      opslag,
      { bsn, herkomst: 'invoer' },
    );
    for (const nieuw of producten) {
      const aanvraag = `JA-${this.nieuwId()}`;
      await opslag.voegZaakToe({
        id: aanvraag,
        team,
        ontvangenOp: bericht.ontvangenOp,
        datumVanOntvangst: dagInNederland(bericht.ontvangenOp),
        voorziening: voorzieningBij(nieuw.product.categorie),
      });
      await opslag.voegBetrokkenheidToe({ aanvraag, rol: 'jeugdige', persoon, grond, koppelherkomst });
      await opslag.voegVerzoekToe({ ...nieuw, uitkomst: { aanvraag } });
      await opslag.schrijfAudit(regel('zaak maken uit verzoek', JEUGDAANVRAAG, aanvraag));
    }
    return { zaken: producten.length, zonderZaak: 0 };
  }
}
