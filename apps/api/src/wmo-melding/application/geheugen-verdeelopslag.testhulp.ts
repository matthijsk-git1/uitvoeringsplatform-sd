import type { AuditRegel } from '../../audit/audittrail.js';
import type { Domein } from '../../autorisatie/domain/doelomschrijving.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { type Adres, type Wijkuitkomst, wijkOfNiets } from '../../wijk/domain/wijk.js';
import type { Afwezigheid } from '../domain/afwezigheid.js';
import type { Status } from '../domain/status.js';
import type { Teamrol } from '../domain/team.js';
import { geldendeVersie, type Regelversie } from '../domain/verdeelregel.js';
import { geldendWijkteam, type Wijkteamrij } from '../domain/wijkteam.js';
import type { Verdeelregel } from '../domain/verdelen.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';
import type {
  NieuweOverdrachttaak,
  NieuweToewijzing,
  NieuwSignaal,
  Verdeelopslag,
  Verdeeltransacties,
} from './verdeelopslag.js';

/** Een melding zoals de geheugenopslag hem bewaart. */
export interface Geheugenmelding {
  readonly id: string;
  readonly meldingsdatum: string;
  team: string;
  wijkcode: string | null;
  /** Weglaten is: al opgezocht. De meeste tests gaan niet over het opzoeken (R-081). */
  wijkuitkomst?: Wijkuitkomst | null;
  /** Het nummer van de vastlegging die het team koos (R-082). */
  wijkteam?: number | null;
  toegewezenAan: string | null;
  readonly status: Status;
  /** Een afgeronde melding met een open taak gaat mee bij overdragen (ADR-0038, optie 6A). */
  readonly openTaak?: boolean;
}

/** Een versie van een verdeelregel; zonder ingangsdag geldt ze vanaf het begin (R-076). */
export type Geheugenregel = (Verdeelregel | { readonly id: string; readonly versie: number; readonly soort: 'geen' }) &
  Partial<Pick<Regelversie, 'geldtVan' | 'ingetrokken'>> & { readonly team: string };

/** Alle velden van een versie, zoals de database ze geeft. */
export const alsVersie = <T extends Geheugenregel>(r: T) => ({
  ...r,
  geldtVan: r.geldtVan ?? null,
  ingetrokken: r.ingetrokken ?? false,
});

/**
 * Verdeelopslag in het geheugen, met alles-of-niets per transactie. Voor de unittests van verdelen; de
 * echte transactie en de lock zitten in de integratietest van de adapter.
 */
export class GeheugenVerdeelopslag implements Verdeeltransacties {
  meldingen: Geheugenmelding[] = [];
  regels: Geheugenregel[] = [];
  teamleden: { readonly team: string; readonly medewerker: string; readonly rol: Teamrol }[] = [];
  /** Alleen nodig bij overdragen aan een ander team. */
  teams: { readonly id: string; readonly naam: string; readonly domein: Domein }[] = [];
  afwezigheden: Afwezigheid[] = [];
  toewijzingen: NieuweToewijzing[] = [];
  signalen: NieuwSignaal[] = [];
  /** Automatisch verdelen maakt geen taken (GC-038); herverdelen en overdragen wel (GC-044, GC-047). */
  taken: NieuweOverdrachttaak[] = [];
  /** Wie nog nooit inlogde (AUD-018); standaard logde iedereen in. */
  nooitIngelogd: string[] = [];
  /** Postcode en huisnummer naar wijkcode (R-081); undefined zolang niemand de tabel inlas. */
  adreswijken: ReadonlyMap<string, string> | undefined;
  /** Welk team welke wijk heeft (R-082). */
  wijkteams: Wijkteamrij[] = [];
  /** Het adres van de cliënt per melding. */
  adressen = new Map<string, Adres>();
  audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  vergrendeld: string[] = [];
  /** Teams waarvan de lock bezet blijft: `vergrendelTeam` geeft dan `MeldingBezet`. */
  bezet = new Set<string>();
  /** Wat een ander deed terwijl deze transactie op de lock wachtte. */
  bijVergrendelen: () => void = () => {};

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Verdeelopslag) => Promise<T>): Promise<T> {
    const kopie = {
      meldingen: this.meldingen.map((m) => ({ ...m })),
      toewijzingen: [...this.toewijzingen],
      signalen: [...this.signalen],
      taken: [...this.taken],
      audit: [...this.audit],
    };
    const opslag: Verdeelopslag = {
      vergrendelTeam: async (team) => {
        // Zoals de echte opslag na lock_timeout (ADR-0033, aanvulling 2026-11-14).
        if (this.bezet.has(team)) throw new MeldingBezet();
        this.vergrendeld.push(team);
        this.bijVergrendelen();
      },
      haalMelding: async (id) => {
        const m = this.meldingen.find((x) => x.id === id);
        return (
          m && {
            id: m.id,
            team: m.team,
            wijkBepaald: m.wijkuitkomst !== null,
            toegewezenAan: m.toegewezenAan,
            status: m.status,
          }
        );
      },
      heeftWijktabel: async () => this.adreswijken !== undefined,
      adresVanCliënt: async (melding) => this.adressen.get(melding) ?? null,
      wijkBij: async ({ postcode, huisnummer }) => wijkOfNiets(this.adreswijken?.get(`${postcode} ${huisnummer}`)),
      wijkteamOp: async (wijkcode, dag) => {
        const rij = geldendWijkteam(this.wijkteams, wijkcode, dag);
        return rij === undefined || rij.team === null ? undefined : { id: rij.id, team: rij.team };
      },
      legWijkVast: async (melding, { wijkcode, uitkomst }, wijkteam) => {
        const m = this.meldingen.find((x) => x.id === melding);
        if (m) Object.assign(m, { wijkcode, wijkuitkomst: uitkomst, wijkteam });
      },
      isVerdeeld: async (melding) => this.toewijzingen.some((t) => t.melding === melding),
      verdeelregelVan: async (team, dag) => {
        const regel = geldendeVersie(this.regels.filter((r) => r.team === team).map(alsVersie), dag);
        return regel?.soort === 'caseload' ? regel : undefined;
      },
      consulentenIn: async (team) =>
        this.teamleden.filter((l) => l.team === team && l.rol === 'consulent').map((l) => l.medewerker),
      afwezighedenVan: async (medewerkers) => this.afwezigheden.filter((a) => medewerkers.includes(a.medewerker)),
      nooitIngelogdVan: async (medewerkers) => this.nooitIngelogd.filter((m) => medewerkers.includes(m)),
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
      herverdeel: async (melding, van, naar) => {
        const m = this.meldingen.find((x) => x.id === melding);
        if (!m || m.toegewezenAan !== van) return false;
        m.toegewezenAan = naar;
        return true;
      },
      wmoTeam: async (id) => {
        const team = this.teams.find((t) => t.id === id && t.domein === 'wmo');
        return team && { id, heeftTeamleider: this.teamleidersVan(id).length > 0 };
      },
      naarTeam: async (melding, van, naar) => {
        const m = this.meldingen.find((x) => x.id === melding);
        if (!m || m.team !== van.team || m.toegewezenAan !== van.consulent) return false;
        Object.assign(m, { team: naar, toegewezenAan: null });
        return true;
      },
      teamrollenVan: async (team, medewerker) =>
        this.teamleden.filter((l) => l.team === team && l.medewerker === medewerker).map((l) => l.rol),
      meldingenVan: async (team, consulent) =>
        this.meldingen
          .filter((m) => m.team === team && m.toegewezenAan === consulent)
          .map((m) => ({
            id: m.id,
            zaaknummer: zaaknummerBij(m.id),
            status: m.status,
            openTaak: m.openTaak ?? false,
          })),
      voegTaakToe: async (taak) => void this.taken.push(taak),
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
