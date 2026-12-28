import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { GEEN_VOORKEUR, type Kennisgevingvoorkeur, toetsVoorkeur } from '../../kennisgeving/domain/voorkeur.js';
import { alsVerslagbericht, type Berichtsoort, nieuwereVersie } from '../domain/bericht.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { type ActorVanInwoner, actorVanInwoner } from '../../personen/application/actor-van-inwoner.js';
import type { PortaalLezer } from './eigen-zaak-inzien.js';
import { OngeldigeInvoer } from './melding-herverdelen.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import { MeldingNietGevonden } from './melding-inzien.js';

// R-021 Berichten en de kennisgeving voor de inwoner (docs/context/wmo-melding/regels.md; ADR-0031). Alleen
// de eigen berichten en de eigen voorkeur, met doel `eigen zaak volgen` (B-001 art. 5.3.2).
// - De lijst: per bericht een auditregel `raadplegen`; een bericht openen: `raadplegen` op het bericht; niet
//   van jou of onbekend: 404 met `raadplegen geweigerd`.
// - De voorkeur lezen: `raadplegen` op de kennisgeving; instellen: `kennisgeving instellen`, met de nieuwe
//   voorkeur als rij. Het adres staat nooit in de audit, een log of een foutmelding. Is de inwoner nog geen
//   persoon in de gemeente, dan is er niets te lezen of in te stellen: 404.
// - Een bericht `verslag` openen geeft ook `nieuwereVersie`: of het verslag intussen een latere versie heeft (afgeleid,
//   ADR-0029; R-014, R-021). Dat leest alleen versienummers, geen inhoud, en hoort bij `raadplegen` op het bericht.
// - Na een herstel uit een back-up geeft de voorkeur `opnieuwInstellen` tot de inwoner hem opnieuw instelt
//   (KG9; ADR-0031, aanvulling 2026-11-14).

const DOEL: Doel = 'eigen zaak volgen';

export interface Bericht {
  readonly id: string;
  readonly persoon: string;
  /** Null bij een bericht dat bij geen melding hoort, zoals `voorkeur opnieuw instellen` (KG9). */
  readonly melding: string | null;
  readonly soort: Berichtsoort;
  readonly inhoud: unknown;
  /** ISO-tijdstip. */
  readonly toegankelijkOp: string;
}

export interface Berichtenopslag {
  /** De berichten van de persoon, nieuwste eerst. */
  berichtenVan(persoon: string): Promise<Bericht[]>;
  bericht(id: string): Promise<Bericht | undefined>;
  /** Het nummer van de laatste verstrekte versie van het verslag, of undefined. */
  laatsteVersie(verslag: string): Promise<number | undefined>;
  /** De laatste voorkeur, of undefined als de persoon er nooit een opgaf. */
  voorkeur(persoon: string): Promise<Kennisgevingvoorkeur | undefined>;
  /** Tot het einde van de transactie legt niemand anders voor deze persoon een voorkeur vast. */
  vergrendelVoorkeur(persoon: string): Promise<void>;
  voegVoorkeurToe(persoon: string, voorkeur: Kennisgevingvoorkeur, tijdstip: string): Promise<void>;
  /**
   * Na een herstel: moet de persoon de voorkeur opnieuw instellen? Zolang er een markering is bij de laatste
   * voorkeur; een nieuwe voorkeur heft dat op (KG9; ADR-0031, aanvulling 2026-11-14).
   */
  moetOpnieuwInstellen(persoon: string): Promise<boolean>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Berichttransacties {
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Berichtenopslag) => Promise<T>): Promise<T>;
}

/** De voorkeur zoals de inwoner hem ziet: met de vraag hem opnieuw in te stellen na een herstel (KG9). */
export interface VoorkeurVoorDeInwoner extends Kennisgevingvoorkeur {
  readonly opnieuwInstellen: boolean;
}

/** Een bericht in de lijst, zonder inhoud. */
export type BerichtInDeLijst = Omit<Bericht, 'persoon' | 'inhoud'>;
/**
 * Een bericht zoals de inwoner het opent: zonder het interne persoons-ID. Bij een bericht `verslag` ook of er intussen
 * een nieuwere versie is.
 */
export type BerichtVoorDeInwoner = Omit<Bericht, 'persoon'> & { readonly nieuwereVersie?: boolean };

const regel = (wie: ActorVanInwoner, handeling: string, objecttype: string, objectId: string): AuditRegel => ({
  ...wie,
  handeling,
  objecttype,
  objectId,
  doel: DOEL,
});

type Uitkomst<T> = { readonly gelukt: T } | { readonly weigering: Error };

function uit<T>(uitkomst: Uitkomst<T>): T {
  if ('gelukt' in uitkomst) return uitkomst.gelukt;
  throw uitkomst.weigering;
}

export class Berichten {
  readonly domein = 'wmo';

  constructor(
    private readonly portaal: PortaalLezer,
    private readonly transacties: Berichttransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** De persoon van de inwoner, als die het doel mag; anders undefined. Opzoeken is geen raadpleging (ADR-0025). */
  async #persoon(inwoner: Inwoner): Promise<string | undefined> {
    if (!inwoner.rollen.includes('inwoner') || !toetsDoel(inwoner.rollen, DOEL).toegestaan) return undefined;
    return this.portaal.persoonMetBsn(inwoner.gemeente, inwoner.bsn);
  }

  /** Bestaat dit bericht hier? Alleen om te weten welk domein antwoordt; geen raadpleging. */
  kent(gemeente: GemeenteId, id: string): Promise<boolean> {
    return this.transacties.binnen(gemeente, async (opslag) => (await opslag.bericht(id)) !== undefined);
  }

  async lijst(inwoner: Inwoner): Promise<BerichtInDeLijst[]> {
    const persoon = await this.#persoon(inwoner);
    if (persoon === undefined) return [];
    return this.transacties.binnen(inwoner.gemeente, async (opslag) => {
      const berichten = await opslag.berichtenVan(persoon);
      const wie = actorVanInwoner(inwoner, persoon);
      for (const b of berichten) await opslag.schrijfAudit(regel(wie, 'raadplegen', 'bericht', b.id));
      return berichten.map(({ id, melding, soort, toegankelijkOp }) => ({ id, melding, soort, toegankelijkOp }));
    });
  }

  async inzien(inwoner: Inwoner, id: string): Promise<BerichtVoorDeInwoner> {
    const persoon = await this.#persoon(inwoner);
    return uit(
      await this.transacties.binnen(inwoner.gemeente, async (opslag): Promise<Uitkomst<BerichtVoorDeInwoner>> => {
        const bericht = await opslag.bericht(id);
        const wie = actorVanInwoner(inwoner, persoon);
        if (persoon === undefined || bericht?.persoon !== persoon) {
          await opslag.schrijfAudit(regel(wie, 'raadplegen geweigerd', 'bericht', id));
          return { weigering: new MeldingNietGevonden() };
        }
        await opslag.schrijfAudit(regel(wie, 'raadplegen', 'bericht', id));
        const { id: berichtId, melding, soort, inhoud, toegankelijkOp } = bericht;
        const verslag = soort === 'verslag' ? alsVerslagbericht(inhoud) : undefined;
        if (verslag === undefined) return { gelukt: { id: berichtId, melding, soort, inhoud, toegankelijkOp } };
        const nieuwer = nieuwereVersie(verslag, await opslag.laatsteVersie(verslag.verslag));
        return { gelukt: { id: berichtId, melding, soort, inhoud, toegankelijkOp, nieuwereVersie: nieuwer } };
      }),
    );
  }

  async voorkeur(inwoner: Inwoner): Promise<VoorkeurVoorDeInwoner> {
    const persoon = await this.#persoon(inwoner);
    if (persoon === undefined) throw new MeldingNietGevonden();
    return this.transacties.binnen(inwoner.gemeente, async (opslag) => {
      await opslag.schrijfAudit(regel(actorVanInwoner(inwoner, persoon), 'raadplegen', 'kennisgeving', persoon));
      const { adres, wilKennisgeving } = (await opslag.voorkeur(persoon)) ?? GEEN_VOORKEUR;
      return { adres, wilKennisgeving, opnieuwInstellen: await opslag.moetOpnieuwInstellen(persoon) };
    });
  }

  async stelIn(
    inwoner: Inwoner,
    invoer: { readonly adres?: string | null | undefined; readonly wilKennisgeving?: boolean | undefined },
  ): Promise<VoorkeurVoorDeInwoner> {
    const persoon = await this.#persoon(inwoner);
    if (persoon === undefined) throw new MeldingNietGevonden();
    const wie = actorVanInwoner(inwoner, persoon);
    return uit(
      await metAuditBijBezet(
        () =>
          this.transacties.binnen(inwoner.gemeente, async (opslag): Promise<Uitkomst<VoorkeurVoorDeInwoner>> => {
            const toets = toetsVoorkeur(invoer);
            if (!toets.geldig) {
              await opslag.schrijfAudit(regel(wie, 'kennisgeving instellen geweigerd', 'kennisgeving', persoon));
              return { weigering: new OngeldigeInvoer(toets.fout) };
            }
            // Het tijdstip pas na de lock: een eerste voorkeur die net nog werd vastgelegd, is dan altijd ouder.
            await opslag.vergrendelVoorkeur(persoon);
            await opslag.voegVoorkeurToe(persoon, toets.voorkeur, this.nu());
            await opslag.schrijfAudit(regel(wie, 'kennisgeving instellen', 'kennisgeving', persoon));
            // De nieuwe voorkeur is nu de laatste; een markering van een herstel geldt dan niet meer (KG9).
            return { gelukt: { ...toets.voorkeur, opnieuwInstellen: await opslag.moetOpnieuwInstellen(persoon) } };
          }),
        auditInNieuweTransactie(
          this.transacties,
          inwoner.gemeente,
          regel(wie, 'kennisgeving instellen bezet', 'kennisgeving', persoon),
        ),
      ),
    );
  }
}
