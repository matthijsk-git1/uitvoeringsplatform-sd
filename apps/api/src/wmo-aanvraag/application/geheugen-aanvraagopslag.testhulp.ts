import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { MeldingBezet } from '../../wmo-melding/application/melding-bezet.js';
import type { NieuwAanvraagbericht } from '../../wmo-melding/application/meldingpoort.js';
import type { MeldingGegevens } from '../../wmo-melding/application/poorten.js';
import type { Voorziening } from '../domain/aanvraag.js';
import type { Aanvraagopslag, Aanvraagtransacties, OpgeslagenAanvraag } from './aanvraagopslag.js';

/**
 * De aanvraag in het geheugen, met alles-of-niets per transactie. Voor de unittests; de echte transactie, de unieke
 * sleutel en de rechten zitten in de integratietest.
 *
 * De lock op de melding (ADR-0033): `vergrendelMelding` wacht tot geen andere transactie de melding vasthoudt, en
 * houdt hem dan vast tot het einde van de eigen transactie. Wie schrijft zonder die lock, krijgt een fout. Zo valt
 * een vergeten lock op in een unittest (LES-0015).
 */
export class GeheugenAanvraagopslag implements Aanvraagtransacties {
  meldingen: (MeldingGegevens & { readonly eersteVerstrekking: string | null })[] = [];
  /** Melding naar persoon met de rol cliënt. */
  cliënten = new Map<string, string>();
  instemmingen = new Set<string>();
  voorzieningen: Voorziening[] = [
    { id: 'hulp-bij-het-huishouden', naam: 'hulp bij het huishouden' },
    { id: 'begeleiding', naam: 'begeleiding' },
  ];
  aanvragen: OpgeslagenAanvraag[] = [];
  berichten: NieuwAanvraagbericht[] = [];
  audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  /** Meldingen waarvan de lock bezet blijft: `vergrendelMelding` geeft dan `MeldingBezet`. */
  bezet = new Set<string>();
  readonly #locks = new Map<string, Promise<void>>();

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Aanvraagopslag) => Promise<T>): Promise<T> {
    const momentopname = () => ({
      aanvragen: [...this.aanvragen],
      berichten: [...this.berichten],
      audit: [...this.audit],
    });
    let kopie = momentopname();
    const vast = new Set<string>();
    let geefVrij = (): void => undefined;
    const klaar = new Promise<void>((los) => {
      geefVrij = los;
    });
    const eisLock = (melding: string): void => {
      if (!vast.has(melding)) throw new Error(`schrijven zonder lock op de melding (ADR-0033): ${melding}`);
    };

    const opslag: Aanvraagopslag = {
      vergrendelMelding: async (id) => {
        // Zoals de echte opslag na lock_timeout (ADR-0033, aanvulling 2026-11-14).
        if (this.bezet.has(id)) throw new MeldingBezet();
        if (!vast.has(id)) {
          for (let ander = this.#locks.get(id); ander !== undefined; ander = this.#locks.get(id)) await ander;
          this.#locks.set(id, klaar);
          // De lock is de eerste stap: wat hierna terug moet, begint nu.
          if (vast.size === 0) kopie = momentopname();
          vast.add(id);
        }
        return this.meldingen.find((m) => m.id === id);
      },
      cliëntVan: async (melding) => this.cliënten.get(melding),
      heeftInstemming: async (persoon) => this.instemmingen.has(persoon),
      voorziening: async (id) => this.voorzieningen.find((v) => v.id === id),
      aanvraagBij: async (melding) => this.aanvragen.find((a) => a.melding === melding),
      voegAanvraagToe: async (aanvraag) => {
        eisLock(aanvraag.melding);
        // Zoals de unieke sleutel in de database: één aanvraag per melding (PL2).
        if (this.aanvragen.some((a) => a.melding === aanvraag.melding)) {
          throw new Error('al een aanvraag bij deze melding (unique in de database)');
        }
        this.aanvragen.push(aanvraag);
      },
      voegAanvraagberichtToe: async (bericht) => {
        eisLock(bericht.melding);
        this.berichten.push(bericht);
      },
      // Een auditregel van een weigering of van `... bezet` neemt geen lock.
      schrijfAudit: async (regel) => {
        this.audit.push({ gemeente, regel });
      },
    };

    try {
      return await werk(opslag);
    } catch (fout) {
      this.aanvragen = kopie.aanvragen;
      this.berichten = kopie.berichten;
      this.audit = kopie.audit;
      throw fout;
    } finally {
      for (const melding of vast) this.#locks.delete(melding);
      geefVrij();
    }
  }
}
