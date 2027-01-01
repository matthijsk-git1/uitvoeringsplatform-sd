import { createHash } from 'node:crypto';
import type { AuditRegel } from '../../audit/audittrail.js';
import type { Inhoudsopslag } from '../../documentinhoud/application/inhoudsopslag.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { PersoonInHetKort } from '../../personen/application/personenopslag.js';
import type { Documentopslag, Documenttransacties, OpgeslagenDocument } from './documentopslag.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import type { EindeZonderBesluit, MeldingGegevens } from './poorten.js';
import type { Betrokkenheidsrol } from './zaakopslag.js';

/**
 * Documenten en hun inhoud in het geheugen, met alles-of-niets per transactie voor de database. De
 * objectopslag doet niet mee aan de transactie, net als de echte: een mislukte transactie laat een los
 * object achter. De rechten en de echte opslag zitten in de integratietest.
 *
 * De lock op de melding (ADR-0033) is een wachtrij per melding: een tweede transactie wacht tot de eerste
 * klaar is. Met `eisLock` weigert de opslag schrijven op een melding zonder die lock; zo valt een vergeten
 * lock op. Het staat standaard aan: elke schrijver neemt de lock. De rollback bij een fout zet de hele opslag terug; dat is grof, maar genoeg voor de unittests.
 */
export class GeheugenDocumentopslag implements Documenttransacties, Inhoudsopslag {
  meldingen: MeldingGegevens[] = [];
  /** Wie bij welke melding betrokken is, en als wat (cliënt of melder namens). */
  betrokkenheden: { melding: string; persoon: string; rol: Betrokkenheidsrol }[] = [];
  /** Persoon naar naam en geboortedatum (R-052). */
  personen = new Map<string, PersoonInHetKort>();
  documenten: OpgeslagenDocument[] = [];
  audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  /** Per gemeente de objecten: sleutel en versie naar inhoud. */
  objecten = new Map<string, Uint8Array>();
  /** Meldingen die zonder besluit eindigden (R-091 en R-092 van wmo-aanvraag). */
  eindes = new Map<string, EindeZonderBesluit>();
  /** Weigert schrijven op een melding zonder lock (ADR-0033). */
  eisLock = true;
  /** Meldingen waarvan de lock bezet blijft: `vergrendelMelding` geeft dan `MeldingBezet`. */
  bezet = new Set<string>();
  #volgnummer = 0;
  /** Per melding de wachtrij van locks. */
  #sloten = new Map<string, Promise<void>>();
  #vergrendeld = new Set<string>();

  /** Neemt de lock op de melding, zoals een andere transactie; geeft een functie die hem vrijgeeft. */
  async neemLock(melding: string): Promise<() => void> {
    const vorige = this.#sloten.get(melding) ?? Promise.resolve();
    let vrij = () => {};
    const deze = new Promise<void>((klaar) => {
      vrij = klaar;
    });
    const keten = vorige.then(() => deze);
    this.#sloten.set(melding, keten);
    await vorige;
    this.#vergrendeld.add(melding);
    return () => {
      this.#vergrendeld.delete(melding);
      if (this.#sloten.get(melding) === keten) this.#sloten.delete(melding);
      vrij();
    };
  }

  isVergrendeld(melding: string): boolean {
    return this.#vergrendeld.has(melding);
  }

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Documentopslag) => Promise<T>): Promise<T> {
    const kopie = { documenten: [...this.documenten], audit: [...this.audit] };
    const gehouden = new Map<string, () => void>();
    const magSchrijven = (melding: string | undefined) => {
      if (this.eisLock && (melding === undefined || !gehouden.has(melding))) {
        throw new Error('Schrijven zonder lock op de melding (ADR-0033)');
      }
    };
    const opslag: Documentopslag = {
      vergrendelMelding: async (id) => {
        // Zoals de echte opslag na lock_timeout (ADR-0033, aanvulling 2026-11-14).
        if (this.bezet.has(id)) throw new MeldingBezet();
        if (!gehouden.has(id)) gehouden.set(id, await this.neemLock(id));
      },
      haalMelding: async (id) => this.meldingen.find((m) => m.id === id),
      wieIsCliënt: async (melding) =>
        this.personen.get(
          this.betrokkenheden.find((b) => b.melding === melding && b.rol === 'cliënt')?.persoon ?? '',
        ) ?? null,
      termijnfeiten: async (id) => {
        const melding = this.meldingen.find((m) => m.id === id);
        return {
          eersteVerstrekking: melding?.eersteVerstrekking ?? null,
          aanvraagdatum: melding?.aanvraagdatum ?? null,
          signaalgrenzen: [],
        };
      },
      rollenBij: async (melding, persoon) =>
        this.betrokkenheden.filter((b) => b.melding === melding && b.persoon === persoon).map((b) => b.rol),
      eindeVan: async (melding) => this.eindes.get(melding) ?? null,
      documenten: async (melding) => this.documenten.filter((d) => d.melding === melding),
      document: async (id) => this.documenten.find((d) => d.id === id),
      documentBijInzending: async (inzending) => this.documenten.find((d) => d.inzending === inzending),
      voegDocumentToe: async (d) => {
        magSchrijven(d.melding);
        this.documenten.push({ ...d, vrijgegeven: null });
      },
      geefVrij: async (id, door, tijdstip) => {
        magSchrijven(this.documenten.find((d) => d.id === id)?.melding);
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
    } finally {
      for (const vrij of gehouden.values()) vrij();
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
