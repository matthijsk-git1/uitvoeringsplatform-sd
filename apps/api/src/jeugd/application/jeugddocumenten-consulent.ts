import type { Documentinhoud, Inhoudsopslag } from '../../documentinhoud/application/inhoudsopslag.js';
import { type Mediatype, toetsInhoud } from '../../documentinhoud/domain/inhoud.js';
import { type Jeugddocumentsoort, jeugddocumentsoort } from '../domain/document.js';
import {
  BEOORDELEN,
  type EigenAanvraag,
  eigenAanvraag,
  JeugdinvoerGeweigerd,
  JeugdstandPastNiet,
  teBehandelen,
  werkAanAanvraagVanOuder,
  werkAanEigenAanvraag,
} from './eigen-aanvraag.js';
import { type Jeugddocument, JEUGDDOCUMENT } from './jeugddocument.js';
import { auditregelVanMedewerker, JeugdaanvraagNietGevonden, type Jeugdmedewerker } from './jeugdmedewerker.js';
import type { Jeugdwerkopslag, Jeugdwerktransacties } from './jeugdwerkopslag.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { jeugdzaakkopVan, type MetJeugdzaakkop } from './zaakkop.js';

// R-042 Documenten bij een aanvraag jeugdhulp, voor de jeugdconsulent (docs/context/jeugd/regels.md; ADR-0030). Dezelfde
// stappen als bij de Wmo (R-018): de inhoud gaat buiten de transactie naar de objectopslag, en de database verwijst nooit naar
// iets wat er niet is. De ouder ziet een document pas als het bewust is vrijgegeven; intrekken bestaat niet.

export interface JeugddocumentVoorDeConsulent {
  readonly id: string;
  readonly aanvraag: string;
  readonly soort: Jeugddocumentsoort;
  readonly mediatype: Mediatype;
  readonly grootte: number;
  /** ISO-tijdstip. */
  readonly toegevoegdOp: string;
  /** ISO-tijdstip, of null zolang de ouder het niet ziet. */
  readonly vrijgegevenOp: string | null;
}

/** De documenten bij een aanvraag, met het nummer waaronder de zaak bekend is (R-051 van wmo-melding). */
export interface JeugddocumentenVoorDeConsulent extends MetJeugdzaakkop {
  readonly zaaknummer: string;
  readonly documenten: readonly JeugddocumentVoorDeConsulent[];
}

export const JEUGDDOCUMENT_VELDEN = [
  'id',
  'aanvraag',
  'soort',
  'mediatype',
  'grootte',
  'toegevoegdOp',
  'vrijgegevenOp',
] as const satisfies readonly (keyof JeugddocumentVoorDeConsulent)[];

const voorDeConsulent = (d: Jeugddocument): JeugddocumentVoorDeConsulent => ({
  id: d.id,
  aanvraag: d.aanvraag,
  soort: d.soort,
  mediatype: d.mediatype,
  grootte: d.grootte,
  toegevoegdOp: d.toegevoegdOp,
  vrijgegevenOp: d.vrijgegevenOp,
});

const documentBij = async (
  opslag: Jeugdwerkopslag,
  aanvraag: string,
  id: string,
): Promise<Jeugddocument | undefined> => {
  const document = await opslag.document(id);
  return document?.aanvraag === aanvraag ? document : undefined;
};

export class JeugddocumentenBehandelen {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    private readonly inhoudsopslag: Inhoudsopslag,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    private readonly nieuwId: () => string,
  ) {}

  async voegToe(
    consulent: Jeugdmedewerker,
    aanvraag: string,
    invoer: { readonly soort: string; readonly inhoud: Uint8Array },
  ): Promise<JeugddocumentVoorDeConsulent> {
    const toegevoegdOp = this.nu();
    const { gemeente } = consulent;
    // 1. De toegang en de invoer, zonder lock. Slaagt dat, dan is er nog niets toegevoegd en dus geen auditregel.
    const { soort, mediatype } = await this.#toets(consulent, aanvraag, invoer);
    // 2. De inhoud naar de objectopslag, buiten de transactie: geen trage stap onder de lock (ADR-0033).
    const bewaard = await this.inhoudsopslag.bewaar(gemeente, invoer.inhoud, mediatype);
    // 3. De toegang opnieuw, onder de lock. Is de aanvraag intussen herverdeeld, dan blijft het object los achter (ADR-0030).
    return werkAanEigenAanvraag(this.transacties, consulent, aanvraag, 'toevoegen', async (opslag) => {
      const document: Jeugddocument = {
        id: this.nieuwId(),
        aanvraag,
        soort,
        mediatype,
        grootte: bewaard.grootte,
        sha256: bewaard.sha256,
        objectsleutel: bewaard.sleutel,
        objectversie: bewaard.versie,
        toegevoegdOp,
        vrijgegevenOp: null,
      };
      await opslag.voegDocumentToe({ ...document, actor: consulent.id });
      return { klaar: voorDeConsulent(document), object: { objecttype: JEUGDDOCUMENT, objectId: document.id } };
    });
  }

  /** De documenten bij de aanvraag, met een auditregel per document; zonder documenten één op de aanvraag, want de kop toont wie het kind is. */
  lijst(consulent: Jeugdmedewerker, aanvraag: string): Promise<JeugddocumentenVoorDeConsulent> {
    return this.#lees(consulent, aanvraag, async (opslag, eigen) => {
      const documenten = await opslag.documenten(aanvraag);
      if (documenten.length === 0) {
        await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'raadplegen', aanvraag, BEOORDELEN));
      }
      for (const { id } of documenten) await this.#geraadpleegd(opslag, consulent, id);
      return {
        zaaknummer: eigen.zaaknummer,
        zaakkop: await jeugdzaakkopVan(opslag, eigen, kalenderdatum(dagInNederland(this.nu()))),
        documenten: documenten.map(voorDeConsulent),
      };
    });
  }

  /** Eerst de inhoud, dan de auditregel: er staat geen raadpleging in de audit als er niets is geleverd. */
  haal(consulent: Jeugdmedewerker, aanvraag: string, id: string): Promise<Documentinhoud> {
    return this.#lees(consulent, aanvraag, async (opslag) => {
      const document = await documentBij(opslag, aanvraag, id);
      if (document === undefined) return undefined;
      const inhoud = await this.inhoudsopslag.haal(consulent.gemeente, {
        sleutel: document.objectsleutel,
        versie: document.objectversie,
        sha256: document.sha256,
      });
      await this.#geraadpleegd(opslag, consulent, id);
      return { id, mediatype: document.mediatype, inhoud };
    });
  }

  /** De aanvrager ziet het vanaf zijn volgende verzoek, zolang R-039 slaagt. Na een verwijzing is er geen aanvrager, en niets in het portaal (R-111). */
  geefVrij(consulent: Jeugdmedewerker, aanvraag: string, id: string): Promise<JeugddocumentVoorDeConsulent> {
    return werkAanAanvraagVanOuder(this.transacties, consulent, aanvraag, 'vrijgeven', async (opslag) => {
      const document = await documentBij(opslag, aanvraag, id);
      if (document === undefined) return { weigering: new JeugdaanvraagNietGevonden() };
      const object = { objecttype: JEUGDDOCUMENT, objectId: id };
      if (document.vrijgegevenOp !== null) return { weigering: new JeugdstandPastNiet('al vrijgegeven'), object };
      const vrijgegevenOp = this.nu();
      await opslag.geefDocumentVrij({ document: id, actor: consulent.id, tijdstip: vrijgegevenOp });
      return { klaar: voorDeConsulent({ ...document, vrijgegevenOp }), object };
    });
  }

  async #toets(
    consulent: Jeugdmedewerker,
    aanvraag: string,
    invoer: { readonly soort: string; readonly inhoud: Uint8Array },
  ): Promise<{ readonly soort: Jeugddocumentsoort; readonly mediatype: Mediatype }> {
    const soort = jeugddocumentsoort(invoer.soort);
    const inhoud = toetsInhoud(invoer.inhoud);
    const uitkomst = await this.transacties.binnen(consulent.gemeente, async (opslag) => {
      const mag = await teBehandelen(opslag, consulent, aanvraag, 'toevoegen');
      let weigering: Error | undefined;
      if ('weigering' in mag) weigering = mag.weigering;
      else if (invoer.soort === '') weigering = new JeugdinvoerGeweigerd('soort ontbreekt');
      else if (soort === undefined) weigering = new JeugdinvoerGeweigerd('onbekende soort');
      else if (!inhoud.geldig) weigering = new JeugdinvoerGeweigerd(inhoud.fout);
      if (weigering === undefined) return undefined;
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'toevoegen geweigerd', aanvraag, BEOORDELEN));
      return weigering;
    });
    if (uitkomst !== undefined) throw uitkomst;
    if (soort === undefined || !inhoud.geldig) throw new Error('niet bereikbaar: de invoer is getoetst');
    return { soort, mediatype: inhoud.mediatype };
  }

  async #lees<T>(
    consulent: Jeugdmedewerker,
    aanvraag: string,
    /** Undefined als het document niet bij de aanvraag hoort. */
    werk: (opslag: Jeugdwerkopslag, aanvraag: EigenAanvraag) => Promise<T | undefined>,
  ): Promise<T> {
    const gevonden = await this.transacties.binnen(consulent.gemeente, async (opslag) => {
      const eigen = await eigenAanvraag(opslag, consulent, aanvraag);
      const uitkomst = eigen && (await werk(opslag, eigen));
      if (uitkomst === undefined) {
        await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'raadplegen geweigerd', aanvraag, BEOORDELEN));
      }
      return uitkomst;
    });
    if (gevonden === undefined) throw new JeugdaanvraagNietGevonden();
    return gevonden;
  }

  #geraadpleegd(opslag: Jeugdwerkopslag, consulent: Jeugdmedewerker, id: string): Promise<void> {
    return opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'raadplegen', id, BEOORDELEN, JEUGDDOCUMENT));
  }
}
