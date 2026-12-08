import { Then, When } from '@cucumber/cucumber';
import { Ensure, contain, equals, not } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import { AuditOverBeheer } from '../dsl/beheer.ts';
import { BekijkMijnTeams, ConsulentenDieZeZag, ProbeerMijnTeamsTeBekijken, TeamsDieZeZag } from '../dsl/mijn-teams.ts';
import { bekend, laatste } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor mijn-teams.feature (R-022; ADR-0034). De achtergrond (teams, lidmaatschappen) en "staat er geen
// raadpleging in de audittrail" staan in teamwerkvoorraad.stappen.ts, "wordt dat geweigerd" in
// werkvoorraad.stappen.ts, en "dat ... team ... heeft geraadpleegd, met doel ... en tijdstip" in beheer.stappen.ts (R-005,
// ADR-0034: per team in het antwoord een auditregel `raadplegen`). Alleen de DSL; geen HTTP of database.

const opVolgorde = (namen: readonly string[]): string[] => [...namen].sort((a, b) => a.localeCompare(b));

When('{string} haar/zijn teams bekijkt', (teamleider: string) => {
  laatste.consulent = teamleider;
  return actorCalled(teamleider).attemptsTo(BekijkMijnTeams());
});

When('{string} probeert haar/zijn teams te bekijken', (medewerker: string) => {
  laatste.consulent = medewerker;
  return actorCalled(medewerker).attemptsTo(ProbeerMijnTeamsTeBekijken());
});

Then(
  'ziet zij/hij {string} met de consulenten {string} en {string}, op naam',
  (team: string, eerste: string, tweede: string) =>
    actorCalled(bekend(laatste.consulent, 'teamleider')).attemptsTo(
      Ensure.that(ConsulentenDieZeZag(team), equals(opVolgorde([eerste, tweede]))),
    ),
);

Then('ziet zij/hij {string} met de consulent {string}, op naam', (team: string, consulent: string) =>
  actorCalled(bekend(laatste.consulent, 'teamleider')).attemptsTo(
    Ensure.that(ConsulentenDieZeZag(team), equals([consulent])),
  ),
);

Then('ziet zij/hij {string}', (team: string) =>
  actorCalled(bekend(laatste.consulent, 'teamleider')).attemptsTo(Ensure.that(TeamsDieZeZag(), contain(team))),
);

Then('ziet zij/hij {string} niet', (team: string) =>
  actorCalled(bekend(laatste.consulent, 'teamleider')).attemptsTo(Ensure.that(TeamsDieZeZag(), not(contain(team)))),
);

Then('staat {string} niet bij de consulenten van {string}', (medewerker: string, team: string) =>
  actorCalled(bekend(laatste.consulent, 'teamleider')).attemptsTo(
    Ensure.that(ConsulentenDieZeZag(team), not(contain<string | null>(medewerker))),
  ),
);

// Niets van de teamleider over het team: geen raadpleging, en ook geen andere regel.
Then('staat er niets over {string} in de audittrail van gemeente {string}', (team: string, gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(AuditOverBeheer(gemeente, bekend(laatste.consulent, 'teamleider'), { team }), equals([])),
  ),
);
