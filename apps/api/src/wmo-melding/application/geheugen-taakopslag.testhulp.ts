import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { type OpgeslagenTaak, zonderVervallenOverdracht } from '../domain/taak.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import type { MeldingGegevens } from './poorten.js';
import type { Dubbele, Taakopslag, Taaktransacties } from './taakopslag.js';

/**
 * Taken in het geheugen, met alles-of-niets per transactie, voor de unittests van een taak afhandelen. Zoals
 * `GeheugenVerslagopslag`: `vergrendelMelding` wacht tot geen andere transactie de melding vasthoudt en houdt hem
 * vast tot het einde van de eigen transactie; wie zonder die lock schrijft, krijgt een fout (ADR-0033, LES-0015). De
 * echte transactie en de rechten zitten in de integratietest.
 */
export class GeheugenTaakopslag implements Taaktransacties {
  meldingen: MeldingGegevens[] = [];
  taken: (OpgeslagenTaak & { melding: string })[] = [];
  /** Bij een taak `mogelijke dubbele persoon` de twee personen, per taak (R-006). */
  dubbelen = new Map<string, Omit<Dubbele, 'afgehandeld'>>();
  /** De reden bij een afhandeling, per taak. */
  redenen = new Map<string, string>();
  audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  /** Meldingen waarvan de lock bezet blijft: `vergrendelMelding` geeft dan `MeldingBezet`. */
  bezet = new Set<string>();
  readonly #locks = new Map<string, Promise<void>>();

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Taakopslag) => Promise<T>): Promise<T> {
    const kopie = { taken: [...this.taken], audit: [...this.audit] };
    const vast = new Set<string>();
    let geefVrij = (): void => undefined;
    const klaar = new Promise<void>((los) => {
      geefVrij = los;
    });
    const opslag: Taakopslag = {
      vergrendelMelding: async (id) => {
        if (this.bezet.has(id)) throw new MeldingBezet();
        if (!vast.has(id)) {
          for (let ander = this.#locks.get(id); ander !== undefined; ander = this.#locks.get(id)) await ander;
          this.#locks.set(id, klaar);
          vast.add(id);
        }
        return this.meldingen.find((m) => m.id === id);
      },
      taak: async (melding, taak) => {
        const gevonden = this.taken.find((t) => t.melding === melding && t.id === taak);
        return (
          gevonden && {
            id: gevonden.id,
            soort: gevonden.soort,
            correctieverzoek: gevonden.correctieverzoek,
            afgehandeld: gevonden.afgehandeld,
            vervallen: !zonderVervallenOverdracht(this.taken.filter((t) => t.melding === melding)).includes(gevonden),
          }
        );
      },
      dubbele: async (melding, taak) => {
        const gevonden = this.taken.find(
          (t) => t.melding === melding && t.id === taak && t.soort === 'mogelijke dubbele persoon',
        );
        const personen = this.dubbelen.get(taak);
        return gevonden && personen && { ...personen, afgehandeld: gevonden.afgehandeld !== null };
      },
      handelAf: async (taak, door, tijdstip, reden) => {
        const gevonden = this.taken.find((t) => t.id === taak);
        if (gevonden === undefined || !vast.has(gevonden.melding)) {
          throw new Error(`schrijven zonder lock op de melding (ADR-0033): ${taak}`);
        }
        if (gevonden.afgehandeld !== null) throw new Error('al afgehandeld (primaire sleutel in de database)');
        this.taken = this.taken.map((t) => (t.id === taak ? { ...t, afgehandeld: { door, tijdstip } } : t));
        if (reden !== undefined) this.redenen.set(taak, reden);
      },
      schrijfAudit: async (regel) => {
        this.audit.push({ gemeente, regel });
      },
    };
    try {
      return await werk(opslag);
    } catch (fout) {
      this.taken = kopie.taken;
      this.audit = kopie.audit;
      throw fout;
    } finally {
      for (const id of vast) this.#locks.delete(id);
      geefVrij();
    }
  }
}
