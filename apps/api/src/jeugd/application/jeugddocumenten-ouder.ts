import type { Doel } from '../../autorisatie/domain/doel.js';
import type { Documentinhoud, Inhoudsopslag } from '../../documentinhoud/application/inhoudsopslag.js';
import type { Mediatype } from '../../documentinhoud/domain/inhoud.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import type { Jeugddocumentsoort } from '../domain/document.js';
import { type Jeugddocument, JEUGDDOCUMENT } from './jeugddocument.js';
import type { Jeugdtransacties } from './jeugdopslag.js';
import { auditregelVanOuder, eisOuder, type KinderenToetsen, NietBeschikbaar } from './kinderen-toetsen.js';

// R-042 en R-039 De vrijgegeven documenten voor de ouder (docs/context/jeugd/regels.md): alleen de aanvrager, en alleen zolang de
// bron op dit moment zegt dat hij bevoegd is. De lijst en elke download toetsen dat elk apart (V-J24): wie de lijst zag, heeft
// daarmee nog geen recht op de inhoud. Elke weigering is hetzelfde antwoord als een document dat niet bestaat.

const DOEL: Doel = 'jeugd zaak volgen';

/** Zonder wie het toevoegde, en zonder iets over documenten die niet zijn vrijgegeven. */
export interface JeugddocumentVoorDeOuder {
  readonly id: string;
  readonly soort: Jeugddocumentsoort;
  readonly mediatype: Mediatype;
  readonly grootte: number;
  /** ISO-tijdstip waarop de gemeente het deelde. */
  readonly gedeeldOp: string;
}

const isVrij = (d: Jeugddocument): d is Jeugddocument & { readonly vrijgegevenOp: string } => d.vrijgegevenOp !== null;

export class JeugddocumentenVoorDeOuder {
  constructor(
    private readonly toets: KinderenToetsen,
    private readonly transacties: Jeugdtransacties,
    private readonly inhoudsopslag: Inhoudsopslag,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** Een auditregel per document. */
  async lijst(ouder: Inwoner, aanvraag: string): Promise<JeugddocumentVoorDeOuder[]> {
    eisOuder(ouder, DOEL);
    const toegang = await this.toets.voorAanvraag(ouder, aanvraag, this.nu());
    const documenten = await this.transacties.binnen(ouder.gemeente, async (opslag) => {
      await toegang.legVast(opslag);
      const regel = (handeling: string, objecttype: string, objectId: string) =>
        auditregelVanOuder(ouder, toegang.persoon, {
          handeling,
          object: { objecttype, objectId },
          doel: DOEL,
          namens: toegang.jeugdige,
        });
      if (toegang.aanvraag === undefined) {
        await opslag.schrijfAudit(regel('raadplegen geweigerd', 'jeugdaanvraag', aanvraag));
        return undefined;
      }
      const vrij = (await opslag.documenten(aanvraag)).filter(isVrij);
      for (const { id } of vrij) await opslag.schrijfAudit(regel('raadplegen', JEUGDDOCUMENT, id));
      return vrij;
    });
    if (documenten === undefined) throw new NietBeschikbaar();
    return documenten.map((d) => ({
      id: d.id,
      soort: d.soort,
      mediatype: d.mediatype,
      grootte: d.grootte,
      gedeeldOp: d.vrijgegevenOp,
    }));
  }

  /** Eerst de inhoud, dan de auditregel, dan het antwoord. */
  async haal(ouder: Inwoner, aanvraag: string, id: string): Promise<Documentinhoud> {
    eisOuder(ouder, DOEL);
    const toegang = await this.toets.voorAanvraag(ouder, aanvraag, this.nu());
    const gevonden = await this.transacties.binnen(ouder.gemeente, async (opslag) => {
      await toegang.legVast(opslag);
      const document = (await opslag.documenten(aanvraag)).find((d) => d.id === id);
      const mag = toegang.aanvraag !== undefined && document !== undefined && isVrij(document);
      const inhoud = mag
        ? await this.inhoudsopslag.haal(ouder.gemeente, {
            sleutel: document.objectsleutel,
            versie: document.objectversie,
            sha256: document.sha256,
          })
        : undefined;
      await opslag.schrijfAudit(
        auditregelVanOuder(ouder, toegang.persoon, {
          handeling: mag ? 'raadplegen' : 'raadplegen geweigerd',
          // Hoort het document niet bij de aanvraag, dan noemt de regel de aanvraag.
          object: document
            ? { objecttype: JEUGDDOCUMENT, objectId: id }
            : { objecttype: 'jeugdaanvraag', objectId: aanvraag },
          doel: DOEL,
          namens: toegang.jeugdige,
        }),
      );
      return inhoud && document && { id, mediatype: document.mediatype, inhoud };
    });
    if (gevonden === undefined) throw new NietBeschikbaar();
    return gevonden;
  }
}
