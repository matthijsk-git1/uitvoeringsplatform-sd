import type { AuditRegel } from '../../audit/audittrail.js';
import { metAuditBijBezet } from '../../bezet/melding-bezet.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import type { Domein } from '../../autorisatie/domain/doelomschrijving.js';
import { behandelt, type RolInTeam } from '../../autorisatie/domain/teamrollen.js';
import { opNaamDanId } from '../../volgorde.js';
import {
  type Beheerfout,
  LAATSTE_WIJZIGINGEN,
  magLidmaatschapEindigen,
  magLidWorden,
  magNieuweZakenKrijgen,
  toetsNaam,
} from '../domain/beheer.js';
import type {
  Beheerder,
  Beheeropslag,
  Beheertransacties,
  LidRij,
  MedewerkerRij,
  Teamwijziging,
  Wie,
} from './poorten.js';

// R-023 Beheer van teams en medewerkers (ADR-0035). Alleen de rol `beheerder` in het token met het doel
// `toegang inrichten` (R-005); zonder die rol 403 zonder auditregel, zoals de teamwerkvoorraad (T6, BE-S1).
// Een onbekend team of een onbekende medewerker: 404; een fout in de inhoud: 422 met een vaste reden; beide met een
// auditregel `<handeling> geweigerd` (BE-R2). Elke wijziging: eerst de lock (team of medewerker, ADR-0033), dan de
// toetsen, dan de wijziging; de trigger van migratie 0026 schrijft de geschiedenis en de auditregel met de beheerder
// als actor. Wacht de lock te lang: 503 en een auditregel `<handeling> bezet` (ADR-0033, aanvulling 2026-11-14).
// Lezen: per team en per medewerker in het antwoord een auditregel `raadplegen` (BE-I1). Eén team met zijn laatste wijzigingen geeft er
// nog een bij, `geschiedenis raadplegen`: die zegt ook wat een collega deed (AUD-075).

const DOEL: Doel = 'toegang inrichten';
/** Welk team nieuwe zaken krijgt, geeft niemand toegang tot wat er al is: het is inrichting (R-005, ADR-0051). */
const DOEL_INRICHTING: Doel = 'inrichting beheren';

/** Zonder de rol beheerder of het doel: 403, zonder auditregel (T6). */
export class GeenBeheerder extends Error {
  constructor() {
    super('Geen beheerder');
    this.name = 'GeenBeheerder';
  }
}

/** Een onbekend team of een onbekende medewerker: 404, met een auditregel. */
export class NietGevonden extends Error {
  constructor() {
    super('Niet gevonden');
    this.name = 'NietGevonden';
  }
}

/** Een fout in de inhoud: 422 met de reden als vaste waarde, met een auditregel (ADR-0028, aanvulling 2026-12-04). */
export class BeheerGeweigerd extends Error {
  constructor(readonly reden: Beheerfout) {
    super(`Ongeldige invoer: ${reden}`);
    this.name = 'BeheerGeweigerd';
  }
}

export interface BeheerLid {
  readonly medewerker: string;
  readonly naam: string | null;
  readonly rol: RolInTeam;
  /** Of de medewerker ooit inlogde; zo niet, dan klopt het ID misschien niet (AUD-018). */
  readonly ingelogd: boolean;
}

export interface BeheerTeam {
  readonly id: string;
  readonly naam: string;
  readonly domein: Domein;
  /** Of dit het team is dat de nieuwe zaken van zijn domein krijgt (AUD-017). */
  readonly ontvangtNieuweZaken: boolean;
  readonly leden: readonly BeheerLid[];
}

export interface BeheerTeams {
  readonly teams: readonly BeheerTeam[];
}

/** Eén team, met wie er het laatst iets aan veranderde (AUD-075). */
export interface BeheerTeamMetWijzigingen {
  readonly team: BeheerTeam;
  /** De laatste eerst. */
  readonly wijzigingen: readonly Teamwijziging[];
  /** Of er oudere wijzigingen zijn dan deze. */
  readonly meer: boolean;
}

export interface BeheerMedewerker {
  readonly id: string;
  readonly naam: string;
  readonly ingelogd: boolean;
}

export interface BeheerMedewerkers {
  readonly medewerkers: readonly BeheerMedewerker[];
}

/**
 * Vaste velden van de antwoorden (BE-I1, zoals `MIJN_TEAMS_VELDEN`): teams, leden met ID, naam en rol, medewerkers met ID en
 * naam, en van beide of ze ooit inlogden, zonder tijdstip. Geen meldingen, aantallen of afwezigheid; een test faalt als er een veld
 * bij komt.
 */
export const BEHEER_VELDEN = {
  teams: ['teams'],
  team: ['id', 'naam', 'domein', 'ontvangtNieuweZaken', 'leden'],
  lid: ['medewerker', 'naam', 'rol', 'ingelogd'],
  teamMetWijzigingen: ['team', 'wijzigingen', 'meer'],
  wijziging: ['tijdstip', 'soort', 'door', 'naam', 'naamOud', 'lid', 'rol'],
  wie: ['id', 'naam'],
  medewerkers: ['medewerkers'],
  medewerker: ['id', 'naam', 'ingelogd'],
} as const satisfies {
  readonly teams: readonly (keyof BeheerTeams)[];
  readonly team: readonly (keyof BeheerTeam)[];
  readonly lid: readonly (keyof BeheerLid)[];
  readonly teamMetWijzigingen: readonly (keyof BeheerTeamMetWijzigingen)[];
  readonly wijziging: readonly (keyof Teamwijziging)[];
  readonly wie: readonly (keyof Wie)[];
  readonly medewerkers: readonly (keyof BeheerMedewerkers)[];
  readonly medewerker: readonly (keyof BeheerMedewerker)[];
};

type Weigering = 'niet gevonden' | Beheerfout;
type Uitkomst<T> = { readonly klaar: T } | { readonly weigering: Weigering };

/** Op naam (zonder naam achteraan), dan op ID, dan op rol. */
function opLid(a: BeheerLid, b: BeheerLid): number {
  return (
    opNaamDanId({ id: a.medewerker, naam: a.naam }, { id: b.medewerker, naam: b.naam }) || a.rol.localeCompare(b.rol)
  );
}

const alsLid = ({ medewerker, naam, rol, ingelogd }: LidRij): BeheerLid => ({ medewerker, naam, rol, ingelogd });
const alsMedewerker = ({ id, naam, ingelogd }: MedewerkerRij): BeheerMedewerker => ({ id, naam, ingelogd });

export class TeamsBeheren {
  constructor(
    private readonly transacties: Beheertransacties,
    /** Het ID van een nieuw team; het systeem maakt het (R-023). Past bij `^[A-Za-z0-9-]{1,64}$` (migratie 0023). */
    private readonly maakTeamId: () => string,
  ) {}

  /** BH9 A: alle teams van de gemeente met hun leden (ID, naam en rol). */
  async teams(beheerder: Beheerder): Promise<BeheerTeams> {
    this.eisBeheerder(beheerder);
    return this.transacties.binnen(beheerder.gemeente, beheerder.id, async (opslag) => {
      const teams = (await opslag.teams()).sort(opNaamDanId);
      const leden = await opslag.leden(teams.map((t) => t.id));
      for (const team of teams) await opslag.schrijfAudit(this.regel(beheerder, 'raadplegen', 'team', team.id));
      return {
        teams: teams.map((team): BeheerTeam => ({
          id: team.id,
          naam: team.naam,
          domein: team.domein,
          ontvangtNieuweZaken: team.ontvangtNieuweZaken,
          leden: leden
            .filter((l) => l.team === team.id)
            .map(alsLid)
            .sort(opLid),
        })),
      };
    });
  }

  /**
   * Eén team met zijn leden en de laatste wijzigingen (R-023, AUD-075). De geschiedenis zegt wat een collega deed; daarom een eigen
   * auditregel naast `raadplegen`.
   */
  async team(beheerder: Beheerder, id: string): Promise<BeheerTeamMetWijzigingen> {
    this.eisBeheerder(beheerder);
    const antwoord = await this.transacties.binnen(beheerder.gemeente, beheerder.id, async (opslag) => {
      const team = await opslag.team(id);
      if (team === undefined) {
        await opslag.schrijfAudit(this.regel(beheerder, 'raadplegen geweigerd', 'team', id));
        return undefined;
      }
      const leden = (await opslag.leden([id])).map(alsLid).sort(opLid);
      const wijzigingen = await opslag.wijzigingen(id, LAATSTE_WIJZIGINGEN + 1);
      await opslag.schrijfAudit(this.regel(beheerder, 'raadplegen', 'team', id));
      await opslag.schrijfAudit(this.regel(beheerder, 'geschiedenis raadplegen', 'team', id));
      return {
        team: { ...team, leden },
        wijzigingen: wijzigingen.slice(0, LAATSTE_WIJZIGINGEN),
        meer: wijzigingen.length > LAATSTE_WIJZIGINGEN,
      };
    });
    if (antwoord === undefined) throw new NietGevonden();
    return antwoord;
  }

  /** BH9 A: de medewerkers van de gemeente met hun naam, voor de keuzelijst. */
  async medewerkers(beheerder: Beheerder): Promise<BeheerMedewerkers> {
    this.eisBeheerder(beheerder);
    return this.transacties.binnen(beheerder.gemeente, beheerder.id, async (opslag) => {
      const medewerkers = (await opslag.medewerkers()).sort(opNaamDanId);
      for (const m of medewerkers) await opslag.schrijfAudit(this.regel(beheerder, 'raadplegen', 'medewerker', m.id));
      return { medewerkers: medewerkers.map(alsMedewerker) };
    });
  }

  /** Een team aanmaken; het ID maakt het systeem. Zonder opgave een team van de Wmo; het domein verandert nooit (ADR-0042). */
  async maakTeam(
    beheerder: Beheerder,
    invoer: { readonly naam: string; readonly domein?: Domein | undefined },
  ): Promise<BeheerTeam> {
    const id = this.maakTeamId();
    const domein = invoer.domein ?? 'wmo';
    return this.wijzig(beheerder, 'team aanmaken', 'team', id, async (opslag) => {
      const naam = toetsNaam(invoer.naam);
      if (!naam.geldig) return { weigering: naam.fout };
      await opslag.vergrendelTeam(id);
      await opslag.maakTeam({ id, naam: naam.naam, domein });
      return { klaar: { id, naam: naam.naam, domein, ontvangtNieuweZaken: false, leden: [] } };
    });
  }

  async hernoemTeam(beheerder: Beheerder, team: string, invoer: { readonly naam: string }): Promise<BeheerTeam> {
    return this.wijzig(beheerder, 'team hernoemen', 'team', team, async (opslag) => {
      await opslag.vergrendelTeam(team);
      const gevonden = await opslag.team(team);
      if (gevonden === undefined) return { weigering: 'niet gevonden' };
      const naam = toetsNaam(invoer.naam);
      if (!naam.geldig) return { weigering: naam.fout };
      await opslag.hernoemTeam({ id: team, naam: naam.naam });
      const leden = (await opslag.leden([team])).map(alsLid).sort(opLid);
      return { klaar: { ...gevonden, naam: naam.naam, leden } };
    });
  }

  /**
   * Dit team krijgt voortaan de nieuwe zaken van zijn domein (AUD-017). Eén team tegelijk; zaken die er al zijn, blijven waar ze zijn.
   */
  async laatOntvangen(beheerder: Beheerder, team: string): Promise<BeheerTeam> {
    return this.wijzig(
      beheerder,
      'ontvangend team kiezen',
      'team',
      team,
      async (opslag) => {
        await opslag.vergrendelTeam(team);
        const gevonden = await opslag.team(team);
        if (gevonden === undefined) return { weigering: 'niet gevonden' };
        const leden = await opslag.leden([team]);
        const fout = magNieuweZakenKrijgen(leden, await opslag.ontvangendTeam(gevonden.domein));
        if (fout !== null) return { weigering: fout };
        await opslag.kiesOntvangendTeam(gevonden.domein, team);
        return { klaar: { ...gevonden, ontvangtNieuweZaken: true, leden: leden.map(alsLid).sort(opLid) } };
      },
      DOEL_INRICHTING,
    );
  }

  async voegLidToe(
    beheerder: Beheerder,
    team: string,
    invoer: { readonly medewerker: string; readonly rol: RolInTeam },
  ): Promise<BeheerTeam> {
    return this.wijzig(beheerder, 'lid toevoegen', 'team', team, async (opslag) => {
      await opslag.vergrendelTeam(team);
      const gevonden = await opslag.team(team);
      if (gevonden === undefined || (await opslag.medewerker(invoer.medewerker)) === undefined) {
        return { weigering: 'niet gevonden' };
      }
      const fout = magLidWorden(invoer, await opslag.leden([team]), gevonden.domein);
      if (fout !== null) return { weigering: fout };
      await opslag.voegLidToe(team, invoer.medewerker, invoer.rol);
      return { klaar: { ...gevonden, leden: (await opslag.leden([team])).map(alsLid).sort(opLid) } };
    });
  }

  /** BH8 A: niet met open meldingen in dit team, en niet de laatste teamleider. */
  async beeindigLid(
    beheerder: Beheerder,
    team: string,
    invoer: { readonly medewerker: string; readonly rol: RolInTeam },
  ): Promise<BeheerTeam> {
    return this.wijzig(beheerder, 'lidmaatschap beeindigen', 'team', team, async (opslag) => {
      await opslag.vergrendelTeam(team);
      const gevonden = await opslag.team(team);
      if (gevonden === undefined) return { weigering: 'niet gevonden' };
      const open = behandelt(invoer.rol) ? await opslag.openWerk(team, invoer.medewerker) : 0;
      const fout = magLidmaatschapEindigen(invoer, await opslag.leden([team]), open);
      if (fout !== null) return { weigering: fout };
      await opslag.beeindigLid(team, invoer.medewerker, invoer.rol);
      return { klaar: { ...gevonden, leden: (await opslag.leden([team])).map(alsLid).sort(opLid) } };
    });
  }

  /** BH4 A: het ID van het account (de vorm toetst de grens) met een weergavenaam. */
  async voegMedewerkerToe(
    beheerder: Beheerder,
    invoer: { readonly id: string; readonly naam: string },
  ): Promise<BeheerMedewerker> {
    return this.wijzig(beheerder, 'medewerker toevoegen', 'medewerker', invoer.id, async (opslag) => {
      const naam = toetsNaam(invoer.naam);
      if (!naam.geldig) return { weigering: naam.fout };
      await opslag.vergrendelMedewerker(invoer.id);
      if ((await opslag.medewerker(invoer.id)) !== undefined) return { weigering: 'medewerker bestaat al' };
      await opslag.voegMedewerkerToe({ id: invoer.id, naam: naam.naam });
      // Wie al inlogde voordat de beheerder een naam toevoegde, staat er meteen zo in.
      const toegevoegd = await opslag.medewerker(invoer.id);
      return { klaar: { id: invoer.id, naam: naam.naam, ingelogd: toegevoegd?.ingelogd ?? false } };
    });
  }

  async wijzigNaam(
    beheerder: Beheerder,
    medewerker: string,
    invoer: { readonly naam: string },
  ): Promise<BeheerMedewerker> {
    return this.wijzig(beheerder, 'naam wijzigen', 'medewerker', medewerker, async (opslag) => {
      await opslag.vergrendelMedewerker(medewerker);
      const gevonden = await opslag.medewerker(medewerker);
      if (gevonden === undefined) return { weigering: 'niet gevonden' };
      const naam = toetsNaam(invoer.naam);
      if (!naam.geldig) return { weigering: naam.fout };
      await opslag.wijzigNaam({ id: medewerker, naam: naam.naam });
      return { klaar: { id: medewerker, naam: naam.naam, ingelogd: gevonden.ingelogd } };
    });
  }

  private eisBeheerder(beheerder: Beheerder, doel: Doel = DOEL): void {
    if (!beheerder.rollen.includes('beheerder') || !toetsDoel(beheerder.rollen, doel).toegestaan) {
      throw new GeenBeheerder();
    }
  }

  private regel(
    beheerder: Beheerder,
    handeling: string,
    objecttype: string,
    objectId: string,
    doel: Doel = DOEL,
  ): AuditRegel {
    return { actor: beheerder.id, actortype: 'medewerker', handeling, objecttype, objectId, doel };
  }

  /**
   * Eén wijziging: de rol toetsen, dan in één transactie het werk. Een weigering schrijft `<handeling> geweigerd` in
   * dezelfde transactie; een lock die te lang wacht `<handeling> bezet` in een nieuwe (ADR-0033).
   */
  private async wijzig<T>(
    beheerder: Beheerder,
    handeling: string,
    objecttype: string,
    objectId: string,
    werk: (opslag: Beheeropslag) => Promise<Uitkomst<T>>,
    doel: Doel = DOEL,
  ): Promise<T> {
    this.eisBeheerder(beheerder, doel);
    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(beheerder.gemeente, beheerder.id, async (opslag) => {
          const u = await werk(opslag);
          if ('weigering' in u) {
            await opslag.schrijfAudit(this.regel(beheerder, `${handeling} geweigerd`, objecttype, objectId, doel));
          }
          return u;
        }),
      () =>
        this.transacties.binnen(beheerder.gemeente, beheerder.id, (opslag) =>
          opslag.schrijfAudit(this.regel(beheerder, `${handeling} bezet`, objecttype, objectId, doel)),
        ),
    );
    if ('klaar' in uitkomst) return uitkomst.klaar;
    if (uitkomst.weigering === 'niet gevonden') throw new NietGevonden();
    throw new BeheerGeweigerd(uitkomst.weigering);
  }
}
