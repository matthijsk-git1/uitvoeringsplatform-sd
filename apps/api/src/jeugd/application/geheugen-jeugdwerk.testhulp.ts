import type { AuditRegel } from '../../audit/audittrail.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { PersoonInHetKort } from '../../personen/application/personenopslag.js';
import type { Jeugdaanvraag } from './jeugdopslag.js';
import type {
  JeugdaanvraagMetToewijzing,
  Jeugdwerkopslag,
  Jeugdwerktransacties,
  NieuweToewijzing,
} from './jeugdwerkopslag.js';

/** Een aanvraag jeugdhulp met verzonnen inhoud. */
export const jeugdaanvraag = (id: string, anders: Partial<Jeugdaanvraag> = {}): Jeugdaanvraag => ({
  id,
  team: 'jeugd',
  ontvangenOp: '2027-02-08T09:15:00.000Z',
  datumVanOntvangst: kalenderdatum('2027-02-08'),
  voorziening: 'jeugdhulp-ambulant',
  hulpvraag: 'Synthetische hulpvraag MERKWOORD',
  instemmingPortaalOp: null,
  jeugdige: 'p-kind',
  aanvrager: 'p-ouder',
  ...anders,
});

/** Het werk van Jeugd per gemeente in het geheugen: alles of niets, en schrijven zonder lock faalt (LES-0015). */
export class GeheugenJeugdwerk implements Jeugdwerktransacties {
  aanvragen: { gemeente: string; aanvraag: Jeugdaanvraag }[] = [];
  toewijzingen: NieuweToewijzing[] = [];
  oppakkingen: { aanvraag: string; nummer: number }[] = [];
  teams: { gemeente: string; id: string; naam: string; leiders: string[]; consulenten: string[] }[] = [];
  namen: Record<string, string> = {};
  personen: Record<string, PersoonInHetKort> = {};
  audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  bezet = false;

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Jeugdwerkopslag) => Promise<T>): Promise<T> {
    const kopie = {
      toewijzingen: [...this.toewijzingen],
      oppakkingen: [...this.oppakkingen],
      audit: [...this.audit],
    };
    try {
      return await werk(this.#opslag(gemeente));
    } catch (fout) {
      Object.assign(this, kopie);
      throw fout;
    }
  }

  #opslag(gemeente: GemeenteId): Jeugdwerkopslag {
    const sloten = new Set<string>();
    const vergrendel = async (slot: string) => {
      if (this.bezet) throw new MeldingBezet();
      sloten.add(slot);
    };
    const eis = (slot: string) => {
      if (!sloten.has(slot)) throw new Error(`schrijven zonder lock op ${slot}`);
    };
    const teams = this.teams.filter((t) => t.gemeente === gemeente);
    const alles = this.aanvragen
      .filter((a) => a.gemeente === gemeente)
      .map(({ aanvraag }): JeugdaanvraagMetToewijzing => {
        const laatste = this.toewijzingen
          .filter((t) => t.aanvraag === aanvraag.id)
          .sort((a, b) => b.nummer - a.nummer)[0];
        return {
          ...aanvraag,
          toewijzing: laatste
            ? {
                nummer: laatste.nummer,
                consulent: laatste.consulent,
                opgepakt: this.oppakkingen.some((o) => o.aanvraag === aanvraag.id && o.nummer === laatste.nummer),
              }
            : null,
        };
      });
    return {
      vergrendelTeam: (team) => vergrendel(`team:${team}`),
      vergrendelAanvraag: (id) => vergrendel(`aanvraag:${id}`),
      aanvraag: async (id) => alles.find((a) => a.id === id),
      aanvragenBij: async (consulent) => alles.filter((a) => a.toewijzing?.consulent === consulent),
      aanvragenInTeams: async (ids) => alles.filter((a) => ids.includes(a.team)),
      teamsGeleidDoor: async (wie) =>
        teams.filter((t) => t.leiders.includes(wie)).map(({ id, naam }) => ({ id, naam })),
      consulentenVan: async (ids) =>
        teams
          .filter((t) => ids.includes(t.id))
          .flatMap((t) => t.consulenten.map((id) => ({ team: t.id, id, naam: this.namen[id] ?? null }))),
      wieIs: async (persoon) => this.personen[persoon] ?? null,
      voegToewijzingToe: async (t) => {
        eis(`team:${alles.find((a) => a.id === t.aanvraag)?.team ?? ''}`);
        eis(`aanvraag:${t.aanvraag}`);
        this.toewijzingen.push(t);
      },
      voegOppakkingToe: async (aanvraag, nummer) => {
        eis(`aanvraag:${aanvraag}`);
        this.oppakkingen.push({ aanvraag, nummer });
      },
      schrijfAudit: async (regel) => void this.audit.push({ gemeente, regel }),
    };
  }
}
