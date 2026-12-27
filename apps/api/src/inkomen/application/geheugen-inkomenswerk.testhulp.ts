import type { AuditRegel } from '../../audit/audittrail.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { PersoonInHetKort } from '../../personen/application/personenopslag.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';
import { feitenUitHetFormulier } from '../domain/aanvraagformulier.js';
import { centen } from '../domain/centen.js';
import type { Inkomensfeit } from '../domain/inkomensfeit.js';
import type { Inkomensaanvraag, Inkomensdocument } from './inkomensopslag.js';
import type {
  AanvraagMetToewijzing,
  Inkomenswerkopslag,
  Inkomenswerktransacties,
  NieuweToewijzing,
} from './inkomenswerkopslag.js';

/** De aanvraag van V-I1 met een ander nummer; synthetisch. */
export const bijstandsaanvraag = (id: string, anders: Partial<Inkomensaanvraag> = {}): Inkomensaanvraag => ({
  id,
  zaaknummer: zaaknummerBij(id),
  team: 'inkomen',
  ontvangenOp: '2027-02-08T09:15:00.000Z',
  datumVanOntvangst: kalenderdatum('2027-02-08'),
  persoon: 'p-nora',
  buitenDeRoute: [],
  instemmingPortaalOp: null,
  ...anders,
});

export const FEITEN_VAN_NORA: readonly Inkomensfeit[] = feitenUitHetFormulier(
  {
    leefvorm: 'alleen',
    inkomensmaand: kalenderdatum('2027-01-01'),
    maandinkomen: centen(144_805),
    getoondeGrens: centen(826_500),
    vermogen: null,
  },
  kalenderdatum('2027-02-08'),
);

/** Het werk van Inkomen per gemeente in het geheugen: alles of niets, en schrijven zonder lock faalt (LES-0015). */
export class GeheugenInkomenswerk implements Inkomenswerktransacties {
  aanvragen: { gemeente: string; aanvraag: Inkomensaanvraag }[] = [];
  toewijzingen: NieuweToewijzing[] = [];
  oppakkingen: { aanvraag: string; nummer: number }[] = [];
  documenten: Inkomensdocument[] = [];
  teams: { gemeente: string; id: string; naam: string; leiders: string[]; consulenten: string[] }[] = [];
  namen: Record<string, string> = {};
  personen: Record<string, PersoonInHetKort> = {};
  /** De berichten waarover de kennisgever nog niet klaar is. */
  openBerichten: { aanvraag: string; toegankelijkOp: string }[] = [];
  audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  /** Een ander verzoek houdt een lock te lang vast. */
  bezet = false;

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Inkomenswerkopslag) => Promise<T>): Promise<T> {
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

  #opslag(gemeente: GemeenteId): Inkomenswerkopslag {
    const sloten = new Set<string>();
    const vergrendel = async (slot: string) => {
      if (this.bezet) throw new MeldingBezet();
      sloten.add(slot);
    };
    const eis = (slot: string) => {
      if (!sloten.has(slot)) throw new Error(`schrijven zonder lock op ${slot}`);
    };
    const teams = this.teams.filter((t) => t.gemeente === gemeente);
    const alles = () =>
      this.aanvragen
        .filter((a) => a.gemeente === gemeente)
        .map(({ aanvraag }): AanvraagMetToewijzing => {
          const [laatste] = this.toewijzingen
            .filter((t) => t.aanvraag === aanvraag.id)
            .sort((a, b) => b.nummer - a.nummer);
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
      vergrendelTeam: (team) => vergrendel(`team ${team}`),
      vergrendelAanvraag: vergrendel,
      aanvraag: async (id) => alles().find((a) => a.id === id),
      aanvragenBij: async (consulent) => alles().filter((a) => a.toewijzing?.consulent === consulent),
      aanvragenInTeams: async (ids) => alles().filter((a) => ids.includes(a.team)),
      teamsGeleidDoor: async (medewerker) =>
        teams.filter((t) => t.leiders.includes(medewerker)).map(({ id, naam }) => ({ id, naam })),
      consulentenVan: async (ids) =>
        teams
          .filter((t) => ids.includes(t.id))
          .flatMap((t) => t.consulenten.map((id) => ({ team: t.id, id, naam: this.namen[id] ?? null }))),
      openKennisgevingen: async (ids) =>
        this.openBerichten.flatMap(({ aanvraag, toegankelijkOp }) =>
          alles()
            .filter((a) => a.id === aanvraag && ids.includes(a.team))
            .map((a) => ({ zaak: a.id, zaaknummer: a.zaaknummer, toegankelijkOp })),
        ),
      voegToewijzingToe: async (toewijzing) => {
        eis(toewijzing.aanvraag);
        eis(`team ${alles().find((a) => a.id === toewijzing.aanvraag)?.team ?? ''}`);
        this.toewijzingen.push(toewijzing);
      },
      voegOppakkingToe: async (aanvraag, nummer) => {
        eis(aanvraag);
        this.oppakkingen.push({ aanvraag, nummer });
      },
      wieIs: async (persoon) => this.personen[persoon] ?? null,
      feiten: async () => FEITEN_VAN_NORA,
      documenten: async (aanvraag) => this.documenten.filter((d) => d.aanvraag === aanvraag),
      schrijfAudit: async (regel) => void this.audit.push({ gemeente, regel }),
    };
  }
}
