import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, contain, equals, not } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import {
  BekijkDeTeamwerkvoorraad,
  GeefOokDeRolConsulent,
  HaalUitTeam,
  HandelingenVan,
  LegMeldingBijTeam,
  LegVast,
  MaakLid,
  MeldingenInDeWerkvoorraad,
  ProbeerMeldingOpTePakken,
  RichtTeamIn,
  StatusVolgensDeGemeente,
} from '../dsl/werkvoorraad.ts';
import { bekend, laatste, raadpleegdoel } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor teamwerkvoorraad.feature (ADR-0020). De stappen die het met werkvoorraad.feature
// deelt, staan in werkvoorraad.stappen.ts. Alleen de DSL; geen HTTP of database.

Given('teamleider {string} werkt voor gemeente {string}', (teamleider: string, gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(LegVast(teamleider, gemeente)),
);

Given('{string} werkt ook als consulent voor gemeente {string}', (medewerker: string, gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(LegVast(medewerker, gemeente), GeefOokDeRolConsulent(medewerker)),
);

Given('{string} is een team van gemeente {string}', (team: string, gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(RichtTeamIn(team, gemeente)),
);

Given('{string} is teamleider van {string}', (medewerker: string, team: string) =>
  actorCalled(TESTBEHEER).attemptsTo(MaakLid(medewerker, team, 'teamleider')),
);

Given('{string} is consulent in {string}', (medewerker: string, team: string) =>
  actorCalled(TESTBEHEER).attemptsTo(MaakLid(medewerker, team, 'consulent')),
);

Given('{string} heeft {string} verlaten', (medewerker: string, team: string) =>
  actorCalled(TESTBEHEER).attemptsTo(HaalUitTeam(medewerker, team)),
);

Given(
  /^melding "([^"]+)"(?: van (\d{4}-\d{2}-\d{2}))? bij "([^"]+)" is toegewezen aan "([^"]+)"$/,
  (melding: string, meldingsdatum: string | null, team: string, consulent: string) =>
    actorCalled(TESTBEHEER).attemptsTo(LegMeldingBijTeam(melding, team, consulent, meldingsdatum)),
);

Given(
  /^melding "([^"]+)"(?: van (\d{4}-\d{2}-\d{2}))? bij "([^"]+)" is aan niemand toegewezen$/,
  (melding: string, meldingsdatum: string | null, team: string) =>
    actorCalled(TESTBEHEER).attemptsTo(LegMeldingBijTeam(melding, team, null, meldingsdatum)),
);

When('{string} de teamwerkvoorraad bekijkt', (teamleider: string) => {
  laatste.consulent = teamleider;
  raadpleegdoel.set(teamleider, 'teamwerkvoorraad bekijken');
  return actorCalled(teamleider).attemptsTo(BekijkDeTeamwerkvoorraad());
});

When('{string} probeert melding {string} op te pakken', (medewerker: string, melding: string) => {
  laatste.consulent = medewerker;
  laatste.melding = melding;
  laatste.poging = 'oppakken';
  return actorCalled(medewerker).attemptsTo(ProbeerMeldingOpTePakken(melding));
});

Then('is haar/zijn teamwerkvoorraad leeg', () =>
  actorCalled(bekend(laatste.consulent, 'teamleider')).attemptsTo(Ensure.that(MeldingenInDeWerkvoorraad(), equals([]))),
);

// Elke melding begint als nieuw (R-004, S2); niet veranderd is dus nog steeds nieuw.
Then('is de status van melding {string} niet veranderd', (melding: string) =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(StatusVolgensDeGemeente(bekend(laatste.consulent, 'medewerker'), melding), equals('nieuw')),
  ),
);

Then('staat er geen raadpleging in de audittrail van gemeente {string}', (gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(HandelingenVan(gemeente, bekend(laatste.consulent, 'medewerker')), not(contain('raadplegen'))),
  ),
);
