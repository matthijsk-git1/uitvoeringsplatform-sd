import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Status } from '../domain/status.js';
import type { Teamrol } from '../domain/team.js';
import type { Afwezigheid, Verdeelregel } from '../domain/verdelen.js';
import type { NieuweToewijzing, NieuwSignaal, Verdeelopslag, Verdeeltransacties } from './verdeelopslag.js';

/** Een melding zoals de geheugenopslag hem bewaart. */
export interface Geheugenmelding {
  readonly id: string;
  readonly meldingsdatum: string;
  readonly team: string;
  readonly wijkcode: string | null;
  toegewezenAan: string | null;
  readonly status: Status;
}

/**
 * Verdeelopslag in het geheugen, met alles-of-niets per transactie. Voor de unittests van verdelen; de
 * echte transactie en de lock zitten in de integratietest van de adapter.
 */
export class GeheugenVerdeelopslag implements Verdeeltransacties {
  meldingen: Geheugenmelding[] = [];
  regels: (Verdeelregel & { readonly team: string })[] = [];
  teamleden: { readonly team: string; readonly medewerker: string; readonly rol: Teamrol }[] = [];
  afwezigheden: Afwezigheid[] = [];
  toewijzingen: NieuweToewijzing[] = [];
  signalen: NieuwSignaal[] = [];
  /** Verdelen maakt geen taken (GC-038); de lijst toont dat er ook geen bijkomen. */
  taken: unknown[] = [];
  audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  vergrendeld: string[] = [];

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Verdeelopslag) => Promise<T>): Promise<T> {
    const kopie = {
      meldingen: this.meldingen.map((m) => ({ ...m })),
      toewijzingen: [...this.toewijzingen],
      signalen: [...this.signalen],
      audit: [...this.audit],
    };
    const opslag: Verdeelopslag = {
      vergrendelTeam: async (team) => void this.vergrendeld.push(team),
      haalMelding: async (id) => {
        const m = this.meldingen.find((x) => x.id === id);
        return m && { id: m.id, team: m.team, wijkcode: m.wijkcode, toegewezenAan: m.toegewezenAan };
      },
      verdeelregelVan: async (team) =>
        this.regels.filter((r) => r.team === team).sort((a, b) => b.versie - a.versie)[0],
      consulentenIn: async (team) =>
        this.teamleden.filter((l) => l.team === team && l.rol === 'consulent').map((l) => l.medewerker),
      afwezighedenVan: async (medewerkers) => this.afwezigheden.filter((a) => medewerkers.includes(a.medewerker)),
      andereMeldingenIn: async (team, behalve) =>
        this.meldingen
          .filter((m) => m.team === team && m.id !== behalve)
          .map((m) => ({ toegewezenAan: m.toegewezenAan, status: m.status })),
      laatsteToewijzingen: async (consulenten) =>
        new Map(
          consulenten.map((c) => {
            const tijdstippen = this.toewijzingen.filter((t) => t.consulent === c).map((t) => t.tijdstip);
            return [c, tijdstippen.length === 0 ? null : (tijdstippen.sort().at(-1) ?? null)];
          }),
        ),
      wijsToe: async (melding, consulent) => {
        const m = this.meldingen.find((x) => x.id === melding);
        if (m) m.toegewezenAan = consulent;
      },
      voegToewijzingToe: async (toewijzing) => void this.toewijzingen.push(toewijzing),
      voegSignaalToe: async (signaal) => void this.signalen.push(signaal),
      schrijfAudit: async (regel) => void this.audit.push({ gemeente, regel }),
    };
    try {
      return await werk(opslag);
    } catch (fout) {
      Object.assign(this, kopie);
      throw fout;
    }
  }

  /** De teamleiders van een team: wie een signaal voor dat team ziet (ADR-0027). */
  teamleidersVan(team: string): string[] {
    return this.teamleden.filter((l) => l.team === team && l.rol === 'teamleider').map((l) => l.medewerker);
  }
}
