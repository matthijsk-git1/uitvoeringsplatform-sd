import { createHash } from 'node:crypto';
import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Documentopslag, Documenttransacties, Inhoudsopslag, OpgeslagenDocument } from './documentopslag.js';
import type { MeldingGegevens } from './poorten.js';

/**
 * Documenten en hun inhoud in het geheugen, met alles-of-niets per transactie voor de database. De
 * objectopslag doet niet mee aan de transactie, net als de echte: een mislukte transactie laat een los
 * object achter. De rechten en de echte opslag zitten in de integratietest.
 */
export class GeheugenDocumentopslag implements Documenttransacties, Inhoudsopslag {
  meldingen: MeldingGegevens[] = [];
  documenten: OpgeslagenDocument[] = [];
  audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  /** Per gemeente de objecten: sleutel en versie naar inhoud. */
  objecten = new Map<string, Uint8Array>();
  #volgnummer = 0;

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Documentopslag) => Promise<T>): Promise<T> {
    const kopie = { documenten: [...this.documenten], audit: [...this.audit] };
    const opslag: Documentopslag = {
      haalMelding: async (id) => this.meldingen.find((m) => m.id === id),
      documenten: async (melding) => this.documenten.filter((d) => d.melding === melding),
      document: async (id) => this.documenten.find((d) => d.id === id),
      voegDocumentToe: async (d) => void this.documenten.push({ ...d, vrijgegeven: null }),
      geefVrij: async (id, door, tijdstip) => {
        if (this.documenten.find((d) => d.id === id)?.vrijgegeven) throw new Error('al vrijgegeven (unique)');
        this.documenten = this.documenten.map((d) => (d.id === id ? { ...d, vrijgegeven: { door, tijdstip } } : d));
      },
      schrijfAudit: async (regel) => void this.audit.push({ gemeente, regel }),
    };
    try {
      return await werk(opslag);
    } catch (fout) {
      Object.assign(this, kopie);
      throw fout;
    }
  }

  async bewaar(gemeente: GemeenteId, inhoud: Uint8Array) {
    const sleutel = `obj-${++this.#volgnummer}`;
    const versie = 'v1';
    this.objecten.set(`${gemeente}/${sleutel}/${versie}`, inhoud);
    return { sleutel, versie, sha256: createHash('sha256').update(inhoud).digest('hex'), grootte: inhoud.byteLength };
  }

  async haal(gemeente: GemeenteId, o: { readonly sleutel: string; readonly versie: string; readonly sha256: string }) {
    const inhoud = this.objecten.get(`${gemeente}/${o.sleutel}/${o.versie}`);
    if (inhoud === undefined) throw new Error('geen object');
    return inhoud;
  }
}
