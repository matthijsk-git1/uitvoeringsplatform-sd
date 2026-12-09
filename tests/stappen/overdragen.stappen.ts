import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, contain, equals, isTrue } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import {
  AantalOvergedragen,
  AuditOverDeMelding,
  AuditOverHetTeam,
  DraagWerkOver,
  OverdrachtenOpMeldingenDoor,
  ProbeerWerkOverTeDragen,
} from '../dsl/overdragen.ts';
import { AuditregelsOver, HeeftEenTijdstip, LegMeldingBijTeam } from '../dsl/werkvoorraad.ts';
import { bekend, laatste } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor overdragen.feature (R-010, R-022, C-R06; ADR-0027). De teams, lidmaatschappen en meldingen bij een team
// staan in teamwerkvoorraad.stappen.ts; "is melding … toegewezen aan", de taak voor de overdracht en de termijn in
// herverdelen.stappen.ts. Alleen de DSL; geen HTTP of database.

/** Het doel van overdragen in de audit, zoals bij herverdelen (C-R06). */
const DOEL = 'werk verdelen';

// Een afgeronde melding gaat bij overdragen niet over (C-R06, GC-047).
Given(
  'melding {string} bij {string} is toegewezen aan {string} en afgerond',
  (melding: string, team: string, consulent: string) =>
    actorCalled(TESTBEHEER).attemptsTo(LegMeldingBijTeam(melding, team, consulent, null, true)),
);

When(
  '{string} het werk van {string} in {string} overdraagt aan {string} met reden {string}',
  (teamleider: string, van: string, team: string, naar: string, reden: string) => {
    laatste.consulent = teamleider;
    laatste.team = team;
    return actorCalled(teamleider).attemptsTo(DraagWerkOver(team, van, naar, reden));
  },
);

const probeer = (
  wie: string,
  van: string,
  team: string,
  naar: string,
  reden: string | null,
  toelichting: string | null,
) => {
  laatste.consulent = wie;
  laatste.team = team;
  laatste.poging = 'overdragen';
  return actorCalled(wie).attemptsTo(ProbeerWerkOverTeDragen(team, van, naar, reden, toelichting));
};

When(
  '{string} probeert het werk van {string} in {string} over te dragen aan {string} zonder reden',
  (wie: string, van: string, team: string, naar: string) => probeer(wie, van, team, naar, null, null),
);
When(
  '{string} probeert het werk van {string} in {string} over te dragen aan {string} met reden {string} zonder toelichting',
  (wie: string, van: string, team: string, naar: string, reden: string) => probeer(wie, van, team, naar, reden, null),
);
When(
  '{string} probeert het werk van {string} in {string} over te dragen aan {string} met reden {string}',
  (wie: string, van: string, team: string, naar: string, reden: string) => probeer(wie, van, team, naar, reden, null),
);

// R-010, C-R06: zonder werk dat niet is afgerond, noemt de overdracht geen melding.
Then('zijn er nul meldingen overgedragen', () =>
  actorCalled(bekend(laatste.consulent, 'teamleider')).attemptsTo(Ensure.that(AantalOvergedragen(), equals(0))),
);

// C-R06 (4b): per overgedragen melding een auditregel "overdragen" met doel "werk verdelen".
Then(
  'staat in de audittrail van gemeente {string} dat {string} melding {string} heeft overgedragen, met doel {string} en tijdstip',
  (gemeente: string, teamleider: string, melding: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(AuditregelsOver(gemeente, teamleider, melding), contain({ melding, handeling: 'overdragen', doel })),
      Ensure.that(HeeftEenTijdstip(teamleider, melding, 'overdragen'), isTrue()),
    ),
);

// GC-047: geen auditregel voor een afgeronde melding, van wie dan ook.
Then(
  'staat er niets over melding {string} in de audittrail van gemeente {string}',
  (melding: string, gemeente: string) =>
    actorCalled(TESTBEHEER).attemptsTo(Ensure.that(AuditOverDeMelding(gemeente, melding), equals([]))),
);

// T6: zonder de rol teamleider een weigering zonder auditregel. Op de actor, en daarbinnen op het team als object of
// een handeling die met "overdragen" begint; niet op de actor alleen, want die heeft in een gedeelde omgeving ook
// andere regels (LES-0011; review #278, K2).
Then(
  'staat er niets over het overdragen in {string} in de audittrail van gemeente {string}',
  (team: string, gemeente: string) => {
    const wie = bekend(laatste.consulent, 'medewerker');
    return actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(AuditOverHetTeam(gemeente, wie, team), equals([])),
      Ensure.that(OverdrachtenOpMeldingenDoor(gemeente, wie), equals([])),
    );
  },
);

/** Na een geweigerde overdracht: de auditregel "overdragen geweigerd" op het team (R-010; ADR-0027). */
export const overdragenGeweigerdInDeAudit = (gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(
      AuditOverHetTeam(gemeente, bekend(laatste.consulent, 'teamleider'), bekend(laatste.team, 'team')),
      contain({ handeling: 'overdragen geweigerd', doel: DOEL }),
    ),
  );
