import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Onderwerp } from '../domain/verslag.js';
import type { MeldingGegevens } from './poorten.js';
import type {
  GegevenReactie,
  OpgeslagenConcept,
  PortaalVerslagLezer,
  Versie,
  Verslagopslag,
  Verslagtransacties,
  VerstrekteVersie,
} from './verslagopslag.js';

/**
 * Het verslag in het geheugen, met alles-of-niets per transactie. Voor de unittests van het verslag; de
 * echte transactie en de rechten (een verstrekte versie niet wijzigen) zitten in de integratietest.
 */
export class GeheugenVerslagopslag implements Verslagtransacties, PortaalVerslagLezer {
  meldingen: MeldingGegevens[] = [];
  /** Melding naar persoon met de rol cliënt. */
  cliënten = new Map<string, string>();
  instemmingen = new Set<string>();
  verslagen = new Map<string, string>();
  concepten = new Map<string, OpgeslagenConcept>();
  versies = new Map<string, VerstrekteVersie[]>();
  /** Per verslag en versie de reacties, in volgorde; de laatste telt. */
  reacties: { verslag: string; versie: number; persoon: string; reactie: GegevenReactie }[] = [];
  audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Verslagopslag) => Promise<T>): Promise<T> {
    const kopie = {
      verslagen: new Map(this.verslagen),
      concepten: new Map(this.concepten),
      versies: new Map([...this.versies].map(([k, v]) => [k, [...v]])),
      reacties: [...this.reacties],
      audit: [...this.audit],
    };
    const opslag: Verslagopslag = {
      haalMelding: async (id) => this.meldingen.find((m) => m.id === id),
      verslagVan: async (melding) => this.verslagen.get(melding),
      maakVerslag: async (nieuwId, melding) => {
        if (!this.verslagen.has(melding)) this.verslagen.set(melding, nieuwId);
        return this.verslagen.get(melding) ?? nieuwId;
      },
      concept: async (verslag) => this.concepten.get(verslag),
      bewaarConcept: async (verslag, bijgewerkt, bijgewerktDoor, onderwerpen) =>
        void this.concepten.set(verslag, { verslag, bijgewerkt, bijgewerktDoor, onderwerpen }),
      versies: async (verslag) =>
        (this.versies.get(verslag) ?? []).map(({ versie, verstrektOp, verstrektAan }) => ({
          versie,
          verstrektOp,
          verstrektAan,
        })),
      cliëntVan: async (melding) => this.cliënten.get(melding),
      laatsteReactie: async (verslag, versie) =>
        this.reacties.filter((r) => r.verslag === verslag && r.versie === versie).at(-1)?.reactie,
      voegReactieToe: async (verslag, versie, persoon, reactie) =>
        void this.reacties.push({ verslag, versie, persoon, reactie }),
      heeftInstemming: async (persoon) => this.instemmingen.has(persoon),
      voegVersieToe: async (verslag: string, versie: Versie, _door: string, onderwerpen: readonly Onderwerp[]) =>
        void this.versies.set(verslag, [...(this.versies.get(verslag) ?? []), { ...versie, onderwerpen }]),
      schrijfAudit: async (regel) => void this.audit.push({ gemeente, regel }),
    };
    try {
      return await werk(opslag);
    } catch (fout) {
      Object.assign(this, kopie);
      throw fout;
    }
  }

  async laatsteVersie(_gemeente: GemeenteId, melding: string) {
    const verslag = this.verslagen.get(melding);
    if (verslag === undefined) return undefined;
    return { verslag, versie: (this.versies.get(verslag) ?? []).at(-1) };
  }

  async laatsteReactieOp(_gemeente: GemeenteId, verslag: string, versie: number) {
    return this.reacties.filter((r) => r.verslag === verslag && r.versie === versie).at(-1)?.reactie;
  }

  /** Een concept met deze onderwerpen klaarzetten, zoals de consulent het opsloeg. */
  zetConcept(melding: string, verslag: string, onderwerpen: readonly Onderwerp[], door = 'C-15'): void {
    this.verslagen.set(melding, verslag);
    this.concepten.set(verslag, { verslag, bijgewerkt: '2026-10-19T12:00:00.000Z', bijgewerktDoor: door, onderwerpen });
  }
}
