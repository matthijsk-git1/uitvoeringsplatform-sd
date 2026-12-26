import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, contain } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import {
  AuditOverAfwezigheidIn,
  type Dag,
  LegAfwezigheidVast,
  LegDeLaatsteDagVast,
  ProbeerAfwezigheidVastTeLeggen,
  RuimDeAfwezigheidOpNaHetScenario,
} from '../dsl/afwezigheid.ts';
import { MerkDeAudittrail, NieuweAuditregelsVan } from '../dsl/contactmoment.ts';
import { bekend, laatste } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor afwezigheid.feature (R-009, AUD-069). De verdeelregel en het team dat de meldingen uit het portaal krijgt, staan in
// melden.stappen.ts en verdelen.stappen.ts; de andere teams in teamwerkvoorraad.stappen.ts. Alleen de DSL; geen HTTP of database.

const TEAM = '(?:dat team|"([^"]+)")';

async function legVast(teamleider: string, team: string | null, consulent: string, vanaf: Dag): Promise<void> {
  laatste.consulent = teamleider;
  // Alleen wat Tara hierna in de audittrail zet, telt: in een gedeelde omgeving staan er al regels over Fatima.
  await actorCalled(TESTBEHEER).attemptsTo(
    RuimDeAfwezigheidOpNaHetScenario(consulent),
    MerkDeAudittrail((beheer) => beheer.gemeenteVan(teamleider)),
  );
  await actorCalled(teamleider).attemptsTo(LegAfwezigheidVast(team, consulent, vanaf));
}

Given(
  new RegExp(
    `^"([^"]+)" heeft in ${TEAM} vastgelegd dat "([^"]+)" vanaf (vandaag|gisteren) afwezig is, zonder laatste dag$`,
  ),
  legVast,
);

When(
  new RegExp(`^"([^"]+)" in ${TEAM} vastlegt dat "([^"]+)" vanaf (vandaag|gisteren) afwezig is, zonder laatste dag$`),
  legVast,
);

When(
  new RegExp(`^"([^"]+)" in ${TEAM} vastlegt dat (vandaag|gisteren) de laatste dag van "([^"]+)" was$`),
  (teamleider: string, team: string | null, dag: Dag, consulent: string) =>
    actorCalled(teamleider).attemptsTo(LegDeLaatsteDagVast(team, consulent, dag)),
);

When(
  '{string} probeert in {string} vast te leggen dat {string} vanaf vandaag afwezig is',
  async (wie: string, team: string, consulent: string) => {
    laatste.consulent = wie;
    laatste.team = team;
    laatste.poging = 'afwezigheid vastleggen';
    await actorCalled(TESTBEHEER).attemptsTo(RuimDeAfwezigheidOpNaHetScenario(consulent));
    await actorCalled(wie).attemptsTo(ProbeerAfwezigheidVastTeLeggen(team, consulent, 'vandaag'));
  },
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} de afwezigheid heeft vastgelegd, met doel {string}',
  (gemeente: string, teamleider: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(NieuweAuditregelsVan(gemeente, teamleider), contain({ handeling: 'afwezigheid vastleggen', doel })),
    ),
);

/** De weigering staat op het team, niet op de consulent (dreigingsmodel `verdelen.md`). */
export const afwezigheidGeweigerdInDeAudit = (gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(
      AuditOverAfwezigheidIn(gemeente, bekend(laatste.consulent, 'teamleider'), bekend(laatste.team, 'team')),
      contain({ handeling: 'afwezigheid vastleggen geweigerd', doel: 'werk verdelen' }),
    ),
  );
