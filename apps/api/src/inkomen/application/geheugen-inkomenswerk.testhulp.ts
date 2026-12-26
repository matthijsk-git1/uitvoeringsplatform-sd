import type { AuditRegel } from '../../audit/audittrail.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { PersoonInHetKort } from '../../personen/application/personenopslag.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';
import { feitenUitHetFormulier } from '../domain/aanvraagformulier.js';
import { centen } from '../domain/centen.js';
import type { Beoordeling } from '../domain/beoordeling.js';
import type { VastgelegdFeit } from '../domain/inkomensfeit.js';
import { rij, VLIETDORP } from '../domain/parameters.testhulp.js';
import type { Parameterrij } from '../domain/parameters.js';
import type { Raadsbesluit } from '../domain/raadsbesluit.js';
import type { Inkomensaanvraag, Inkomensdocument } from './inkomensopslag.js';
import type {
  AanvraagMetToewijzing,
  BewaardeBerekening,
  EerdereMelding,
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

export const FEITEN_VAN_NORA: readonly VastgelegdFeit[] = feitenUitHetFormulier(
  {
    leefvorm: 'alleen',
    inkomensmaand: kalenderdatum('2027-01-01'),
    maandinkomen: centen(144_805),
    getoondeGrens: centen(826_500),
    vermogen: null,
  },
  kalenderdatum('2027-02-08'),
).map((feit) => ({ ...feit, herkomst: 'inwoner', vastgelegdOp: '2027-02-08T09:15:00.000Z' }));

/** Het werk van Inkomen per gemeente in het geheugen: alles of niets, en schrijven zonder lock faalt (LES-0015). */
export class GeheugenInkomenswerk implements Inkomenswerktransacties {
  aanvragen: { gemeente: string; aanvraag: Inkomensaanvraag }[] = [];
  toewijzingen: NieuweToewijzing[] = [];
  oppakkingen: { aanvraag: string; nummer: number }[] = [];
  documenten: Inkomensdocument[] = [];
  /** Per aanvraag; zonder rij gelden de feiten van Nora. */
  feiten: Record<string, readonly VastgelegdFeit[]> = {};
  raadsbesluiten: { aanvraag: string; volgnummer: number; besluit: Raadsbesluit }[] = [];
  meldingen: (EerdereMelding & { aanvraag: string; volgnummer: number })[] = [];
  beoordelingen: { aanvraag: string; versie: number; beoordeling: Beoordeling; tijdstip: string; actor: string }[] = [];
  berekeningen: (BewaardeBerekening & { aanvraag: string; actor: string })[] = [];
  /** Het beleid van Vlietdorp, met de drie maanden van R-064. */
  parameters: readonly Parameterrij[] = [...VLIETDORP, rij('aanvraagtermijn', 3)];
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
      feiten: { ...this.feiten },
      raadsbesluiten: [...this.raadsbesluiten],
      meldingen: [...this.meldingen],
      beoordelingen: [...this.beoordelingen],
      berekeningen: [...this.berekeningen],
      audit: [...this.audit],
    };
    try {
      return await werk(this.#opslag(gemeente));
    } catch (fout) {
      Object.assign(this, kopie);
      throw fout;
    }
  }

  #feitenVan(aanvraag: string): readonly VastgelegdFeit[] {
    return this.feiten[aanvraag] ?? FEITEN_VAN_NORA;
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
      feiten: async (aanvraag) => this.#feitenVan(aanvraag),
      voegFeitToe: async (v, feit) => {
        eis(v.aanvraag);
        this.feiten[v.aanvraag] = [
          ...this.#feitenVan(v.aanvraag),
          { ...feit, herkomst: v.herkomst, vastgelegdOp: v.op },
        ];
      },
      raadsbesluiten: async (aanvraag) =>
        new Map(this.raadsbesluiten.filter((r) => r.aanvraag === aanvraag).map((r) => [r.volgnummer, r.besluit])),
      voegRaadsbesluitToe: async (aanvraag, volgnummer, besluit) => {
        eis(aanvraag);
        this.raadsbesluiten.push({ aanvraag, volgnummer, besluit });
      },
      melding: async (aanvraag) => this.meldingen.filter((m) => m.aanvraag === aanvraag).at(-1),
      voegMeldingToe: async ({ aanvraag }, volgnummer, melding) => {
        eis(aanvraag);
        this.meldingen.push({ aanvraag, volgnummer, ...melding });
      },
      laatsteBeoordeling: async (aanvraag) => this.beoordelingen.filter((b) => b.aanvraag === aanvraag).at(-1),
      voegBeoordelingToe: async (vastgelegd, versie, beoordeling) => {
        eis(vastgelegd.aanvraag);
        this.beoordelingen.push({ ...vastgelegd, versie, beoordeling });
      },
      laatsteBerekening: async (aanvraag) => this.berekeningen.filter((b) => b.aanvraag === aanvraag).at(-1),
      voegBerekeningToe: async (vastgelegd, berekening) => {
        eis(vastgelegd.aanvraag);
        this.berekeningen.push({ ...vastgelegd, ...berekening });
      },
      parameters: async () => this.parameters,
      documenten: async (aanvraag) => this.documenten.filter((d) => d.aanvraag === aanvraag),
      schrijfAudit: async (regel) => void this.audit.push({ gemeente, regel }),
    };
  }
}
