import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, contain } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import { AuditOverDeMeldingVan, MaakLidVanHetPortaalteam } from '../dsl/portaal.ts';
import {
  GeefEenLatereToewijzing,
  MaakAlleConsulentenAfwezig,
  MaakDatNooitIsIngelogd,
  MaakDeOpenstaandeMeldingen,
  MaakVandaagAfwezig,
  WijsToe,
} from '../dsl/verdelen.ts';
import { bekend, laatste } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor toewijzen-en-verdelen.feature (R-009, R-010; C-R02 tot en met C-R04, ADR-0027). De verdeelregel, de
// teamleider van het portaalteam, melden en de werkvoorraad staan in melden.stappen.ts; teams, de peildatum en de
// toewijzing, de taak, de termijn en de audit van herverdelen in teamwerkvoorraad.stappen.ts, werkvoorraad.stappen.ts
// en herverdelen.stappen.ts. Alleen de DSL; geen HTTP of database. "Dat team" is het team dat de meldingen uit het
// portaal krijgt (het standaardteam, ADR-0020).

// --- De stand in het team (testgegevens, voor de duur van het scenario) ---

Given('{string} is consulent in het team dat die meldingen krijgt', (consulent: string) =>
  actorCalled(TESTBEHEER).attemptsTo(MaakLidVanHetPortaalteam(consulent, 'consulent')),
);

Given('{string} en {string} hebben in dat team evenveel openstaande meldingen', (eerste: string, tweede: string) =>
  actorCalled(TESTBEHEER).attemptsTo(MaakDeOpenstaandeMeldingen(eerste, tweede, 'evenveel')),
);

Given('{string} heeft in dat team minder openstaande meldingen dan {string}', (eerste: string, tweede: string) =>
  actorCalled(TESTBEHEER).attemptsTo(MaakDeOpenstaandeMeldingen(eerste, tweede, 'minder')),
);

Given(/^"([^"]+)" kreeg (?:haar|zijn) laatste toewijzing later dan "([^"]+)"$/, (eerste: string, tweede: string) =>
  actorCalled(TESTBEHEER).attemptsTo(GeefEenLatereToewijzing(eerste, tweede)),
);

Given('{string} is vandaag afwezig', (medewerker: string) =>
  actorCalled(TESTBEHEER).attemptsTo(MaakVandaagAfwezig(medewerker)),
);

// AUD-018: een account dat niet bestaat, bijvoorbeeld door een typefout in het ID, logt nooit in.
Given('{string} logde nog nooit in', (medewerker: string) =>
  actorCalled(TESTBEHEER).attemptsTo(MaakDatNooitIsIngelogd(medewerker)),
);

// Het team van de verdeelregel die het scenario zette ("meldingen uit het portaal in gemeente … worden verdeeld").
Given('alle consulenten in dat team zijn vandaag afwezig', () =>
  actorCalled(TESTBEHEER).attemptsTo(MaakAlleConsulentenAfwezig()),
);

// C-R03: de melding blijft bij het team, zonder consulent; één auditregel van de systeemactor.
Then(
  'staat in de audittrail van gemeente {string} dat het systeem de melding zonder consulent heeft toegewezen, met doel {string}',
  (gemeente: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(
        AuditOverDeMeldingVan(gemeente, bekend(laatste.inwoner, 'inwoner')),
        contain({ handeling: 'toewijzen zonder consulent', doel, door: 'het systeem' }),
      ),
    ),
);

// --- De teamleider wijst toe (R-010) ---

When(
  '{string} melding {string} toewijst aan {string} met reden {string} en toelichting {string}',
  (teamleider: string, melding: string, naar: string, reden: string, toelichting: string) => {
    laatste.consulent = teamleider;
    laatste.melding = melding;
    return actorCalled(teamleider).attemptsTo(WijsToe(melding, naar, reden, toelichting));
  },
);
