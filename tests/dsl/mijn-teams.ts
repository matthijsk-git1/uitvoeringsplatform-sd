import { Interaction, Question } from '@serenity-js/core';
import { type EigenTeam, WerkMetHetPlatform } from './poorten.ts';
import { voornaam } from './beheer.ts';
import { legPogingVast } from './werkvoorraad.ts';

// Taken en vragen voor de eigen teams van de teamleider (R-022; ADR-0034), in domeintaal (screenplay). Geen HTTP- of
// browserdetails (.claude/rules/testen.md). De drivers geven alleen de teams van dit scenario, nooit "alle teams" of
// "de enige": een teamleider kan in een gedeelde omgeving ook teams uit de demo hebben (LES-0011).

type Wie = { readonly name: string };

// Per scenario: wat elke teamleider zag toen ze haar teams bekeek.
const gezien = new Map<string, readonly EigenTeam[]>();
export function nieuwScenario(): void {
  gezien.clear();
}

const teamsDieZeZag = (actor: Wie): readonly EigenTeam[] => {
  const teams = gezien.get(actor.name);
  if (!teams) throw new Error(`${actor.name} heeft haar teams niet bekeken`);
  return teams;
};

export const BekijkMijnTeams = () =>
  Interaction.where('#actor bekijkt haar teams', async (actor) => {
    const teams = await WerkMetHetPlatform.as(actor).mijnTeams();
    if (teams === 'geweigerd') throw new Error(`${actor.name} mocht de eigen teams niet bekijken`);
    gezien.set(actor.name, teams);
    legPogingVast(actor, 'getoond');
  });

/** Een poging die kan worden geweigerd: zonder de rol teamleider (T6). */
export const ProbeerMijnTeamsTeBekijken = () =>
  Interaction.where('#actor probeert haar teams te bekijken', async (actor) => {
    const teams = await WerkMetHetPlatform.as(actor).mijnTeams();
    if (teams !== 'geweigerd') gezien.set(actor.name, teams);
    legPogingVast(actor, teams === 'geweigerd' ? 'geweigerd' : 'getoond');
  });

/** De teams van dit scenario die de teamleider zag, bij hun naam uit de specificatie. */
export const TeamsDieZeZag = () =>
  Question.about('de teams die de teamleider zag', (actor) => teamsDieZeZag(actor).map((t) => t.team));

/** De consulenten (voornaam, op volgorde) van een team zoals de teamleider het zag; null is een consulent zonder naam. */
export const ConsulentenDieZeZag = (team: string) =>
  Question.about(`de consulenten van ${team} die de teamleider zag`, (actor) => {
    const gevonden = teamsDieZeZag(actor).find((t) => t.team === team);
    if (!gevonden) throw new Error(`${team} staat niet bij de teams van ${actor.name}`);
    return gevonden.consulenten.map(voornaam).sort((a, b) => (a ?? '').localeCompare(b ?? ''));
  });
