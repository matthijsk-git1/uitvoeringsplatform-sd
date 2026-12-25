import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import type { Domein } from '../../autorisatie/domain/doelomschrijving.js';
import type { RolInTeam } from '../../autorisatie/domain/teamrollen.js';
import type { Beheeropslag, Beheertransacties, MedewerkerRij, TeamRij } from './poorten.js';

/** De stand van één gemeente in het geheugen. Synthetisch. */
export interface Stand {
  teams: Omit<TeamRij, 'ontvangtNieuweZaken'>[];
  /** Het ontvangende team per domein; null als het domein uit staat (AUD-017). */
  ontvangend: Record<Domein, string | null>;
  leden: { team: string; medewerker: string; rol: RolInTeam }[];
  medewerkers: Pick<MedewerkerRij, 'id' | 'naam'>[];
  /** De ID's van wie ooit inlogde (AUD-018). */
  ingelogd: string[];
  /** Per `team|medewerker` het aantal meldingen dat niet is afgerond. */
  open: Record<string, number>;
}

export const legeStand = (): Stand => ({
  teams: [],
  ontvangend: { wmo: 'standaard', jeugd: null },
  leden: [],
  medewerkers: [],
  ingelogd: [],
  open: {},
});

/**
 * Beheertransacties in het geheugen, per gemeente. Een transactie werkt op een kopie en schrijft die pas terug als het
 * werk slaagt, zoals een echte transactie. Schrijven zonder lock op het team of de medewerker gooit een fout (zoals de
 * geheugenopslag van verdelen, LES-0015). `bezet` laat elke lock `MeldingBezet` geven.
 */
export class GeheugenBeheeropslag implements Beheertransacties {
  readonly standen = new Map<GemeenteId, Stand>();
  readonly audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  readonly actoren: string[] = [];
  bezet = false;

  stand(gemeente: GemeenteId): Stand {
    let s = this.standen.get(gemeente);
    if (s === undefined) {
      s = legeStand();
      this.standen.set(gemeente, s);
    }
    return s;
  }

  async binnen<T>(gemeente: GemeenteId, actor: string, werk: (opslag: Beheeropslag) => Promise<T>): Promise<T> {
    this.actoren.push(actor);
    const s: Stand = structuredClone(this.stand(gemeente));
    const audit: AuditRegel[] = [];
    const sloten = new Set<string>();
    const eis = (slot: string) => {
      if (!sloten.has(slot)) throw new Error(`schrijven zonder lock op ${slot}`);
    };
    const vergrendel = async (slot: string) => {
      if (this.bezet) throw new MeldingBezet();
      sloten.add(slot);
    };
    const metInlog = (m: Pick<MedewerkerRij, 'id' | 'naam'>): MedewerkerRij => ({
      ...m,
      ingelogd: s.ingelogd.includes(m.id),
    });
    const alsRij = (t: Omit<TeamRij, 'ontvangtNieuweZaken'>): TeamRij => ({
      ...t,
      ontvangtNieuweZaken: s.ontvangend[t.domein] === t.id,
    });
    const opslag: Beheeropslag = {
      vergrendelTeam: (team) => vergrendel(`team:${team}`),
      vergrendelMedewerker: (m) => vergrendel(`medewerker:${m}`),
      teams: async () => s.teams.map(alsRij),
      team: async (id) => s.teams.filter((t) => t.id === id).map(alsRij)[0],
      ontvangendTeam: async (domein) => s.ontvangend[domein],
      kiesOntvangendTeam: async (domein, team) => {
        eis(`team:${team}`);
        s.ontvangend[domein] = team;
      },
      leden: async (teams) =>
        s.leden
          .filter((l) => teams.includes(l.team))
          .map((l) => ({
            ...l,
            naam: s.medewerkers.find((m) => m.id === l.medewerker)?.naam ?? null,
            ingelogd: s.ingelogd.includes(l.medewerker),
          })),
      medewerkers: async () => s.medewerkers.map(metInlog),
      medewerker: async (id) => s.medewerkers.filter((m) => m.id === id).map(metInlog)[0],
      openWerk: async (team, medewerker) => s.open[`${team}|${medewerker}`] ?? 0,
      maakTeam: async (team) => {
        eis(`team:${team.id}`);
        s.teams.push({ ...team });
      },
      hernoemTeam: async (team) => {
        eis(`team:${team.id}`);
        s.teams = s.teams.map((t) => (t.id === team.id ? { ...t, naam: team.naam } : t));
      },
      voegLidToe: async (team, medewerker, rol) => {
        eis(`team:${team}`);
        s.leden.push({ team, medewerker, rol });
      },
      beeindigLid: async (team, medewerker, rol) => {
        eis(`team:${team}`);
        s.leden = s.leden.filter((l) => !(l.team === team && l.medewerker === medewerker && l.rol === rol));
      },
      voegMedewerkerToe: async (m) => {
        eis(`medewerker:${m.id}`);
        s.medewerkers.push({ ...m });
      },
      wijzigNaam: async (m) => {
        eis(`medewerker:${m.id}`);
        s.medewerkers = s.medewerkers.map((x) => (x.id === m.id ? { ...m } : x));
      },
      schrijfAudit: async (regel) => void audit.push(regel),
    };
    const uitkomst = await werk(opslag);
    this.standen.set(gemeente, s);
    for (const regel of audit) this.audit.push({ gemeente, regel });
    return uitkomst;
  }
}
