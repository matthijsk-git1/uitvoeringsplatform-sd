import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, contain, equals, includes, not } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import {
  AuditOverDeStappenVan,
  BekijkDeZakenInDeStap,
  BekijkWaarHetWerkLigt,
  DuurVanDeStap,
  LegKlareZakenBijTeam,
  ProbeerDeZakenInDeStapTeBekijken,
  StandVanDeStap,
  TekstBijDeZakenInDeStap,
  ZakenInDeStap,
} from '../dsl/waar-ligt-het-werk.ts';
import { AuditregelsVanDeEigenGemeente } from '../dsl/werkvoorraad.ts';
import { achtergrond, bekend, laatste, raadpleegdoel } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor waar-ligt-het-werk.feature (R-083 en R-086, ADR-0053). Alleen de DSL; geen HTTP of database.

const DOEL = 'termijnen bewaken';

const teamleider = () => actorCalled(bekend(laatste.consulent, 'teamleider'));

Given(
  /^bij "([^"]+)" werden op (\d{4}-\d{2}-\d{2}) zaken bekend met een onderzoek van ([\d, en]+) dagen$/,
  (team: string, bekendOp: string, dagen: string) =>
    actorCalled(TESTBEHEER).attemptsTo(LegKlareZakenBijTeam(team, bekendOp, dagen.match(/\d+/g)?.map(Number) ?? [])),
);

When('{string} bekijkt waar het werk van {string} ligt', (medewerker: string, team: string) => {
  laatste.consulent = medewerker;
  laatste.team = team;
  return actorCalled(medewerker).attemptsTo(BekijkWaarHetWerkLigt(team));
});

When('{string} de zaken van {string} in de stap {string} bekijkt', (medewerker: string, team: string, stap: string) => {
  laatste.consulent = medewerker;
  laatste.team = team;
  raadpleegdoel.set(medewerker, DOEL);
  return actorCalled(medewerker).attemptsTo(BekijkDeZakenInDeStap(team, stap));
});

When(
  '{string} probeert de zaken van {string} in de stap {string} te bekijken',
  (medewerker: string, team: string, stap: string) => {
    laatste.consulent = medewerker;
    laatste.team = team;
    laatste.poging = 'stap bekijken';
    return actorCalled(medewerker).attemptsTo(ProbeerDeZakenInDeStapTeBekijken(team, stap));
  },
);

Then(
  /^(?:ligt|liggen) er (\d+) (?:zaak|zaken) in de stap "([^"]+)", de langst wachtende al (\d+) dagen$/,
  (aantal: string, stap: string, dagen: string) =>
    teamleider().attemptsTo(
      Ensure.that(StandVanDeStap(stap), equals({ aantal: Number(aantal), langstWachtend: Number(dagen) })),
    ),
);

Then(
  'duurde de stap {string} meestal {int} dagen, en bij 9 van de 10 zaken hoogstens {int} dagen',
  (stap: string, meestal: number, negenVanTien: number) =>
    teamleider().attemptsTo(Ensure.that(DuurVanDeStap(stap), equals({ meestal, negenVanTien }))),
);

Then('staat er bij de stap {string} dat het te weinig zaken zijn', (stap: string) =>
  teamleider().attemptsTo(Ensure.that(DuurVanDeStap(stap), equals(null))),
);

Then('ligt er niets in de stap {string}', (stap: string) =>
  teamleider().attemptsTo(Ensure.that(StandVanDeStap(stap), equals({ aantal: 0, langstWachtend: null }))),
);

Then(
  'ziet zij in deze volgorde zaak {string} van {int} dagen en zaak {string} van {int} dagen',
  (eerste: string, dagenEerste: number, tweede: string, dagenTweede: number) =>
    teamleider().attemptsTo(
      Ensure.that(
        ZakenInDeStap(),
        equals([
          { melding: eerste, dagen: dagenEerste },
          { melding: tweede, dagen: dagenTweede },
        ]),
      ),
    ),
);

Then('staat er niet bij welke consulent de zaak heeft', () =>
  teamleider().attemptsTo(
    ...achtergrond.consulenten.map((naam) => Ensure.that(TekstBijDeZakenInDeStap(), not(includes(naam)))),
  ),
);

Then('staat in de audittrail dat {string} de stappen van {string} bekeek', (medewerker: string, team: string) =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(
      AuditOverDeStappenVan(null, medewerker, team),
      contain({ handeling: 'stappen raadplegen', doel: DOEL }),
    ),
  ),
);

Then('staat er niets in de audittrail over {string} bij melding {string}', (medewerker: string, melding: string) =>
  actorCalled(TESTBEHEER).attemptsTo(Ensure.that(AuditregelsVanDeEigenGemeente(medewerker, melding), equals([]))),
);

/** De weigering staat op het team: een zaak is er niet geraadpleegd (dreigingsmodel `werkvoorraad.md`). */
export const stapBekijkenGeweigerdInDeAudit = (gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(
      AuditOverDeStappenVan(gemeente, bekend(laatste.consulent, 'teamleider'), bekend(laatste.team, 'team')),
      contain({ handeling: 'stappen raadplegen geweigerd', doel: DOEL }),
    ),
  );
