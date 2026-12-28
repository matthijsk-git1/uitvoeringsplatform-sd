import { createHash } from 'node:crypto';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { metAuditBijBezet } from '../../bezet/melding-bezet.js';
import type { Inhoudsopslag } from '../../documentinhoud/application/inhoudsopslag.js';
import { type Inhoudfout, type Mediatype, toetsInhoud } from '../../documentinhoud/domain/inhoud.js';
import { InzendingAlOntvangen } from '../../inzending/inzending.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import { type Inkomensdocumentsoort, type Stukfout, stukfout } from '../domain/document.js';
import { auditregelVanAanvrager, eisAanvrager, InkomensaanvraagNietGevonden, persoonVan } from './aanvrager.js';
import {
  type Inkomensdocument,
  type Inkomensopslag,
  type Inkomenstransacties,
  metNieuwePogingBijBotsing,
} from './inkomensopslag.js';

// R-060 en R-063 Een document bij de eigen aanvraag (docs/context/inkomen/regels.md; ADR-0030, ADR-0050). Het besluit van de Raad voor Rechtsbijstand
// kan met de aanvraag mee of later komen (V-I25), en meer dan een keer, bijvoorbeeld als de eerste foto niet leesbaar was.
// - Een ander stuk kan alleen als de consulent erom vroeg: de gemeente vraagt en bewaart niet meer dan nodig (B-020 art. 5 lid 1 onder c).
// - Na een toekenning kan een nieuw besluit van de Raad of een bewijs van teruggave, en na een ander besluit niets (R-070, V-I34). Zo'n stuk is een taak voor de
//   consulent, en een gesloten dossier gaat er vanzelf van open.
// - Alleen wie aanvroeg. Een nummer dat niet bestaat en een nummer van een ander geven hetzelfde antwoord.
// - De inhoud gaat buiten de transactie naar de bucket van Inkomen. Lukt het opslaan daarna niet, dan blijft een los object achter; dat accepteert
//   ADR-0030. De database verwijst nooit naar iets wat er niet is.
// - Dezelfde sleutel met hetzelfde bestand geeft het antwoord van de eerste keer; een ander bestand 409 (RG13, ADR-0046).
// - Het systeem bewaart geen bestandsnaam: die kan zeggen waar de rechtszaak over gaat.

const DOEL: Doel = 'bijstand aanvragen';
const HANDELING = 'toevoegen';

export interface DocumentOntvangen {
  readonly id: string;
  readonly soort: Inkomensdocumentsoort;
  /** ISO-tijdstip. */
  readonly toegevoegdOp: string;
}

/** Het bestand past niet. De tekst zegt alleen waarom. */
export class InkomensdocumentGeweigerd extends Error {
  constructor(readonly reden: Inhoudfout | Stukfout) {
    super('Dit bestand kunnen wij niet gebruiken');
    this.name = 'InkomensdocumentGeweigerd';
  }
}

type Uitkomst<T> =
  | { readonly gelukt: T }
  /** Met `document` als de regel over een eigen document gaat. */
  | { readonly weigering: Error; readonly document?: string };

const antwoord = ({ id, soort, toegevoegdOp }: Inkomensdocument): DocumentOntvangen => ({ id, soort, toegevoegdOp });

export class InkomensdocumentToevoegen {
  constructor(
    private readonly transacties: Inkomenstransacties,
    private readonly inhoudsopslag: Inhoudsopslag,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    private readonly nieuwId: () => string,
  ) {}

  async voegToe(
    inwoner: Inwoner,
    aanvraag: string,
    soort: Inkomensdocumentsoort,
    inhoud: Uint8Array,
    /** De sleutel van de inzending (ADR-0046); zonder sleutel is elk document nieuw. */
    inzending?: string,
  ): Promise<DocumentOntvangen> {
    eisAanvrager(inwoner, DOEL);
    // 1. De toegang en het bestand. Slaagt dat, dan is er nog niets toegevoegd en dus geen auditregel.
    const getoetst = await this.#in(inwoner, aanvraag, (opslag, persoon) =>
      this.#toets(opslag, inwoner, persoon, aanvraag, soort, inhoud, inzending),
    );
    if ('eerder' in getoetst) return getoetst.eerder;
    // 2. De inhoud naar de objectopslag, buiten de transactie.
    const bewaard = await this.inhoudsopslag.bewaar(inwoner.gemeente, inhoud, getoetst.mediatype);
    // 3. Vastleggen. Een gelijktijdig verzoek met dezelfde sleutel kan net eerder zijn geweest.
    return this.#in(inwoner, aanvraag, async (opslag, persoon): Promise<Uitkomst<DocumentOntvangen>> => {
      // Met dezelfde lock als vaststellen: de gemeente besluit nooit "niet behandelen" langs een stuk dat net binnenkomt (R-063).
      await opslag.vergrendelAanvraag(aanvraag);
      const eerder = await this.#eerder(opslag, inwoner, persoon, aanvraag, soort, inhoud, inzending);
      if (eerder !== undefined) return eerder;
      // Intussen kan er een besluit zijn bekendgemaakt.
      const fout = await this.#stukfout(opslag, aanvraag, soort);
      if (fout !== null) return { weigering: new InkomensdocumentGeweigerd(fout) };
      const document: Inkomensdocument = {
        id: `ID-${this.nieuwId()}`,
        aanvraag,
        soort,
        mediatype: getoetst.mediatype,
        grootte: bewaard.grootte,
        sha256: bewaard.sha256,
        objectsleutel: bewaard.sleutel,
        objectversie: bewaard.versie,
        door: persoon,
        herkomst: 'inwoner',
        // Onder de lock: het tijdstip zegt of het stuk na het besluit en na het sluiten kwam.
        toegevoegdOp: this.nu(),
      };
      await opslag.voegDocumentToe({ ...document, inzending });
      await opslag.schrijfAudit(
        auditregelVanAanvrager(inwoner, persoon, { handeling: HANDELING, doel: DOEL, document: document.id }),
      );
      return { gelukt: antwoord(document) };
    });
  }

  async #toets(
    opslag: Inkomensopslag,
    inwoner: Inwoner,
    persoon: string,
    aanvraag: string,
    soort: Inkomensdocumentsoort,
    inhoud: Uint8Array,
    inzending: string | undefined,
  ): Promise<Uitkomst<{ readonly mediatype: Mediatype } | { readonly eerder: DocumentOntvangen }>> {
    const toets = toetsInhoud(inhoud);
    if (!toets.geldig) return { weigering: new InkomensdocumentGeweigerd(toets.fout) };
    // Eerst of het er al is: dezelfde inzending krijgt ook na een besluit het antwoord van de eerste keer.
    const eerder = await this.#eerder(opslag, inwoner, persoon, aanvraag, soort, inhoud, inzending);
    if (eerder !== undefined) return 'gelukt' in eerder ? { gelukt: { eerder: eerder.gelukt } } : eerder;
    const fout = await this.#stukfout(opslag, aanvraag, soort);
    if (fout !== null) return { weigering: new InkomensdocumentGeweigerd(fout) };
    return { gelukt: { mediatype: toets.mediatype } };
  }

  async #stukfout(opslag: Inkomensopslag, aanvraag: string, soort: Inkomensdocumentsoort): Promise<Stukfout | null> {
    const [eerste] = (await opslag.bekendgemaakteBesluiten([aanvraag])).get(aanvraag) ?? [];
    const gevraagd = (await opslag.aanvullingen([aanvraag])).get(aanvraag)?.verzoek.stukken ?? [];
    return stukfout(soort, eerste === undefined ? null : eerste.kern.soort === 'toekenning', gevraagd);
  }

  /** Wat er al is met deze sleutel: hetzelfde document, een weigering, of niets. */
  async #eerder(
    opslag: Inkomensopslag,
    inwoner: Inwoner,
    persoon: string,
    aanvraag: string,
    soort: Inkomensdocumentsoort,
    inhoud: Uint8Array,
    inzending: string | undefined,
  ): Promise<Uitkomst<DocumentOntvangen> | undefined> {
    const document = inzending === undefined ? undefined : await opslag.documentBijInzending(inzending);
    if (document === undefined) return undefined;
    const weigering = new InzendingAlOntvangen();
    // De audit koppelt het document van een ander, of bij een andere aanvraag, niet aan dit verzoek.
    if (document.aanvraag !== aanvraag) return { weigering };
    if (document.soort !== soort || document.sha256 !== createHash('sha256').update(inhoud).digest('hex')) {
      return { weigering, document: document.id };
    }
    await opslag.schrijfAudit(
      auditregelVanAanvrager(inwoner, persoon, {
        handeling: `${HANDELING} herhaald`,
        doel: DOEL,
        document: document.id,
      }),
    );
    return { gelukt: antwoord(document) };
  }

  /** Voert het werk uit als de aanvraag van deze inwoner is. Elke weigering krijgt één auditregel, ook als de database bezet is. */
  async #in<T>(
    inwoner: Inwoner,
    aanvraag: string,
    werk: (opslag: Inkomensopslag, persoon: string) => Promise<Uitkomst<T>>,
  ): Promise<T> {
    const uitkomst = await metAuditBijBezet(
      () =>
        metNieuwePogingBijBotsing(this.transacties, inwoner.gemeente, async (opslag): Promise<Uitkomst<T>> => {
          const persoon = await persoonVan(opslag, inwoner);
          const gevonden = await opslag.aanvraag(aanvraag);
          const eigen = persoon !== undefined && gevonden?.persoon === persoon;
          const uit: Uitkomst<T> = eigen
            ? await werk(opslag, persoon)
            : { weigering: new InkomensaanvraagNietGevonden() };
          if ('weigering' in uit) {
            const { document } = uit;
            await opslag.schrijfAudit(
              auditregelVanAanvrager(inwoner, persoon, {
                handeling: `${HANDELING} geweigerd`,
                doel: DOEL,
                aanvraag,
                document,
              }),
            );
          }
          return uit;
        }),
      () =>
        this.transacties.binnen(inwoner.gemeente, async (opslag) =>
          opslag.schrijfAudit(
            auditregelVanAanvrager(inwoner, await persoonVan(opslag, inwoner), {
              handeling: `${HANDELING} bezet`,
              doel: DOEL,
              aanvraag,
            }),
          ),
        ),
    );
    if ('weigering' in uitkomst) throw uitkomst.weigering;
    return uitkomst.gelukt;
  }
}
