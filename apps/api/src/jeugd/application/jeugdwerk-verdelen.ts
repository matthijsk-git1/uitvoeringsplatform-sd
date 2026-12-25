import type { Doel } from '../../autorisatie/domain/doel.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { zakenZonderEmail } from '../../kennisgeving/domain/kennisgeving.js';
import { opNaamDanId } from '../../volgorde.js';
import { type Jeugdstand, opBeslisdatum, standVan, toetsToewijzing, type Toewijsfout } from '../domain/toewijzen.js';
import { type Beslissing, beslissingVoor } from './beslissing.js';
import {
  auditregelVanMedewerker,
  GeenJeugdrol,
  heeftDoel,
  JeugdaanvraagNietGevonden,
  type Jeugdmedewerker,
} from './jeugdmedewerker.js';
import { JeugdstandPastNiet } from './eigen-aanvraag.js';
import { isAfgedaan } from './jeugddossier.js';
import type { JeugdaanvraagMetToewijzing, Jeugdwerktransacties } from './jeugdwerkopslag.js';

// R-041 Verdelen (docs/context/jeugd/regels.md): de jeugdteamleider ziet van de aanvragen van het eigen team vaste velden
// zonder de inhoud, en wijst toe. In één transactie met een lock op het team en op de aanvraag.
// - Geen jeugdteamleider van dit team, de aanvraag bestaat niet, of `naar` is geen jeugdconsulent van het team: 404.
// - De aanvraag ligt niet meer bij wie de teamleider zag (`van`): 409 `toewijzing veranderd`, zoals bij de Wmo.
// - De invoer klopt niet: 422 met de reden. Elke weigering met één auditregel.

const DOEL: Doel = 'jeugd werk verdelen';
const ROL = 'jeugdteamleider';

/** Een invoerfout: 422 met een vaste reden, zonder gegevens van de aanvraag. */
export class ToewijzenGeweigerd extends Error {
  constructor(readonly reden: Toewijsfout) {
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
  readonly datumVanOntvangst: Kalenderdatum;
  readonly beslissing: Beslissing;
  readonly stand: Jeugdstand;
  /** Is het besluit bekendgemaakt (R-043)? Dan loopt er geen beslistermijn meer. */
  readonly bekendgemaakt: boolean;
  /** Intern ID van de jeugdconsulent, of null. */
  readonly consulent: string | null;
}

export interface JeugdteamMetWerk {
  readonly id: string;
  readonly naam: string;
  readonly consulenten: readonly { readonly id: string; readonly naam: string | null }[];
  readonly aanvragen: readonly JeugdteamRegel[];
  /**
   * Alleen de nummers van de aanvragen waarbij de e-mail over een bericht 48 uur na het bericht nog niet weg is (R-037, AUD-045), het
   * oudste bericht eerst. Nooit het adres of het bericht.
   */
  readonly emailNietVerstuurd: readonly string[];
}

/** Vaste velden zonder de inhoud (R-041): geen kind, ouder, voorziening of hulpvraag. Een test bewaakt ze. */
export const JEUGDTEAM_VELDEN = {
  team: ['id', 'naam', 'consulenten', 'aanvragen', 'emailNietVerstuurd'],
  aanvraag: ['id', 'datumVanOntvangst', 'beslissing', 'stand', 'bekendgemaakt', 'consulent'],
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

export interface JeugdaanvraagToegewezen {
  readonly id: string;
  readonly consulent: string;
}

type Uitkomst = { readonly klaar: JeugdaanvraagToegewezen } | { readonly weigering: Error };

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
      const teams = [...(await opslag.teamsGeleidDoor(teamleider.id))].sort(opNaamDanId);
      const ids = teams.map((t) => t.id);
      const consulenten = [...(await opslag.consulentenVan(ids))].sort(opNaamDanId);
      const aanvragen: JeugdaanvraagMetToewijzing[] = [];
      const alle = await opslag.aanvragenInTeams(ids);
      const teamVan = new Map(alle.map((a) => [a.id, a.team]));
      const zonderEmail = zakenZonderEmail(await opslag.openKennisgevingen(ids), this.nu());
      for (const aanvraag of alle) {
        if (!(await isAfgedaan(opslag, aanvraag))) aanvragen.push(aanvraag);
      }
      const bekendgemaakt = new Set<string>();
      for (const { id } of aanvragen) {
        if ((await opslag.besluitstukken(id)).bekendmaking !== undefined) bekendgemaakt.add(id);
      }
      const uit = teams.map((team): JeugdteamMetWerk => ({
        id: team.id,
        naam: team.naam,
        consulenten: consulenten.filter((c) => c.team === team.id).map(({ id, naam }) => ({ id, naam })),
        aanvragen: aanvragen
          .filter((a) => a.team === team.id)
          .map((a) => ({
            id: a.id,
            datumVanOntvangst: a.datumVanOntvangst,
            beslissing: beslissingVoor(a.datumVanOntvangst),
            stand: standVan(a.toewijzing, a.geslotenOp),
            bekendgemaakt: bekendgemaakt.has(a.id),
            consulent: a.toewijzing?.consulent ?? null,
          }))
          .sort((a, b) => Number(a.bekendgemaakt) - Number(b.bekendgemaakt) || opBeslisdatum(a, b)),
        emailNietVerstuurd: zonderEmail.filter((id) => teamVan.get(id) === team.id),
      }));
      for (const team of uit) {
        await opslag.schrijfAudit(auditregelVanMedewerker(teamleider, 'raadplegen', team.id, DOEL, 'team'));
        for (const id of new Set([...team.aanvragen.map((a) => a.id), ...team.emailNietVerstuurd])) {
          await opslag.schrijfAudit(auditregelVanMedewerker(teamleider, 'raadplegen', id, DOEL));
        }
      }
      return uit;
    });
  }

  async wijsToe(teamleider: Jeugdmedewerker, id: string, verzoek: Toewijsverzoek): Promise<JeugdaanvraagToegewezen> {
    const regel = (handeling: string) => auditregelVanMedewerker(teamleider, handeling, id, DOEL);
    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(teamleider.gemeente, async (opslag): Promise<Uitkomst> => {
          const weiger = async (weigering: Error): Promise<Uitkomst> => {
            await opslag.schrijfAudit(regel('toewijzen geweigerd'));
            return { weigering };
          };
          const nietGevonden = () => weiger(new JeugdaanvraagNietGevonden());
          if (!heeftDoel(teamleider, ROL, DOEL)) return nietGevonden();
          // Het team van een aanvraag verandert nooit; wie haar heeft wel. Daarom eerst het team, dan de locks, dan opnieuw.
          const team = (await opslag.aanvraag(id))?.team;
          if (team === undefined) return nietGevonden();
          await opslag.vergrendelTeam(team);
          await opslag.vergrendelAanvraag(id);
          if (!(await opslag.teamsGeleidDoor(teamleider.id)).some((t) => t.id === team)) return nietGevonden();
          const aanvraag = await opslag.aanvraag(id);
          if (aanvraag === undefined) return nietGevonden();
          if (await isAfgedaan(opslag, aanvraag)) return weiger(new JeugdstandPastNiet('dossier gesloten'));
          const huidig = aanvraag.toewijzing;
          if ((huidig?.consulent ?? null) !== verzoek.van) return weiger(new JeugdtoewijzingVeranderd());
          const toets = toetsToewijzing(huidig?.consulent ?? null, verzoek);
          if (!toets.geldig) return weiger(new ToewijzenGeweigerd(toets.fout));
          if (!(await opslag.consulentenVan([team])).some((c) => c.id === verzoek.naar)) return nietGevonden();

          await opslag.voegToewijzingToe({
            aanvraag: id,
            nummer: (huidig?.nummer ?? 0) + 1,
            consulent: verzoek.naar,
            reden: toets.reden,
            toelichting: toets.toelichting,
            actor: teamleider.id,
            tijdstip: this.nu(),
          });
          await opslag.schrijfAudit(regel(huidig === null ? 'toewijzen' : 'herverdelen'));
          return { klaar: { id, consulent: verzoek.naar } };
        }),
      auditInNieuweTransactie(this.transacties, teamleider.gemeente, regel('toewijzen bezet')),
    );
    if ('weigering' in uitkomst) throw uitkomst.weigering;
    return uitkomst.klaar;
  }
}
