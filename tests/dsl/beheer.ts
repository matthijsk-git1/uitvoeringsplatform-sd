import { Interaction, Question } from '@serenity-js/core';
import {
  BeheerTestgegevens,
  type Beheerweigering,
  type Geschiedenisregel,
  type LidOpNaam,
  type Teamrol,
  type Teamwijziging,
  type UitkomstBeheer,
  WerkMetHetPlatform,
} from './poorten.ts';
import { MerkDeAudittrail } from './contactmoment.ts';
import { legPogingVast } from './werkvoorraad.ts';

// Taken en vragen voor het beheer van teams en medewerkers (R-023; ADR-0035), in domeintaal (screenplay). Geen HTTP-
// of browserdetails (.claude/rules/testen.md). Een team heet bij zijn naam uit de specificatie; de drivers kijken alleen
// naar de teams van dit scenario (LES-0011). "Die medewerker" is de medewerker die in dit scenario is toegevoegd.

type Wie = { readonly name: string };

// Per scenario: de laatste uitkomst per actor, wat de beheerder zag, de teams van de teamleider en de nieuwe medewerker.
const uitkomsten = new Map<string, UitkomstBeheer>();
const gezien = new Map<string, readonly { team: string; leden: readonly LidOpNaam[] }[]>();
const gelezen = new Map<string, readonly Teamwijziging[]>();
let nieuweMedewerker: string | undefined;
export function nieuwScenario(): void {
  uitkomsten.clear();
  gezien.clear();
  gelezen.clear();
  nieuweMedewerker = undefined;
}

const dieMedewerker = (): string => {
  if (!nieuweMedewerker) throw new Error('Er is in dit scenario geen medewerker toegevoegd');
  return nieuweMedewerker;
};

/** De voornaam bij een weergavenaam ("Fatima Synthetisch" -> "Fatima"): zo heten de medewerkers in de specificatie. */
export const voornaam = (naam: string | null): string | null => naam?.split(' ')[0] ?? null;

export const legVast = (actor: Wie, uitkomst: UitkomstBeheer): void => {
  uitkomsten.set(actor.name, uitkomst);
  legPogingVast(actor, uitkomst === 'gelukt' ? 'getoond' : 'geweigerd');
};

export const moetLukken = (actor: Wie, wat: string, uitkomst: UitkomstBeheer): void => {
  legVast(actor, uitkomst);
  if (uitkomst !== 'gelukt') throw new Error(`${actor.name} kon niet ${wat}: ${uitkomst.geweigerd}`);
};

// Taken

export const BekijkDeTeams = () =>
  Interaction.where('#actor bekijkt de teams', async (actor) => {
    gezien.set(actor.name, await WerkMetHetPlatform.as(actor).teamsVanDeGemeente());
  });

export const BekijkDeLaatsteWijzigingen = (team: string) =>
  Interaction.where(`#actor bekijkt de laatste wijzigingen van ${team}`, async (actor) => {
    gelezen.set(actor.name, await WerkMetHetPlatform.as(actor).laatsteWijzigingen(team));
  });

export const MaakEenTeam = (team: string) =>
  Interaction.where(`#actor maakt ${team}`, async (actor) =>
    moetLukken(actor, `${team} aanmaken`, await WerkMetHetPlatform.as(actor).maakTeam(team)),
  );

export const ProbeerEenTeamZonderNaamAanTeMaken = () =>
  Interaction.where('#actor probeert een team zonder naam aan te maken', async (actor) =>
    legVast(actor, await WerkMetHetPlatform.as(actor).maakTeam('')),
  );

export const ProbeerTeHernoemen = (team: string, nieuweNaam: string) =>
  Interaction.where(`#actor probeert ${team} te hernoemen`, async (actor) =>
    legVast(actor, await WerkMetHetPlatform.as(actor).hernoemTeam(team, nieuweNaam)),
  );

export const ProbeerNieuweMeldingenTeLatenBinnenkomen = (team: string) =>
  Interaction.where(`#actor probeert nieuwe meldingen bij ${team} te laten binnenkomen`, async (actor) =>
    legVast(actor, await WerkMetHetPlatform.as(actor).laatNieuweMeldingenBinnenkomen(team)),
  );

export const VoegLidToe = (medewerker: string, team: string, rol: Teamrol) =>
  Interaction.where(`#actor maakt ${medewerker} ${rol} in ${team}`, async (actor) =>
    moetLukken(actor, `${medewerker} toevoegen`, await WerkMetHetPlatform.as(actor).voegLidToe(team, medewerker, rol)),
  );

export const ProbeerLidToeTeVoegen = (medewerker: string, team: string, rol: Teamrol) =>
  Interaction.where(`#actor probeert ${medewerker} ${rol} te maken in ${team}`, async (actor) =>
    legVast(actor, await WerkMetHetPlatform.as(actor).voegLidToe(team, medewerker, rol)),
  );

export const BeeindigLidmaatschap = (medewerker: string, team: string, rol: Teamrol) =>
  Interaction.where(`#actor beëindigt het lidmaatschap van ${medewerker} als ${rol} in ${team}`, async (actor) =>
    moetLukken(
      actor,
      `het lidmaatschap van ${medewerker} beëindigen`,
      await WerkMetHetPlatform.as(actor).beeindigLidmaatschap(team, medewerker, rol),
    ),
  );

export const ProbeerLidmaatschapTeBeeindigen = (medewerker: string, team: string, rol: Teamrol) =>
  Interaction.where(`#actor probeert het lidmaatschap van ${medewerker} in ${team} te beëindigen`, async (actor) =>
    legVast(actor, await WerkMetHetPlatform.as(actor).beeindigLidmaatschap(team, medewerker, rol)),
  );

export const VoegEenMedewerkerToe = (naam: string) =>
  Interaction.where(`#actor voegt een medewerker toe`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).voegMedewerkerToe(naam);
    if ('geweigerd' in uitkomst) return moetLukken(actor, 'een medewerker toevoegen', uitkomst);
    legVast(actor, 'gelukt');
    nieuweMedewerker = uitkomst.medewerker;
  });

export const WijzigDeNaamVanDieMedewerker = (naam: string) =>
  Interaction.where(`#actor wijzigt de naam van die medewerker`, async (actor) =>
    moetLukken(
      actor,
      'de naam wijzigen',
      await WerkMetHetPlatform.as(actor).wijzigNaamVanMedewerker(dieMedewerker(), naam),
    ),
  );

/** Met Testbeheer, vóór een handeling op een lidmaatschap: de medewerker staat in de gemeente, met zijn naam. */
export const ZorgDatHijBekendIs = (medewerker: string) =>
  Interaction.where(`#actor zorgt dat ${medewerker} bekend is als medewerker`, (actor) =>
    BeheerTestgegevens.as(actor).isBekendAlsMedewerker(medewerker),
  );

/** Waar een poging over gaat: een team (de audittrail van zijn gemeente) of de medewerker zelf (die van de eigen). */
export type Merkplek = { readonly team: string } | { readonly medewerker: string };

/** Met Testbeheer, vlak voor een poging: merkt de audittrail van de gemeente waar de poging over gaat. */
export const MerkDeAudittrailBij = (waar: Merkplek) =>
  MerkDeAudittrail((beheer) =>
    'team' in waar ? beheer.gemeenteVanTeam(waar.team) : beheer.gemeenteVan(waar.medewerker),
  );

// Vragen

/** Waarom de laatste poging van de actor werd geweigerd; "doorgegaan" als ze niet werd geweigerd. */
export const RedenVanDeWeigering = () =>
  Question.about('de reden van de weigering', (actor): Beheerweigering | 'doorgegaan' => {
    const uitkomst = uitkomsten.get(actor.name);
    if (!uitkomst) throw new Error(`${actor.name} heeft in dit scenario niets beheerd`);
    return uitkomst === 'gelukt' ? 'doorgegaan' : uitkomst.geweigerd;
  });

/** De namen uit de specificatie van de teams die de beheerder zag. */
export const TeamsDieDeBeheerderZag = () =>
  Question.about('de teams die de beheerder zag', (actor) => {
    const teams = gezien.get(actor.name);
    if (!teams) throw new Error(`${actor.name} heeft de teams nog niet bekeken`);
    return teams.map((t) => t.team);
  });

/**
 * De leden van een team zoals de beheerder ze zag: wie (de voornaam uit de weergavenaam) en de rol, op volgorde van
 * wie. Een lid zonder naam heet null: dan zag de beheerder het niet op naam.
 */
export const LedenZoalsDeBeheerderZeZag = (team: string) =>
  Question.about(`de leden van ${team} zoals de beheerder ze zag`, (actor) => {
    const gevonden = gezien.get(actor.name)?.find((t) => t.team === team);
    if (!gevonden) throw new Error(`${actor.name} zag ${team} niet`);
    return gevonden.leden
      .map((l) => ({ wie: voornaam(l.naam), rol: l.rol }))
      .sort((a, b) => (a.wie ?? '').localeCompare(b.wie ?? ''));
  });

const laatsteVan = (actor: Wie): Teamwijziging => {
  const laatste = gelezen.get(actor.name)?.[0];
  if (!laatste) throw new Error(`${actor.name} zag geen wijzigingen`);
  return laatste;
};

/** De bovenste van de wijzigingen die de beheerder zag. */
export const LaatsteWijziging = () =>
  Question.about('de laatste wijziging van het team', (actor): Omit<Teamwijziging, 'opNaam'> => {
    const { wat, lid, rol, door } = laatsteVan(actor);
    return { wat, lid, rol, door };
  });

/** Wie de bovenste wijziging deed, als er een naam bij staat; anders null. */
export const NaamBijDeLaatsteWijziging = () =>
  Question.about('de naam bij de laatste wijziging', (actor): string | null => {
    const { door, opNaam } = laatsteVan(actor);
    return opNaam ? door : null;
  });

/** De consulenten op naam (voornaam, op volgorde) van een eigen team van de teamleider (ADR-0034). */
export const ConsulentenVanEenEigenTeam = (team: string) =>
  Question.about(`de consulenten van ${team} bij de eigen teams`, async (actor) => {
    const teams = await WerkMetHetPlatform.as(actor).mijnTeams();
    if (teams === 'geweigerd') throw new Error(`${actor.name} mocht de eigen teams niet bekijken`);
    const gevonden = teams.find((t) => t.team === team);
    if (!gevonden) throw new Error(`${team} staat niet bij de teams van ${actor.name}`);
    return gevonden.consulenten.map(voornaam).sort((a, b) => (a ?? '').localeCompare(b ?? ''));
  });

export const IsLid = (medewerker: string, team: string, rol: Teamrol) =>
  Question.about(`of ${medewerker} ${rol} is in ${team}`, (actor) =>
    BeheerTestgegevens.as(actor).isLid(medewerker, team, rol),
  );

/** Het team in de database van de gemeente; zonder gemeente in die van het team zelf. */
export const TeamVolgensDeGemeente = (gemeente: string | null, team: string) =>
  Question.about(`${team} in ${gemeente ?? 'de eigen gemeente'}`, (actor) =>
    BeheerTestgegevens.as(actor).teamIn(gemeente, team),
  );

/** De naam van het team in de database van zijn gemeente, als naam uit de specificatie waar die van het scenario is. */
export const NaamVanHetTeam = (team: string) =>
  Question.about(`de naam van ${team}`, async (actor) => {
    const gevonden = await BeheerTestgegevens.as(actor).teamIn(null, team);
    if (!gevonden) throw new Error(`${team} bestaat niet in zijn gemeente`);
    return gevonden.naam;
  });

export const GeschiedenisVanTeam = (team: string) =>
  Question.about(`de geschiedenis van ${team}`, (actor): Promise<readonly Geschiedenisregel[]> =>
    BeheerTestgegevens.as(actor).geschiedenisVanTeam(team),
  );

/**
 * Of de geschiedenis van een team zegt dat de medewerker de rol had tot de beheerder het lidmaatschap beëindigde: een
 * regel `toevoegen` voor dat lidmaatschap, en daarna als laatste regel daarover `verwijderen` door de beheerder (BH5).
 */
export const WasLidTotBeeindigd = (team: string, medewerker: string, rol: Teamrol, beheerder: string) =>
  Question.about(`of ${medewerker} ${rol} was in ${team} tot ${beheerder} het beëindigde`, async (actor) => {
    const over = (await BeheerTestgegevens.as(actor).geschiedenisVanTeam(team)).filter(
      (r) => r.wat === 'lidmaatschap' && r.wie === medewerker && r.rol === rol,
    );
    const laatste = over.at(-1);
    return (
      laatste?.soort === 'verwijderen' &&
      laatste.door === beheerder &&
      over.slice(0, -1).some((r) => r.soort === 'toevoegen' || r.soort === 'beginstand')
    );
  });

export const NaamVanDieMedewerker = () =>
  Question.about('de naam van die medewerker', (actor) =>
    BeheerTestgegevens.as(actor).naamVanMedewerker(dieMedewerker()),
  );

/**
 * De naamswijzigingen in de geschiedenis van die medewerker: per regel `wijzigen` wie het deed, de naam ervoor en de
 * naam erna (BH6).
 */
export const NaamswijzigingenVanDieMedewerker = () =>
  Question.about('de naamswijzigingen van die medewerker', async (actor) => {
    const regels = await BeheerTestgegevens.as(actor).geschiedenisVanMedewerker(dieMedewerker());
    return regels.flatMap((r, i) =>
      r.soort === 'wijzigen' ? [{ door: r.door, van: regels[i - 1]?.naam ?? null, in: r.naam }] : [],
    );
  });

/** Waar een auditregel over gaat: een team, de lidmaatschappen van een team, of die medewerker. */
export type Beheerobject = { readonly team: string } | { readonly lid: string } | 'die medewerker';

/** De handelingen en doelen van een medewerker in de audittrail over een team, een lidmaatschap of die medewerker. */
export const AuditOverBeheer = (gemeente: string, medewerker: string, over: Beheerobject) =>
  Question.about(`de auditregels van ${medewerker} in ${gemeente} over het beheer`, async (actor) =>
    (
      await BeheerTestgegevens.as(actor).auditOverBeheer(
        gemeente,
        medewerker,
        over === 'die medewerker' ? { medewerker: dieMedewerker() } : over,
      )
    ).map(({ handeling, doel }) => ({ handeling, doel })),
  );

/** Of elke auditregel van de medewerker over het object een geldig tijdstip heeft (en er minstens één is). */
export const HeeftElkeBeheerregelEenTijdstip = (gemeente: string, medewerker: string, over: Beheerobject) =>
  Question.about(`of de auditregels van ${medewerker} over het beheer een tijdstip hebben`, async (actor) => {
    const regels = await BeheerTestgegevens.as(actor).auditOverBeheer(
      gemeente,
      medewerker,
      over === 'die medewerker' ? { medewerker: dieMedewerker() } : over,
    );
    return regels.length > 0 && regels.every((r) => r.tijdstip instanceof Date && !Number.isNaN(r.tijdstip.getTime()));
  });
