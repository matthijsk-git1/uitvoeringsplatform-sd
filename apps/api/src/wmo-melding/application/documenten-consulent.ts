import { createHash } from 'node:crypto';
import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import type { Documentinhoud, Inhoudsopslag } from '../../documentinhoud/application/inhoudsopslag.js';
import { type Mediatype, toetsInhoud } from '../../documentinhoud/domain/inhoud.js';
import {
  type Documentgegevens,
  type DocumentInvoer,
  type Documentsoort,
  type Herkomst,
  toetsDocument,
} from '../domain/document.js';
import { InzendingAlOntvangen } from '../../inzending/inzending.js';
import type { Documentopslag, Documenttransacties, OpgeslagenDocument } from './documentopslag.js';
import { InvoerMetReden } from './melding-herverdelen.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type CliëntVanDeZaak, cliëntOmTeTonen } from './client-van-de-zaak.js';
import { type MetZaakkop, zaakkopVan } from './zaakkop.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import { magBehandelen, type Medewerker } from './poorten.js';

// R-018 Documenten voor de consulent (docs/context/wmo-melding/regels.md; besluiten-briefing-d.md punt 7
// en 11; ADR-0030). Alleen de consulent aan wie de melding is toegewezen (T3), met doel `onderzoek`.
// - Toevoegen (GC-067): eerst de toegang en de invoer, zonder lock; dan de inhoud naar de objectopslag,
//   buiten de transactie; dan de transactie: lock op de melding, de toegang opnieuw, en het document met
//   één auditregel `toevoegen` (ADR-0033: geen trage stap onder de lock). Mislukt de transactie, dan
//   blijft hoogstens een los object over; de database verwijst nooit naar iets wat er niet is (ADR-0030).
// - Hetzelfde document nog een keer (RG13, ADR-0046), bijvoorbeeld na een 504: dezelfde sleutel, gegevens en inhoud geven het
//   document dat er al is, met een auditregel `toevoegen herhaald`; anders `409`. De eerste toets kijkt al, zodat er geen tweede
//   object in de opslag komt. Onder de lock nog een keer: de eerste poging kan toen nog bezig zijn geweest.
// - De lijst: per document een auditregel `raadplegen`, zoals de werkvoorraad per melding; de lijst
//   toont persoonsgegevens (soort, onderwerp). Boven de lijst staat van wie de zaak is (R-052): zonder documenten is
//   er daarom één auditregel, op de melding.
// - Ophalen: eerst de inhoud, met controle van het SHA-256; dan de auditregel `raadplegen`; dan het
//   antwoord. Zo staat er geen raadpleging in de audit als er niets is geleverd.
// - Vrijgeven aan de inwoner: één keer, met een auditregel `vrijgeven`; daarna 409. De lock op de melding
//   is de eerste stap; een tweede vrijgave tegelijk wacht en krijgt dan ook 409 (ADR-0033).
// Weigeren: geen toegang of een document bij een andere melding `404`; een invoerfout `422`; elke
// weigering met een auditregel. Het onderwerp en de inhoud komen nooit in een log of foutmelding.

const DOEL: Doel = 'onderzoek';

/** Al vrijgegeven; intrekken bestaat nog niet (ADR-0030, [Q]). */
export class AlVrijgegeven extends Error {
  constructor() {
    super('Het document is al vrijgegeven');
    this.name = 'AlVrijgegeven';
  }
}

/** Een document zoals de consulent het ziet, zonder inhoud. */
export interface DocumentVoorDeConsulent {
  readonly id: string;
  readonly melding: string;
  readonly soort: Documentsoort;
  readonly herkomst: Herkomst;
  readonly onderwerp: string;
  readonly mediatype: Mediatype;
  readonly grootte: number;
  readonly toegevoegdOp: string;
  /** Afgeleid uit de vrijgave (ADR-0029). */
  readonly zichtbaarVoorDeInwoner: 'ja' | 'nee';
}

interface Getoetst {
  readonly gegevens: Documentgegevens;
  readonly mediatype: Mediatype;
}

/** De documenten bij een melding, met het nummer waaronder de zaak bekend is (R-051). */
export interface DocumentenVoorDeConsulent extends MetZaakkop {
  readonly zaaknummer: string;
  /** Van wie de zaak is (R-052). */
  readonly cliënt: CliëntVanDeZaak;
  readonly documenten: readonly DocumentVoorDeConsulent[];
}

type Uitkomst<T> = { readonly gelukt: T } | { readonly weigering: Error };

/** Vaste velden van een document voor de consulent (ADR-0024 P6, aanvulling 2026-12-03); een test bewaakt ze. */
export const DOCUMENT_VELDEN = [
  'id',
  'melding',
  'soort',
  'herkomst',
  'onderwerp',
  'mediatype',
  'grootte',
  'toegevoegdOp',
  'zichtbaarVoorDeInwoner',
] as const satisfies readonly (keyof DocumentVoorDeConsulent)[];

const voorDeConsulent = (d: OpgeslagenDocument): DocumentVoorDeConsulent => ({
  id: d.id,
  melding: d.melding,
  soort: d.soort,
  herkomst: d.herkomst,
  onderwerp: d.onderwerp,
  mediatype: d.mediatype,
  grootte: d.grootte,
  toegevoegdOp: d.toegevoegdOp,
  zichtbaarVoorDeInwoner: d.vrijgegeven === null ? 'nee' : 'ja',
});

const regelVoor =
  (medewerker: Medewerker) =>
  (handeling: string, objecttype: string, objectId: string): AuditRegel => ({
    actor: medewerker.id,
    actortype: 'medewerker',
    handeling,
    objecttype,
    objectId,
    doel: DOEL,
  });

async function magHet(opslag: Documentopslag, medewerker: Medewerker, melding: string): Promise<boolean> {
  return magBehandelen(medewerker, await opslag.haalMelding(melding), DOEL);
}

/** Het document bij deze melding, als de consulent erbij mag; anders undefined. */
async function documentBij(
  opslag: Documentopslag,
  medewerker: Medewerker,
  melding: string,
  id: string,
): Promise<OpgeslagenDocument | undefined> {
  if (!(await magHet(opslag, medewerker, melding))) return undefined;
  const document = await opslag.document(id);
  return document?.melding === melding ? document : undefined;
}

function uit<T>(uitkomst: Uitkomst<T>): T {
  if ('gelukt' in uitkomst) return uitkomst.gelukt;
  throw uitkomst.weigering;
}

export class DocumentToevoegen {
  constructor(
    private readonly transacties: Documenttransacties,
    private readonly inhoudsopslag: Inhoudsopslag,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    private readonly nieuwId: () => string,
  ) {}

  async toevoegen(
    medewerker: Medewerker,
    melding: string,
    invoer: DocumentInvoer & { readonly inhoud: Uint8Array; readonly inzending?: string | undefined },
  ): Promise<DocumentVoorDeConsulent> {
    const tijdstip = this.nu();
    const regel = regelVoor(medewerker);
    const { gemeente } = medewerker;

    const weiger =
      (opslag: Documentopslag) =>
      async (weigering: Error): Promise<{ readonly weigering: Error }> => {
        await opslag.schrijfAudit(regel('toevoegen geweigerd', 'melding', melding));
        return { weigering };
      };

    /** Wat er al is met deze sleutel: hetzelfde document, een weigering, of niets. */
    const eerder = async (
      opslag: Documentopslag,
      gegevens: Documentgegevens,
    ): Promise<Uitkomst<DocumentVoorDeConsulent> | undefined> => {
      const document = invoer.inzending === undefined ? undefined : await opslag.documentBijInzending(invoer.inzending);
      if (document === undefined) return undefined;
      const weigering = new InzendingAlOntvangen();
      // De audit koppelt het document van een ander, of bij een andere melding, niet aan dit verzoek.
      if (document.melding !== melding || document.toegevoegdDoor !== medewerker.id) return weiger(opslag)(weigering);
      const zelfde =
        document.soort === gegevens.soort &&
        document.herkomst === gegevens.herkomst &&
        document.onderwerp === gegevens.onderwerp &&
        document.sha256 === createHash('sha256').update(invoer.inhoud).digest('hex');
      await opslag.schrijfAudit(regel(zelfde ? 'toevoegen herhaald' : 'toevoegen geweigerd', 'document', document.id));
      return zelfde ? { gelukt: voorDeConsulent(document) } : { weigering };
    };

    // 1. De toegang en de invoer, zonder lock.
    const getoetst = uit(
      await this.transacties.binnen(
        gemeente,
        async (opslag): Promise<Uitkomst<Getoetst | { readonly eerder: DocumentVoorDeConsulent }>> => {
          if (!(await magHet(opslag, medewerker, melding))) return weiger(opslag)(new MeldingNietGevonden());
          const gegevens = toetsDocument(invoer);
          if (!gegevens.geldig) return weiger(opslag)(new InvoerMetReden(gegevens.fout));
          const inhoud = toetsInhoud(invoer.inhoud);
          if (!inhoud.geldig) return weiger(opslag)(new InvoerMetReden(inhoud.fout));
          const al = await eerder(opslag, gegevens.gegevens);
          if (al !== undefined) return 'gelukt' in al ? { gelukt: { eerder: al.gelukt } } : al;
          return { gelukt: { gegevens: gegevens.gegevens, mediatype: inhoud.mediatype } };
        },
      ),
    );
    if ('eerder' in getoetst) return getoetst.eerder;

    // 2. De inhoud naar de objectopslag, buiten de transactie en dus buiten de lock (ADR-0033).
    const bewaard = await this.inhoudsopslag.bewaar(gemeente, invoer.inhoud, getoetst.mediatype);

    // 3. Lock op de melding, de toegang opnieuw, en opslaan. Bij een lock_timeout een auditregel in een nieuwe
    // transactie (ADR-0033, aanvulling 2026-11-14); ook dan blijft het object los in de bucket.
    const bezet = auditInNieuweTransactie(this.transacties, gemeente, regel('toevoegen bezet', 'melding', melding));
    return uit(
      await metAuditBijBezet(
        () =>
          this.transacties.binnen(gemeente, async (opslag): Promise<Uitkomst<DocumentVoorDeConsulent>> => {
            await opslag.vergrendelMelding(melding);
            // Intussen herverdeeld: 404. Het object blijft los in de bucket; dat accepteert ADR-0030.
            if (!(await magHet(opslag, medewerker, melding))) return weiger(opslag)(new MeldingNietGevonden());
            const al = await eerder(opslag, getoetst.gegevens);
            if (al !== undefined) return al;
            const document = {
              id: this.nieuwId(),
              melding,
              ...getoetst.gegevens,
              mediatype: getoetst.mediatype,
              grootte: bewaard.grootte,
              sha256: bewaard.sha256,
              objectsleutel: bewaard.sleutel,
              objectversie: bewaard.versie,
              toegevoegdDoor: medewerker.id,
              toegevoegdOp: tijdstip,
              inzending: invoer.inzending,
            };
            await opslag.voegDocumentToe(document);
            await opslag.schrijfAudit(regel('toevoegen', 'document', document.id));
            return { gelukt: voorDeConsulent({ ...document, vrijgegeven: null }) };
          }),
        bezet,
      ),
    );
  }
}

export class DocumentenBekijken {
  constructor(
    private readonly transacties: Documenttransacties,
    private readonly inhoudsopslag: Inhoudsopslag,
    private readonly vandaag: () => Kalenderdatum,
  ) {}

  async lijst(
    medewerker: Medewerker,
    melding: string,
    peildatum: Kalenderdatum = this.vandaag(),
  ): Promise<DocumentenVoorDeConsulent> {
    const regel = regelVoor(medewerker);
    return uit(
      await this.transacties.binnen(
        medewerker.gemeente,
        async (opslag): Promise<Uitkomst<DocumentenVoorDeConsulent>> => {
          const gegevens = await opslag.haalMelding(melding);
          if (!magBehandelen(medewerker, gegevens, DOEL)) {
            await opslag.schrijfAudit(regel('raadplegen geweigerd', 'melding', melding));
            return { weigering: new MeldingNietGevonden() };
          }
          const documenten = await opslag.documenten(melding);
          if (documenten.length === 0) await opslag.schrijfAudit(regel('raadplegen', 'melding', melding));
          for (const d of documenten) await opslag.schrijfAudit(regel('raadplegen', 'document', d.id));
          return {
            gelukt: {
              zaaknummer: gegevens.zaaknummer,
              cliënt: cliëntOmTeTonen(await opslag.wieIsCliënt(melding)),
              zaakkop: zaakkopVan(gegevens, await opslag.termijnfeiten(melding), peildatum),
              documenten: documenten.map(voorDeConsulent),
            },
          };
        },
      ),
    );
  }

  async ophalen(medewerker: Medewerker, melding: string, id: string): Promise<Documentinhoud> {
    const regel = regelVoor(medewerker);
    return uit(
      await this.transacties.binnen(medewerker.gemeente, async (opslag): Promise<Uitkomst<Documentinhoud>> => {
        const document = await documentBij(opslag, medewerker, melding, id);
        if (document === undefined) {
          await opslag.schrijfAudit(regel('raadplegen geweigerd', 'melding', melding));
          return { weigering: new MeldingNietGevonden() };
        }
        const inhoud = await this.inhoudsopslag.haal(medewerker.gemeente, {
          sleutel: document.objectsleutel,
          versie: document.objectversie,
          sha256: document.sha256,
        });
        await opslag.schrijfAudit(regel('raadplegen', 'document', document.id));
        return { gelukt: { id: document.id, mediatype: document.mediatype, inhoud } };
      }),
    );
  }
}

export class DocumentVrijgeven {
  constructor(
    private readonly transacties: Documenttransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  async vrijgeven(medewerker: Medewerker, melding: string, id: string): Promise<DocumentVoorDeConsulent> {
    const tijdstip = this.nu();
    const regel = regelVoor(medewerker);
    // ADR-0033, aanvulling 2026-11-14: bij een lock_timeout een auditregel in een nieuwe transactie.
    const bezet = auditInNieuweTransactie(
      this.transacties,
      medewerker.gemeente,
      regel('vrijgeven bezet', 'melding', melding),
    );
    return uit(
      await metAuditBijBezet(
        () =>
          this.transacties.binnen(medewerker.gemeente, async (opslag): Promise<Uitkomst<DocumentVoorDeConsulent>> => {
            // Eerst de lock; daarna leest READ COMMITTED de verse toewijzing en vrijgave (ADR-0033).
            await opslag.vergrendelMelding(melding);
            const document = await documentBij(opslag, medewerker, melding, id);
            if (document === undefined) {
              await opslag.schrijfAudit(regel('vrijgeven geweigerd', 'melding', melding));
              return { weigering: new MeldingNietGevonden() };
            }
            if (document.vrijgegeven !== null) {
              await opslag.schrijfAudit(regel('vrijgeven geweigerd', 'document', document.id));
              return { weigering: new AlVrijgegeven() };
            }
            await opslag.geefVrij(document.id, medewerker.id, tijdstip);
            await opslag.schrijfAudit(regel('vrijgeven', 'document', document.id));
            return { gelukt: voorDeConsulent({ ...document, vrijgegeven: { door: medewerker.id, tijdstip } }) };
          }),
        bezet,
      ),
    );
  }
}
