import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Signaalgrensrij } from '../../signaalgrens/domain/signaalgrens.js';
import { opNaamDanId } from '../../volgorde.js';
import { ligtIn, type Plek, type Stap, type Stapsamenvatting, vatSamen } from '../domain/stap.js';
import { teamsAlsTeamleider } from '../domain/team.js';
import type { AuditSchrijver, MeldingGegevens, Medewerker, TeamsLezer } from './poorten.js';
import { GeenTeamleider } from './teamwerkvoorraad-bekijken.js';
import { TeamNietGevonden } from './werk-overdragen.js';
import { regelVoor, type WerkvoorraadRegel } from './werkvoorraad-regel.js';

// R-083 Waar ligt het werk (docs/context/wmo-melding/regels.md; ADR-0053): per team en per stap hoeveel zaken er liggen en hoelang de langst
// wachtende, en van één stap de zaken zelf. Nooit per medewerker: geen naam, geen intern ID en geen filter op consulent.

/** De tijdstippen (ISO) waaruit de stap volgt; van een persoon staat er niets in. */
export interface Stapmomenten {
  readonly eersteConsulent: string | null;
  readonly zonderConsulentSinds: string | null;
  readonly laatsteVerstrekking: string | null;
  /** De toets van de laatste aanbieding, of zonder toets de aanbieding zelf. */
  readonly aanbieding: string | null;
  readonly teVersturenSinds: string | null;
  readonly openTaakSinds: string | null;
  readonly wachtOpAanbiederSinds: string | null;
}

export interface Zaakmomenten {
  readonly melding: MeldingGegevens;
  readonly momenten: Stapmomenten;
}

export interface StappenLezer {
  /** De meldingen van deze teams waar nog iets op wacht, ook een afgeronde met een open taak of zonder antwoord van de aanbieder. */
  bijTeams(gemeente: GemeenteId, teams: readonly string[]): Promise<Zaakmomenten[]>;
  teamnamen(gemeente: GemeenteId, teams: readonly string[]): Promise<{ readonly id: string; readonly naam: string }[]>;
  /** Toetst de gemeente vandaag elk besluit (R-029 van wmo-aanvraag)? */
  toetst(gemeente: GemeenteId): Promise<boolean>;
  signaalgrenzen(gemeente: GemeenteId): Promise<Signaalgrensrij[]>;
}

export interface Teamstappen {
  readonly id: string;
  readonly naam: string;
  readonly stappen: readonly Stapsamenvatting[];
}

export interface Stappenoverzicht {
  readonly peildatum: Kalenderdatum;
  readonly teams: readonly Teamstappen[];
}

/** Een zaak in een stap. Bij een afgeronde zaak loopt er geen termijn meer. */
export interface ZaakInStap {
  readonly zaaknummer: string;
  readonly dagen: number;
  readonly termijn: WerkvoorraadRegel['termijn'] | null;
  readonly einddatum: Kalenderdatum | null;
  readonly termijnstatus: WerkvoorraadRegel['termijnstatus'];
  readonly resterendeDagen: number | null;
}

export interface ZakenInStap {
  readonly peildatum: Kalenderdatum;
  readonly team: { readonly id: string; readonly naam: string };
  readonly stap: Stap;
  readonly zaken: readonly ZaakInStap[];
}

/** Vaste velden: een test bewaakt dat er geen veld bij komt, zodat er niet ongemerkt cijfers per medewerker ontstaan. */
export const STAPPEN_VELDEN = {
  overzicht: ['peildatum', 'teams'],
  team: ['id', 'naam', 'stappen'],
  stap: ['stap', 'wachtOp', 'aantal', 'langstWachtend'],
  zaken: ['peildatum', 'team', 'stap', 'zaken'],
  zaak: ['zaaknummer', 'dagen', 'termijn', 'einddatum', 'termijnstatus', 'resterendeDagen'],
} as const satisfies {
  readonly overzicht: readonly (keyof Stappenoverzicht)[];
  readonly team: readonly (keyof Teamstappen)[];
  readonly stap: readonly (keyof Stapsamenvatting)[];
  readonly zaken: readonly (keyof ZakenInStap)[];
  readonly zaak: readonly (keyof ZaakInStap)[];
};

const DOEL: Doel = 'termijnen bewaken';

const dag = (tijdstip: string | null) => (tijdstip === null ? null : dagInNederland(tijdstip));

function plekVan({ melding, momenten }: Zaakmomenten, peildatum: Kalenderdatum): Plek | null {
  return ligtIn(
    {
      afgerond: melding.status === 'afgerond',
      toegewezen: melding.toegewezenAan !== null,
      ontvangenOp: kalenderdatum(melding.meldingsdatum),
      eersteConsulentOp: dag(momenten.eersteConsulent),
      zonderConsulentSinds: dag(momenten.zonderConsulentSinds),
      verslagOp: dag(momenten.laatsteVerstrekking),
      aanvraagOp: (melding.aanvraagdatum ?? null) === null ? null : kalenderdatum(melding.aanvraagdatum ?? ''),
      besluitWachtOp: melding.besluitWachtOp ?? null,
      aanbiedingOp: dag(momenten.aanbieding),
      teVersturenSinds: dag(momenten.teVersturenSinds),
      openTaakSinds: dag(momenten.openTaakSinds),
      wachtOpAanbiederSinds: dag(momenten.wachtOpAanbiederSinds),
    },
    peildatum,
  );
}

const GEEN_TERMIJN = { termijn: null, einddatum: null, termijnstatus: null, resterendeDagen: null } as const;

function zaakInStap(
  melding: MeldingGegevens,
  dagen: number,
  peildatum: Kalenderdatum,
  grenzen: readonly Signaalgrensrij[],
): ZaakInStap {
  if (melding.status === 'afgerond') return { zaaknummer: melding.zaaknummer, dagen, ...GEEN_TERMIJN };
  const { termijn, einddatum, termijnstatus, resterendeDagen } = regelVoor(melding, peildatum, grenzen);
  return { zaaknummer: melding.zaaknummer, dagen, termijn, einddatum, termijnstatus, resterendeDagen };
}

/**
 * Vereist de rol teamleider met het doel (403 zonder auditregel, T6) en een lidmaatschap als teamleider (R-022). Het overzicht noemt alleen de
 * eigen teams, met één auditregel per team. Een stap van een ander team is 404 met één auditregel op dat team; anders één per getoonde zaak.
 */
export class StappenBekijken {
  constructor(
    private readonly teams: TeamsLezer,
    private readonly lezer: StappenLezer,
    private readonly audit: AuditSchrijver,
    private readonly vandaag: () => Kalenderdatum,
  ) {}

  async overzicht(teamleider: Medewerker, peildatum: Kalenderdatum = this.vandaag()): Promise<Stappenoverzicht> {
    const eigen = await this.#eigenTeams(teamleider);
    if (eigen.length === 0) return { peildatum, teams: [] };
    const { gemeente } = teamleider;
    const zaken = await this.lezer.bijTeams(gemeente, eigen);
    const gemeenteToetst = await this.lezer.toetst(gemeente);
    const namen = (await this.lezer.teamnamen(gemeente, eigen)).filter((t) => eigen.includes(t.id)).sort(opNaamDanId);
    const teams = namen.map(({ id, naam }): Teamstappen => {
      const plekken = zaken.filter((z) => z.melding.team === id).flatMap((z) => plekVan(z, peildatum) ?? []);
      return { id, naam, stappen: vatSamen(plekken, gemeenteToetst) };
    });
    for (const { id } of teams) await this.#schrijf(teamleider, 'stappen raadplegen', 'team', id);
    return { peildatum, teams };
  }

  /** De zaken die nu in deze stap liggen, de langst wachtende bovenaan. */
  async zaken(
    teamleider: Medewerker,
    team: string,
    stap: Stap,
    peildatum: Kalenderdatum = this.vandaag(),
  ): Promise<ZakenInStap> {
    const eigen = await this.#eigenTeams(teamleider);
    const { gemeente } = teamleider;
    const naam = eigen.includes(team)
      ? (await this.lezer.teamnamen(gemeente, [team])).find((t) => t.id === team)?.naam
      : undefined;
    if (naam === undefined) {
      await this.#schrijf(teamleider, 'stappen raadplegen geweigerd', 'team', team);
      throw new TeamNietGevonden();
    }
    const grenzen = await this.lezer.signaalgrenzen(gemeente);
    const gevonden = (await this.lezer.bijTeams(gemeente, [team]))
      .filter((z) => z.melding.team === team)
      .flatMap((z) => {
        const plek = plekVan(z, peildatum);
        return plek?.stap === stap
          ? [{ id: z.melding.id, zaak: zaakInStap(z.melding, plek.dagen, peildatum, grenzen) }]
          : [];
      })
      .sort((a, b) => b.zaak.dagen - a.zaak.dagen || a.zaak.zaaknummer.localeCompare(b.zaak.zaaknummer));
    for (const { id } of gevonden) await this.#schrijf(teamleider, 'raadplegen', 'melding', id);
    return { peildatum, team: { id: team, naam }, stap, zaken: gevonden.map((g) => g.zaak) };
  }

  async #eigenTeams(teamleider: Medewerker): Promise<readonly string[]> {
    if (!teamleider.rollen.includes('teamleider') || !toetsDoel(teamleider.rollen, DOEL).toegestaan) {
      throw new GeenTeamleider();
    }
    return teamsAlsTeamleider(await this.teams.lidmaatschappenVan(teamleider.gemeente, teamleider.id));
  }

  #schrijf(teamleider: Medewerker, handeling: string, objecttype: 'team' | 'melding', objectId: string) {
    return this.audit.schrijf(teamleider.gemeente, {
      actor: teamleider.id,
      actortype: 'medewerker',
      handeling,
      objecttype,
      objectId,
      doel: DOEL,
    });
  }
}
