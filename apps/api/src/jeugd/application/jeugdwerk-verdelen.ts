import { wachtOpStukken } from '../../afwijzen/domain/aanvulling.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { type Teamoverdrachtfout, toetsTeamoverdracht } from '../../herverdeling/domain/ander-team.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { zakenZonderEmail } from '../../kennisgeving/domain/kennisgeving.js';
import { opId, opNaamDanId } from '../../volgorde.js';
import { type Zaakverwijzing, zaakverwijzingen } from '../../zaakverwijzing.js';
import { geldendeAanvulling } from '../domain/aanvulvraag.js';
import {
  type Jeugdstand,
  opBeslisdatum,
  type Overdraagfout,
  standVan,
  toetsOverdracht,
  toetsToewijzing,
  type Toewijsfout,
} from '../domain/toewijzen.js';
import { type LopendeTermijn, lopendeTermijn } from '../domain/termijnstatus.js';
import type { WachtOp } from '../domain/wacht-op.js';
import { type Beslissing, beslissingVoor } from './beslissing.js';
import {
  auditregelVanMedewerker,
  GeenJeugdrol,
  heeftDoel,
  JeugdaanvraagNietGevonden,
  type Jeugdmedewerker,
} from './jeugdmedewerker.js';
import { JeugdstandPastNiet } from './eigen-aanvraag.js';
import { isAfgedaan, zonderAfgedane } from './jeugddossier.js';
import { wachtOpBij } from './jeugdzaken-behandelen.js';
import type { JeugdaanvraagMetToewijzing, Jeugdweg, Jeugdwerkopslag, Jeugdwerktransacties } from './jeugdwerkopslag.js';

// R-041 Verdelen (docs/context/jeugd/regels.md): de jeugdteamleider ziet van de aanvragen van het eigen team vaste velden
// zonder de inhoud, en wijst toe. In één transactie met een lock op het team en op de aanvraag.
// - Geen jeugdteamleider van dit team, de aanvraag bestaat niet, of `naar` is geen jeugdconsulent van het team: 404.
// - De aanvraag ligt niet meer bij wie de teamleider zag (`van`): 409 `toewijzing veranderd`, zoals bij de Wmo.
// - De invoer klopt niet: 422 met de reden. Elke weigering met één auditregel.
// Een aanvraag kan met een reden naar een ander Jeugdteam (AUD-017; ADR-0035, aanvulling 2026-12-25). Ze heeft daarna geen consulent, en
// de toegang volgt uit het team en de toewijzing: de oude consulent en teamleider kunnen er niet meer bij. De teamleider van het andere
// team wijst haar toe, zonder reden, want er is niemand van wie ze weggaat.
// Het werk van een consulent kan ook in één keer naar een ander in hetzelfde team, zoals bij de Wmo (R-010, C-R06; AUD-069): elke aanvraag
// die nog niet is afgedaan, alles of niets, met per aanvraag een toewijzing en een auditregel. Vanzelf teruggaan doet het niet.

const DOEL: Doel = 'jeugd werk verdelen';
const ROL = 'jeugdteamleider';
const NAAR_TEAM = 'aan ander team overdragen';
const OVERDRAGEN = 'overdragen';

/** Een invoerfout: 422 met een vaste reden, zonder gegevens van de aanvraag. */
export class ToewijzenGeweigerd extends Error {
  constructor(readonly reden: Toewijsfout | Teamoverdrachtfout | Overdraagfout) {
    super(`Ongeldige invoer: ${reden}`);
    this.name = 'ToewijzenGeweigerd';
  }
}

/** De aanvraag ligt intussen bij een ander dan het verzoek noemde: 409, er is niets gewijzigd. */
export class JeugdtoewijzingVeranderd extends Error {
  readonly reden = 'toewijzing veranderd';

  constructor() {
    super('De aanvraag is intussen aan een ander toegewezen');
    this.name = 'JeugdtoewijzingVeranderd';
  }
}

export interface JeugdteamRegel {
  readonly id: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  /** Hoe de zaak begon (R-111). */
  readonly weg: Jeugdweg;
  readonly datumVanOntvangst: Kalenderdatum;
  readonly beslissing: Beslissing;
  /** Hoe dringend het besluit is (R-038); null als er geen beslistermijn loopt. */
  readonly termijn: LopendeTermijn | null;
  readonly stand: Jeugdstand;
  /** Is het besluit bekendgemaakt (R-043)? Dan loopt er geen beslistermijn meer. */
  readonly bekendgemaakt: boolean;
  /** Intern ID van de jeugdconsulent, of null. */
  readonly consulent: string | null;
  /** Wie nu aan zet is (AUD-065); zegt niets over de inhoud van de zaak. */
  readonly wachtOp: WachtOp;
}

export interface JeugdteamMetWerk {
  readonly id: string;
  readonly naam: string;
  readonly consulenten: readonly { readonly id: string; readonly naam: string | null }[];
  readonly aanvragen: readonly JeugdteamRegel[];
  /**
   * Alleen het ID en het zaaknummer van de aanvragen waarbij de e-mail over een bericht 48 uur na het bericht nog niet weg is (R-037, AUD-045), het
   * oudste bericht eerst. Nooit het adres of het bericht.
   */
  readonly emailNietVerstuurd: readonly Zaakverwijzing[];
  /** De andere Jeugdteams met een jeugdteamleider: daar kan een aanvraag van dit team heen (AUD-017). Alleen het ID en de naam. */
  readonly andereTeams: readonly { readonly id: string; readonly naam: string }[];
}

/** Een eigen Jeugdteam met de consulenten op naam, zonder de aanvragen: voor de keuzelijst bij werk overdragen. */
export type EigenJeugdteam = Pick<JeugdteamMetWerk, 'id' | 'naam' | 'consulenten'>;

/** Vaste velden zonder de inhoud (R-041), met hoe de zaak begon (R-111): geen kind, ouder, voorziening of hulpvraag. Een test bewaakt ze. */
export const JEUGDTEAM_VELDEN = {
  team: ['id', 'naam', 'consulenten', 'aanvragen', 'emailNietVerstuurd', 'andereTeams'],
  aanvraag: [
    'id',
    'zaaknummer',
    'weg',
    'datumVanOntvangst',
    'beslissing',
    'termijn',
    'stand',
    'bekendgemaakt',
    'consulent',
    'wachtOp',
  ],
} as const satisfies {
  readonly team: readonly (keyof JeugdteamMetWerk)[];
  readonly aanvraag: readonly (keyof JeugdteamRegel)[];
};

export interface Toewijsverzoek {
  /** Bij wie de aanvraag lag toen de teamleider de lijst zag, of null. */
  readonly van: string | null;
  readonly naar: string;
  readonly reden?: string | undefined;
  readonly toelichting?: string | undefined;
}

export interface Teamverzoek {
  /** Bij wie de aanvraag lag toen de teamleider de lijst zag, of null. */
  readonly van: string | null;
  /** Het ID van het andere Jeugdteam. */
  readonly naar: string;
  readonly reden?: string | undefined;
  readonly toelichting?: string | undefined;
}

export interface Overdraagverzoek {
  readonly van?: string | undefined;
  readonly naar?: string | undefined;
  readonly reden?: string | undefined;
  readonly toelichting?: string | undefined;
}

export interface JeugdwerkOvergedragen {
  readonly team: string;
  readonly consulent: string;
  /** De overgedragen aanvragen, op volgorde van zaaknummer. */
  readonly aanvragen: readonly Zaakverwijzing[];
}

export interface JeugdaanvraagNaarTeam {
  readonly id: string;
  readonly team: string;
}

export interface JeugdaanvraagToegewezen {
  readonly id: string;
  readonly consulent: string;
}

type Uitkomst<T> = { readonly klaar: T } | { readonly weigering: Error };

/** Wat er na de rol, het team en de locks nog te doen is met een aanvraag die de teamleider mag verdelen. */
interface Verdeelwerk {
  readonly opslag: Jeugdwerkopslag;
  readonly aanvraag: JeugdaanvraagMetToewijzing;
  readonly weiger: (weigering: Error) => Promise<{ readonly weigering: Error }>;
}

const isHeropenbaar = (a: JeugdaanvraagMetToewijzing): boolean => a.geslotenZonderBesluit !== null;

export class JeugdwerkVerdelen {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** De eigen Jeugdteams met hun consulenten en aanvragen; een auditregel per team en per aanvraag. */
  async teams(teamleider: Jeugdmedewerker): Promise<JeugdteamMetWerk[]> {
    if (!heeftDoel(teamleider, ROL, DOEL)) throw new GeenJeugdrol();
    return this.transacties.binnen(teamleider.gemeente, async (opslag) => {
      const vandaag = kalenderdatum(dagInNederland(this.nu()));
      const teams = [...(await opslag.teamsGeleidDoor(teamleider.id))].sort(opNaamDanId);
      const ids = teams.map((t) => t.id);
      const consulenten = [...(await opslag.consulentenVan(ids))].sort(opNaamDanId);
      const alle = await opslag.aanvragenInTeams(ids);
      const teamVan = new Map(alle.map((a) => [a.id, a.team]));
      const bestemmingen = [...(await opslag.teamsMetTeamleider())].sort(opNaamDanId);
      const zonderEmail = zakenZonderEmail(await opslag.openKennisgevingen(ids), this.nu());
      const aanvragen = await zonderAfgedane(opslag, alle);
      const bekendgemaakt = await opslag.bekendgemaakt(aanvragen.map((a) => a.id));
      // Alleen wat bij een ander of bij de ouder kan liggen, hoeft helemaal te worden gelezen; de rest wacht op de consulent of op de teamleider zelf.
      const kandidaten = await opslag.misschienBijEenAnder(
        aanvragen.filter((a) => a.toewijzing?.opgepakt && a.geslotenOp === null).map((a) => a.id),
      );
      const bijDeOuder = (a: JeugdaanvraagMetToewijzing) =>
        a.toewijzing?.opgepakt === true && wachtOpStukken(geldendeAanvulling(a.aanvulling), vandaag)?.einde === null;
      const anderen = new Map<string, WachtOp>();
      for (const a of aanvragen)
        if (kandidaten.has(a.id) || bijDeOuder(a)) anderen.set(a.id, await wachtOpBij(opslag, a, vandaag));
      const grenzen = await opslag.signaalgrenzen();
      const uit = teams.map((team): JeugdteamMetWerk => ({
        id: team.id,
        naam: team.naam,
        consulenten: consulenten.filter((c) => c.team === team.id).map(({ id, naam }) => ({ id, naam })),
        aanvragen: aanvragen
          .filter((a) => a.team === team.id)
          .map((a) => {
            const beslissing = beslissingVoor(a, vandaag);
            const loopt = !bekendgemaakt.has(a.id) && a.geslotenOp === null;
            return {
              id: a.id,
              zaaknummer: a.zaaknummer,
              weg: a.weg,
              datumVanOntvangst: a.datumVanOntvangst,
              beslissing,
              termijn: lopendeTermijn({ ...beslissing, loopt }, vandaag, grenzen),
              stand: standVan(a.toewijzing, a.geslotenOp),
              bekendgemaakt: bekendgemaakt.has(a.id),
              consulent: a.toewijzing?.consulent ?? null,
              wachtOp: anderen.get(a.id) ?? (a.toewijzing === null ? 'teamleider' : 'consulent'),
            };
          })
          .sort((a, b) => Number(a.bekendgemaakt) - Number(b.bekendgemaakt) || opBeslisdatum(a, b)),
        emailNietVerstuurd: zonderEmail.filter((zaak) => teamVan.get(zaak.id) === team.id),
        andereTeams: bestemmingen.filter((b) => b.id !== team.id).map(({ id, naam }) => ({ id, naam })),
      }));
      for (const team of uit) {
        await opslag.schrijfAudit(auditregelVanMedewerker(teamleider, 'raadplegen', team.id, DOEL, 'team'));
        for (const id of new Set([...team.aanvragen, ...team.emailNietVerstuurd].map((zaak) => zaak.id))) {
          await opslag.schrijfAudit(auditregelVanMedewerker(teamleider, 'raadplegen', id, DOEL));
        }
      }
      return uit;
    });
  }

  /** De eigen Jeugdteams met de consulenten op naam; een auditregel per team, zoals `GET /mijn-teams` van de Wmo (ADR-0034). */
  async eigenTeams(teamleider: Jeugdmedewerker): Promise<EigenJeugdteam[]> {
    if (!heeftDoel(teamleider, ROL, DOEL)) throw new GeenJeugdrol();
    return this.transacties.binnen(teamleider.gemeente, async (opslag) => {
      const teams = [...(await opslag.teamsGeleidDoor(teamleider.id))].sort(opNaamDanId);
      const consulenten = [...(await opslag.consulentenVan(teams.map((t) => t.id)))].sort(opNaamDanId);
      for (const team of teams) {
        await opslag.schrijfAudit(auditregelVanMedewerker(teamleider, 'raadplegen', team.id, DOEL, 'team'));
      }
      return teams.map(({ id, naam }) => ({
        id,
        naam,
        consulenten: consulenten.filter((c) => c.team === id).map((c) => ({ id: c.id, naam: c.naam })),
      }));
    });
  }

  /**
   * Het werk van een consulent in één keer naar een ander in hetzelfde team (R-041, AUD-069). Geen jeugdteamleider van dit team, of `naar`
   * is er geen jeugdconsulent: 404. Een weigering geeft één auditregel op het team, want er is nog geen aanvraag gekozen.
   */
  async draagOver(
    teamleider: Jeugdmedewerker,
    team: string,
    verzoek: Overdraagverzoek,
  ): Promise<JeugdwerkOvergedragen> {
    const regel = (wat: string) => auditregelVanMedewerker(teamleider, wat, team, DOEL, 'team');
    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(teamleider.gemeente, async (opslag): Promise<Uitkomst<JeugdwerkOvergedragen>> => {
          const weiger = async (weigering: Error) => {
            await opslag.schrijfAudit(regel(`${OVERDRAGEN} geweigerd`));
            return { weigering };
          };
          if (!heeftDoel(teamleider, ROL, DOEL)) return weiger(new JeugdaanvraagNietGevonden());
          await opslag.vergrendelTeam(team);
          if (!(await opslag.teamsGeleidDoor(teamleider.id)).some((t) => t.id === team)) {
            return weiger(new JeugdaanvraagNietGevonden());
          }
          const toets = toetsOverdracht(verzoek);
          if (!toets.geldig) return weiger(new ToewijzenGeweigerd(toets.fout));
          if (!(await opslag.consulentenVan([team])).some((c) => c.id === toets.naar)) {
            return weiger(new JeugdaanvraagNietGevonden());
          }
          const aanvragen = await this.#draagAllesOver(opslag, teamleider, team, toets);
          return { klaar: { team, consulent: toets.naar, aanvragen } };
        }),
      auditInNieuweTransactie(this.transacties, teamleider.gemeente, regel(`${OVERDRAGEN} bezet`)),
    );
    if ('weigering' in uitkomst) throw uitkomst.weigering;
    return uitkomst.klaar;
  }

  async #draagAllesOver(
    opslag: Jeugdwerkopslag,
    teamleider: Jeugdmedewerker,
    team: string,
    { van, naar, reden, toelichting }: Extract<ReturnType<typeof toetsOverdracht>, { geldig: true }>,
  ): Promise<Zaakverwijzing[]> {
    const vanConsulent = (a: JeugdaanvraagMetToewijzing) => a.team === team && a.toewijzing?.consulent === van;
    // Altijd in dezelfde volgorde, zodat twee opdrachten niet op elkaar blijven wachten.
    const bijConsulent = (await opslag.aanvragenInTeams([team])).filter(vanConsulent);
    const metWerk = await zonderAfgedane(opslag, bijConsulent);
    // Een zaak die zonder besluit dicht is, gaat mee: alleen wie haar heeft, kan haar heropenen (R-096).
    const ids = bijConsulent.filter((a) => isHeropenbaar(a) || metWerk.includes(a)).map((a) => a.id);
    const overgedragen: JeugdaanvraagMetToewijzing[] = [];
    for (const id of ids.sort(opId)) {
      await opslag.vergrendelAanvraag(id);
      // Opnieuw lezen: de consulent kan het dossier net hebben gesloten. Wie haar heeft, kan niet veranderen: het team is vergrendeld.
      const aanvraag = await opslag.aanvraag(id);
      if (aanvraag === undefined || !vanConsulent(aanvraag)) continue;
      if (!isHeropenbaar(aanvraag) && (await isAfgedaan(opslag, aanvraag))) continue;
      await opslag.voegToewijzingToe({
        aanvraag: id,
        nummer: await opslag.volgendNummer(id),
        consulent: naar,
        reden,
        toelichting,
        actor: teamleider.id,
        tijdstip: this.nu(),
      });
      await opslag.schrijfAudit(auditregelVanMedewerker(teamleider, OVERDRAGEN, id, DOEL));
      overgedragen.push(aanvraag);
    }
    return zaakverwijzingen(overgedragen);
  }

  async wijsToe(teamleider: Jeugdmedewerker, id: string, verzoek: Toewijsverzoek): Promise<JeugdaanvraagToegewezen> {
    return this.#verdeel(teamleider, id, verzoek.van, 'toewijzen', async ({ opslag, aanvraag, weiger }) => {
      const huidig = aanvraag.toewijzing?.consulent ?? null;
      const toets = toetsToewijzing(huidig, verzoek);
      if (!toets.geldig) return weiger(new ToewijzenGeweigerd(toets.fout));
      if (!(await opslag.consulentenVan([aanvraag.team])).some((c) => c.id === verzoek.naar)) {
        return weiger(new JeugdaanvraagNietGevonden());
      }
      await opslag.voegToewijzingToe({
        aanvraag: id,
        nummer: await opslag.volgendNummer(id),
        consulent: verzoek.naar,
        reden: toets.reden,
        toelichting: toets.toelichting,
        actor: teamleider.id,
        tijdstip: this.nu(),
      });
      await opslag.schrijfAudit(
        auditregelVanMedewerker(teamleider, huidig === null ? 'toewijzen' : 'herverdelen', id, DOEL),
      );
      return { klaar: { id, consulent: verzoek.naar } };
    });
  }

  /** Naar een ander Jeugdteam, met een reden (AUD-017). Daarna heeft de aanvraag geen consulent. */
  async naarAnderTeam(teamleider: Jeugdmedewerker, id: string, verzoek: Teamverzoek): Promise<JeugdaanvraagNaarTeam> {
    return this.#verdeel(teamleider, id, verzoek.van, NAAR_TEAM, async ({ opslag, aanvraag, weiger }) => {
      if (verzoek.naar === '') return weiger(new ToewijzenGeweigerd('team ontbreekt'));
      const team = await opslag.jeugdteam(verzoek.naar);
      if (team === undefined) return weiger(new JeugdaanvraagNietGevonden());
      const toets = toetsTeamoverdracht(aanvraag.team, team, verzoek);
      if (!toets.geldig) return weiger(new ToewijzenGeweigerd(toets.fout));
      await opslag.naarTeam({
        aanvraag: id,
        nummer: await opslag.volgendNummer(id),
        vanTeam: aanvraag.team,
        naarTeam: team.id,
        reden: toets.reden,
        toelichting: toets.toelichting,
        actor: teamleider.id,
        tijdstip: this.nu(),
      });
      await opslag.schrijfAudit(auditregelVanMedewerker(teamleider, NAAR_TEAM, id, DOEL));
      return { klaar: { id, team: team.id } };
    });
  }

  /**
   * De rol, het team, de locks en of de aanvraag nog ligt zoals de teamleider haar zag; daarna het werk. Een weigering geeft één
   * auditregel `<handeling> geweigerd`, een lock die te lang wacht `<handeling> bezet` (ADR-0033).
   */
  async #verdeel<T>(
    teamleider: Jeugdmedewerker,
    id: string,
    van: string | null,
    handeling: string,
    werk: (w: Verdeelwerk) => Promise<Uitkomst<T>>,
  ): Promise<T> {
    const regel = (wat: string) => auditregelVanMedewerker(teamleider, wat, id, DOEL);
    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(teamleider.gemeente, async (opslag): Promise<Uitkomst<T>> => {
          const weiger = async (weigering: Error) => {
            await opslag.schrijfAudit(regel(`${handeling} geweigerd`));
            return { weigering };
          };
          const nietGevonden = () => weiger(new JeugdaanvraagNietGevonden());
          if (!heeftDoel(teamleider, ROL, DOEL)) return nietGevonden();
          // De lock op het team heeft het team nodig; daarna opnieuw lezen, want wie haar heeft en het team kunnen veranderen.
          const team = (await opslag.aanvraag(id))?.team;
          if (team === undefined) return nietGevonden();
          await opslag.vergrendelTeam(team);
          await opslag.vergrendelAanvraag(id);
          const aanvraag = await opslag.aanvraag(id);
          if (aanvraag === undefined) return nietGevonden();
          if (!(await opslag.teamsGeleidDoor(teamleider.id)).some((t) => t.id === aanvraag.team)) return nietGevonden();
          if (await isAfgedaan(opslag, aanvraag)) return weiger(new JeugdstandPastNiet('dossier gesloten'));
          if (aanvraag.team !== team || (aanvraag.toewijzing?.consulent ?? null) !== van) {
            return weiger(new JeugdtoewijzingVeranderd());
          }
          return werk({ opslag, aanvraag, weiger });
        }),
      auditInNieuweTransactie(this.transacties, teamleider.gemeente, regel(`${handeling} bezet`)),
    );
    if ('weigering' in uitkomst) throw uitkomst.weigering;
    return uitkomst.klaar;
  }
}
