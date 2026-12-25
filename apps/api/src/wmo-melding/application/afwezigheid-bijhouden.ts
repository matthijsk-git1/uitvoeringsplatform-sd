import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  type Afwezigheid,
  type Afwezigheidfout,
  isNietVoorbij,
  type Periode,
  toetsEinddatum,
  toetsPeriode,
} from '../domain/afwezigheid.js';
import { isTeamleiderVanTeam, type Teamrol } from '../domain/team.js';
import { InvoerMetReden } from './melding-herverdelen.js';
import type { Medewerker } from './poorten.js';
import { TeamNietGevonden } from './werk-overdragen.js';

// R-009 Afwezigheid bijhouden (docs/context/wmo-melding/regels.md; ADR-0027, aanvulling 2026-12-25; AUD-069): de teamleider legt voor een
// consulent van het eigen team vast van wanneer tot en met wanneer die er niet is. In die periode wijst het systeem hem niets toe.
// - Er is geen veld voor een reden, ook niet in een antwoord of de audit (de vaste velden hieronder; een test bewaakt ze).
// - De periode hoort bij de medewerker, niet bij het team: wie in twee teams zit, is in allebei afwezig.
// - Alleen wat nu loopt of nog komt, is te zien en te wijzigen. Wat voorbij is, blijft staan maar is voor niemand op te vragen.
// - Geen teamleider van dit team, iemand die er geen consulent is, of een periode die er niet (meer) is: 404. Een invoerfout: 422. Elke
//   weigering met één auditregel op het team, zoals bij overdragen (R-010).
// - Wie wijzigt, neemt eerst de lock op het team, zoals het beheer: wie er net uit is gehaald, legt niets meer vast. Dan pas die op de
//   medewerker, altijd in die volgorde.

const DOEL: Doel = 'werk verdelen';

export interface AfwezigheidVanConsulent extends Afwezigheid {
  readonly id: string;
}

export interface AfwezigInTeam {
  readonly team: string;
  readonly afwezigheden: readonly AfwezigheidVanConsulent[];
}

/** Vaste velden van het antwoord: geen reden, en niet wie haar vastlegde (dat staat in de audittrail). */
export const AFWEZIGHEID_VELDEN = {
  antwoord: ['team', 'afwezigheden'],
  afwezigheid: ['id', 'medewerker', 'van', 'totEnMet'],
} as const satisfies {
  readonly antwoord: readonly (keyof AfwezigInTeam)[];
  readonly afwezigheid: readonly (keyof AfwezigheidVanConsulent)[];
};

export interface Afwezigheidopslag {
  /** De lock op het team, dezelfde als die van het beheer en het verdelen; neem hem vóór de toets op de teamleider. */
  vergrendelTeam(team: string): Promise<void>;
  /** De lock op één medewerker, dezelfde als die van het beheer: twee perioden tegelijk vastleggen gaat na elkaar. */
  vergrendelMedewerker(medewerker: string): Promise<void>;
  /** De rollen van een medewerker in een team (ADR-0020). */
  teamrollenVan(team: string, medewerker: string): Promise<readonly Teamrol[]>;
  consulentenIn(team: string): Promise<readonly string[]>;
  /** Elke periode van deze medewerkers, ook wat voorbij is, op volgorde van begindatum. */
  afwezighedenVan(medewerkers: readonly string[]): Promise<readonly AfwezigheidVanConsulent[]>;
  afwezigheid(id: string): Promise<AfwezigheidVanConsulent | undefined>;
  legVast(afwezigheid: Afwezigheid): Promise<string>;
  zetEinddatum(id: string, totEnMet: Kalenderdatum | null): Promise<void>;
  verwijder(id: string): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Afwezigheidtransacties {
  /** Alles of niets. Een lock die te lang wacht, wordt `MeldingBezet` (ADR-0033). */
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Afwezigheidopslag) => Promise<T>): Promise<T>;
}

export interface Afwezigheidinvoer {
  readonly medewerker?: string | undefined;
  readonly van?: string | undefined;
  readonly totEnMet?: string | null | undefined;
}

type Weigering = 'niet gevonden' | Afwezigheidfout;
type Uitkomst<T> = { readonly klaar: T } | { readonly weigering: Weigering };

/** Alleen de datums; de rest van de rij hoort niet bij de toets. */
const andereDan = (id: string | null, perioden: readonly AfwezigheidVanConsulent[]): Periode[] =>
  perioden.filter((p) => p.id !== id);

export class AfwezigheidBijhouden {
  constructor(
    private readonly transacties: Afwezigheidtransacties,
    private readonly vandaag: () => Kalenderdatum,
  ) {}

  /** Wie van dit team afwezig is of dat nog wordt; één auditregel op het team. */
  bekijk(teamleider: Medewerker, team: string): Promise<AfwezigInTeam> {
    return this.#voorTeam(teamleider, team, 'afwezigheid raadplegen', async (opslag) => {
      const perioden = await opslag.afwezighedenVan(await opslag.consulentenIn(team));
      await opslag.schrijfAudit(this.#regel(teamleider, 'afwezigheid raadplegen', 'team', team));
      return { klaar: { team, afwezigheden: perioden.filter((p) => isNietVoorbij(p, this.vandaag())) } };
    });
  }

  legVast(teamleider: Medewerker, team: string, invoer: Afwezigheidinvoer): Promise<AfwezigheidVanConsulent> {
    return this.#wijzig(teamleider, team, 'afwezigheid vastleggen', async (opslag) => {
      const medewerker = invoer.medewerker?.trim() ?? '';
      if (medewerker === '') return { weigering: 'medewerker ontbreekt' };
      await opslag.vergrendelMedewerker(medewerker);
      if (!(await opslag.teamrollenVan(team, medewerker)).includes('consulent')) return { weigering: 'niet gevonden' };
      const toets = toetsPeriode(invoer, await opslag.afwezighedenVan([medewerker]), this.vandaag());
      if (!toets.geldig) return { weigering: toets.fout };
      const afwezigheid = { medewerker, ...toets.periode };
      const id = await opslag.legVast(afwezigheid);
      await opslag.schrijfAudit(this.#regel(teamleider, 'afwezigheid vastleggen', 'medewerker', medewerker));
      return { klaar: { id, ...afwezigheid } };
    });
  }

  /** Een andere einddatum, of geen; een dag die voorbij is, betekent dat de consulent er weer is. */
  zetEinddatum(
    teamleider: Medewerker,
    team: string,
    id: string,
    totEnMet: string | null,
  ): Promise<AfwezigheidVanConsulent> {
    return this.#wijzig(teamleider, team, 'afwezigheid wijzigen', async (opslag) => {
      const huidig = await this.#haal(opslag, team, id);
      if (huidig === undefined) return { weigering: 'niet gevonden' };
      const andere = andereDan(id, await opslag.afwezighedenVan([huidig.medewerker]));
      const toets = toetsEinddatum(huidig.van, totEnMet, andere);
      if (!toets.geldig) return { weigering: toets.fout };
      await opslag.zetEinddatum(id, toets.periode.totEnMet);
      await opslag.schrijfAudit(this.#regel(teamleider, 'afwezigheid wijzigen', 'medewerker', huidig.medewerker));
      return { klaar: { ...huidig, ...toets.periode } };
    });
  }

  /** Voor wat ten onrechte is vastgelegd of niet doorgaat; de audittrail houdt vast dat ze er was. */
  verwijder(teamleider: Medewerker, team: string, id: string): Promise<{ readonly id: string }> {
    return this.#wijzig(teamleider, team, 'afwezigheid verwijderen', async (opslag) => {
      const huidig = await this.#haal(opslag, team, id);
      if (huidig === undefined) return { weigering: 'niet gevonden' };
      await opslag.verwijder(id);
      await opslag.schrijfAudit(this.#regel(teamleider, 'afwezigheid verwijderen', 'medewerker', huidig.medewerker));
      return { klaar: { id } };
    });
  }

  /** De periode, na de lock op de medewerker, als die consulent in dit team is en ze nog niet voorbij is. */
  async #haal(opslag: Afwezigheidopslag, team: string, id: string): Promise<AfwezigheidVanConsulent | undefined> {
    const gezien = await opslag.afwezigheid(id);
    if (gezien === undefined) return undefined;
    await opslag.vergrendelMedewerker(gezien.medewerker);
    const huidig = await opslag.afwezigheid(id);
    if (huidig === undefined || !isNietVoorbij(huidig, this.vandaag())) return undefined;
    return (await opslag.teamrollenVan(team, huidig.medewerker)).includes('consulent') ? huidig : undefined;
  }

  #regel(teamleider: Medewerker, handeling: string, objecttype: 'team' | 'medewerker', objectId: string): AuditRegel {
    return { actor: teamleider.id, actortype: 'medewerker', handeling, objecttype, objectId, doel: DOEL };
  }

  #wijzig<T>(
    teamleider: Medewerker,
    team: string,
    handeling: string,
    werk: (opslag: Afwezigheidopslag) => Promise<Uitkomst<T>>,
  ): Promise<T> {
    return this.#voorTeam(teamleider, team, handeling, werk, (opslag) => opslag.vergrendelTeam(team));
  }

  async #voorTeam<T>(
    teamleider: Medewerker,
    team: string,
    handeling: string,
    werk: (opslag: Afwezigheidopslag) => Promise<Uitkomst<T>>,
    vooraf: (opslag: Afwezigheidopslag) => Promise<void> = async () => {},
  ): Promise<T> {
    const mag = teamleider.rollen.includes('teamleider') && toetsDoel(teamleider.rollen, DOEL).toegestaan;
    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(teamleider.gemeente, async (opslag): Promise<Uitkomst<T>> => {
          if (mag) await vooraf(opslag);
          // R-022: teamleider van dit team.
          const gedaan: Uitkomst<T> =
            mag && isTeamleiderVanTeam(await opslag.teamrollenVan(team, teamleider.id))
              ? await werk(opslag)
              : { weigering: 'niet gevonden' };
          if ('weigering' in gedaan) {
            await opslag.schrijfAudit(this.#regel(teamleider, `${handeling} geweigerd`, 'team', team));
          }
          return gedaan;
        }),
      auditInNieuweTransactie(
        this.transacties,
        teamleider.gemeente,
        this.#regel(teamleider, `${handeling} bezet`, 'team', team),
      ),
    );
    if ('klaar' in uitkomst) return uitkomst.klaar;
    if (uitkomst.weigering === 'niet gevonden') throw new TeamNietGevonden();
    throw new InvoerMetReden(uitkomst.weigering);
  }
}
