import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, contain, equals, isTrue } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import {
  DraagMeldingAanAnderTeamOver,
  HerverdeelMelding,
  IsToegewezenAan,
  LigtZonderConsulentBij,
  OpenTakenVoorDeOverdracht,
  ProbeerTeHerverdelen,
  ProbeerZonderRedenAanAnderTeamOverTeDragen,
  TaakVoorDeOverdracht,
  VorigeConsulentenBijDeOverdracht,
} from '../dsl/herverdelen.ts';
import { AuditregelsOver, BekijkDeTeamwerkvoorraad, EinddatumVan, HeeftEenTijdstip } from '../dsl/werkvoorraad.ts';
import { bekend, laatste } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor herverdelen.feature, herverdelen-aanvulling.feature en ander-team.feature (R-010, R-022; ADR-0027). De teams, lidmaatschappen en meldingen bij een team
// staan in teamwerkvoorraad.stappen.ts. Alleen de DSL; geen HTTP of database.

When(
  '{string} melding {string} herverdeelt naar {string} met reden {string}',
  (teamleider: string, melding: string, naar: string, reden: string) => {
    laatste.consulent = teamleider;
    laatste.melding = melding;
    return actorCalled(teamleider).attemptsTo(HerverdeelMelding(melding, naar, reden));
  },
);

// Als voorbereiding (herverdelen-aanvulling.feature): de teamleider herverdeelde al.
Given(
  '{string} heeft melding {string} herverdeeld naar {string} met reden {string}',
  (teamleider: string, melding: string, naar: string, reden: string) =>
    actorCalled(teamleider).attemptsTo(HerverdeelMelding(melding, naar, reden)),
);

const probeer = (wie: string, melding: string, naar: string, reden: string | null, toelichting: string | null) => {
  laatste.consulent = wie;
  laatste.melding = melding;
  laatste.poging = 'herverdelen';
  return actorCalled(wie).attemptsTo(ProbeerTeHerverdelen(melding, naar, reden, toelichting));
};

When(
  '{string} probeert melding {string} te herverdelen naar {string} zonder reden',
  (wie: string, m: string, n: string) => probeer(wie, m, n, null, null),
);
When(
  '{string} probeert melding {string} te herverdelen naar {string} met reden {string} zonder toelichting',
  (wie: string, m: string, n: string, reden: string) => probeer(wie, m, n, reden, null),
);
When(
  '{string} probeert melding {string} te herverdelen naar {string} met reden {string}',
  (wie: string, m: string, n: string, reden: string) => probeer(wie, m, n, reden, null),
);

Then('is melding {string} toegewezen aan {string}', (melding: string, consulent: string) =>
  actorCalled(TESTBEHEER).attemptsTo(Ensure.that(IsToegewezenAan(melding, consulent), isTrue())),
);
Then('is melding {string} nog steeds toegewezen aan {string}', (melding: string, consulent: string) =>
  actorCalled(TESTBEHEER).attemptsTo(Ensure.that(IsToegewezenAan(melding, consulent), isTrue())),
);

// De taak gaat naar de nieuwe consulent (R-010, ADR-0029).
// R-010: een geweigerde herverdeling verandert niets, ook geen taak.
Then('heeft {string} geen open taak voor de overdracht van melding {string}', (consulent: string, melding: string) =>
  actorCalled(consulent).attemptsTo(Ensure.that(OpenTakenVoorDeOverdracht(melding), equals(0))),
);

Then('heeft {string} een open taak voor de overdracht van melding {string}', (consulent: string, melding: string) =>
  actorCalled(consulent).attemptsTo(
    Ensure.that(TaakVoorDeOverdracht(melding), equals({ soort: 'overdracht', status: 'open', vanMij: true })),
  ),
);

// De testgegevens geven elk teamlid zijn synthetische naam (BeheerTestgegevens).
Then(
  'heeft {string} één open taak voor de overdracht van melding {string}, met {string} als vorige consulent',
  (consulent: string, melding: string, vorige: string) =>
    actorCalled(consulent).attemptsTo(
      Ensure.that(VorigeConsulentenBijDeOverdracht(melding), equals([`${vorige} Synthetisch`])),
    ),
);

// Herverdelen verandert de termijn niet (R-001, R-010); de teamleider ziet de termijn in de teamwerkvoorraad (T4).
Then(
  /^is de uiterste datum van het onderzoek van melding "([^"]+)" nog steeds (\d{4}-\d{2}-\d{2})$/,
  (melding: string, einddatum: string) =>
    actorCalled(bekend(laatste.consulent, 'teamleider')).attemptsTo(
      BekijkDeTeamwerkvoorraad(),
      Ensure.that(EinddatumVan(melding), equals(einddatum)),
    ),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} melding {string} heeft herverdeeld, met doel {string} en tijdstip',
  (gemeente: string, teamleider: string, melding: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(AuditregelsOver(gemeente, teamleider, melding), contain({ melding, handeling: 'herverdelen', doel })),
      Ensure.that(HeeftEenTijdstip(teamleider, melding, 'herverdelen'), isTrue()),
    ),
);

// --- Naar een ander team (ander-team.feature; AUD-017) ---

When(
  '{string} melding {string} overdraagt aan {string} met reden {string}',
  (teamleider: string, melding: string, team: string, reden: string) => {
    laatste.consulent = teamleider;
    laatste.melding = melding;
    return actorCalled(teamleider).attemptsTo(DraagMeldingAanAnderTeamOver(melding, team, reden));
  },
);

Given(
  '{string} heeft melding {string} overgedragen aan {string} met reden {string}',
  (teamleider: string, melding: string, team: string, reden: string) =>
    actorCalled(teamleider).attemptsTo(DraagMeldingAanAnderTeamOver(melding, team, reden)),
);

When(
  '{string} probeert melding {string} over te dragen aan {string} zonder reden',
  (teamleider: string, melding: string, team: string) => {
    laatste.consulent = teamleider;
    laatste.melding = melding;
    laatste.poging = 'aan ander team overdragen';
    return actorCalled(teamleider).attemptsTo(ProbeerZonderRedenAanAnderTeamOverTeDragen(melding, team));
  },
);

Then('ligt melding {string} bij {string}, zonder consulent', (melding: string, team: string) =>
  actorCalled(TESTBEHEER).attemptsTo(Ensure.that(LigtZonderConsulentBij(melding, team), isTrue())),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} melding {string} aan een ander team heeft overgedragen, met doel {string} en tijdstip',
  (gemeente: string, teamleider: string, melding: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(
        AuditregelsOver(gemeente, teamleider, melding),
        contain({ melding, handeling: 'aan ander team overdragen', doel }),
      ),
      Ensure.that(HeeftEenTijdstip(teamleider, melding, 'aan ander team overdragen'), isTrue()),
    ),
);
