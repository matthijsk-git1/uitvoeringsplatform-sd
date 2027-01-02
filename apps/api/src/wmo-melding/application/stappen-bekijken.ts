import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { wachtOpStukken } from '../../afwijzen/domain/aanvulling.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Signaalgrensrij } from '../../signaalgrens/domain/signaalgrens.js';
import {
  GEEN_TERMIJN,
  type GeplaatsteZaak,
  overzichtVan,
  type Stappenoverzicht as Overzicht,
  type Staptermijn,
  type ZakenInStap as Zaken,
  zakenIn,
} from '../../doorlooptijd/application/stappen.js';
import type { Begin } from '../../doorlooptijd/domain/stap.js';
import { terugblikVanaf } from '../../doorlooptijd/domain/terugblik.js';
import { ligtIn, type Stap, type StapWachtOp, WACHT_OP_PER_STAP, zichtbareStappen } from '../domain/stap.js';
import { isKlaar, toonstatus } from '../domain/status.js';
import { teamsAlsTeamleider } from '../domain/team.js';
import { type AfgerondeZaak, trajectAntwoord, trajectTotBesluit } from '../domain/verloop.js';
import type { AuditSchrijver, MeldingGegevens, Medewerker, TeamsLezer } from './poorten.js';
import { GeenTeamleider } from './teamwerkvoorraad-bekijken.js';
import { TeamNietGevonden } from './werk-overdragen.js';
import { regelVoor, type WerkvoorraadRegel } from './werkvoorraad-regel.js';

// R-083 en R-086 Waar ligt het werk (docs/context/wmo-melding/regels.md; ADR-0053): per team en per stap hoeveel zaken er liggen, hoelang de langst
// wachtende en hoelang de stap duurde bij wat klaar is, en van één stap de zaken zelf. Nooit per medewerker: geen naam, geen intern ID en geen filter op consulent.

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

/** Wat er klaar is sinds een dag: besluiten die bekend werden, en toewijzingen die de aanbieder goedkeurde. */
export interface AfgerondeZaken {
  readonly besluiten: readonly (AfgerondeZaak & { readonly team: string })[];
  readonly antwoorden: readonly {
    readonly team: string;
    readonly bekendOp: Kalenderdatum;
    readonly goedgekeurdOp: Kalenderdatum;
  }[];
}

export interface StappenLezer {
  /** De meldingen van deze teams waar nog iets op wacht, ook een afgeronde met een open taak of zonder antwoord van de aanbieder. */
  bijTeams(gemeente: GemeenteId, teams: readonly string[]): Promise<Zaakmomenten[]>;
  afgerond(gemeente: GemeenteId, teams: readonly string[], vanaf: Kalenderdatum): Promise<AfgerondeZaken>;
  teamnamen(gemeente: GemeenteId, teams: readonly string[]): Promise<{ readonly id: string; readonly naam: string }[]>;
  /** Toetst de gemeente vandaag elk besluit (R-029 van wmo-aanvraag)? */
  toetst(gemeente: GemeenteId): Promise<boolean>;
  signaalgrenzen(gemeente: GemeenteId): Promise<Signaalgrensrij[]>;
}

export type Stappenoverzicht = Overzicht<Stap, StapWachtOp>;

type Termijnnaam = WerkvoorraadRegel['termijn'];
type Status = NonNullable<WerkvoorraadRegel['termijnstatus']>;
export type ZakenInStap = Zaken<Stap, Termijnnaam, Status>;

const DOEL: Doel = 'termijnen bewaken';

const dag = (tijdstip: string | null) => (tijdstip === null ? null : dagInNederland(tijdstip));

function beginVan({ melding, momenten }: Zaakmomenten, vandaag: Kalenderdatum): Begin<Stap> | null {
  const wacht = wachtOpStukken(melding.aanvulling, vandaag);
  return ligtIn({
    afgerond: isKlaar(toonstatus(melding)),
    toegewezen: melding.toegewezenAan !== null,
    ontvangenOp: kalenderdatum(melding.meldingsdatum),
    eersteConsulentOp: dag(momenten.eersteConsulent),
    zonderConsulentSinds: dag(momenten.zonderConsulentSinds),
    verslagOp: dag(momenten.laatsteVerstrekking),
    aanvraagOp: (melding.aanvraagdatum ?? null) === null ? null : kalenderdatum(melding.aanvraagdatum ?? ''),
    stukkenGevraagdOp: wacht?.einde === null ? wacht.gevraagdOp : null,
    stilstandTot: wacht?.einde ?? null,
    besluitWachtOp: melding.besluitWachtOp ?? null,
    aanbiedingOp: dag(momenten.aanbieding),
    teVersturenSinds: dag(momenten.teVersturenSinds),
    openTaakSinds: dag(momenten.openTaakSinds),
    wachtOpAanbiederSinds: dag(momenten.wachtOpAanbiederSinds),
  });
}

const geplaatst =
  (vandaag: Kalenderdatum) =>
  (z: Zaakmomenten): GeplaatsteZaak<Stap> & Zaakmomenten => ({
    ...z,
    id: z.melding.id,
    team: z.melding.team,
    zaaknummer: z.melding.zaaknummer,
    begin: beginVan(z, vandaag),
  });

/** Bij een afgeronde of gesloten zaak loopt er geen termijn meer. */
function termijnVan(
  melding: MeldingGegevens,
  peildatum: Kalenderdatum,
  grenzen: readonly Signaalgrensrij[],
): Staptermijn<Termijnnaam, Status> {
  if (isKlaar(toonstatus(melding))) return GEEN_TERMIJN;
  const { termijn, einddatum, termijnstatus, resterendeDagen } = regelVoor(melding, peildatum, grenzen);
  return { termijn, einddatum, termijnstatus, resterendeDagen };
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
    if (eigen.length === 0) return { peildatum, terugblikVanaf: terugblikVanaf(peildatum), teams: [] };
    const { gemeente } = teamleider;
    const zaken = await this.lezer.bijTeams(gemeente, eigen);
    const gemeenteToetst = await this.lezer.toetst(gemeente);
    const namen = (await this.lezer.teamnamen(gemeente, eigen)).filter((t) => eigen.includes(t.id));
    const zichtbaar = (aanwezig: ReadonlySet<Stap>) => zichtbareStappen(gemeenteToetst, aanwezig);
    const klaar = await this.lezer.afgerond(gemeente, eigen, terugblikVanaf(peildatum));
    const afgerond = {
      totBesluit: klaar.besluiten.map((z) => ({ team: z.team, traject: trajectTotBesluit(z) })),
      naBesluit: klaar.antwoorden.map((a) => ({
        team: a.team,
        traject: trajectAntwoord(a.bekendOp, a.goedgekeurdOp),
      })),
    };
    const overzicht = overzichtVan(
      namen,
      zaken.map(geplaatst(this.vandaag())),
      afgerond,
      zichtbaar,
      WACHT_OP_PER_STAP,
      peildatum,
    );
    for (const { id } of overzicht.teams) await this.#schrijf(teamleider, 'stappen raadplegen', 'team', id);
    return overzicht;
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
    const vanHetTeam = (await this.lezer.bijTeams(gemeente, [team])).filter((z) => z.melding.team === team);
    const gevonden = zakenIn(vanHetTeam.map(geplaatst(this.vandaag())), stap, peildatum, (z) =>
      termijnVan(z.melding, peildatum, grenzen),
    );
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
