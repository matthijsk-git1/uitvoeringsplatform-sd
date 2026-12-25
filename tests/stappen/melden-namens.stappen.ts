import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, contain, equals, isTrue, not } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import {
  AuditOverDeMeldingHeeftEenTijdstip,
  AuditOverDeMeldingVan,
  MeldingenBijDeEigenZaken,
  MeldtNamens,
  ProbeerDeMeldingTeBekijkenVan,
  ProbeerTeMeldenNamens,
  StatusVanDeEigenZaak,
  meldingVan,
} from '../dsl/portaal.ts';
import { IngevuldeOnderwerpen, ProbeerHetVerslagTeLezen, ZEVEN_ONDERWERPEN, verslagVan } from '../dsl/verslag.ts';
import { MerkDeAudittrail, NieuweAuditregelsVan } from '../dsl/contactmoment.ts';
import { achtergrond, laatste } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor melden-namens-een-ander.feature (R-005, R-007, R-014; ADR-0024 P3 en P6). Alleen via de API: het portaal
// biedt melden namens een ander niet aan (ALLEEN_VIA_DE_API in tests/scenarios.ts). "De melding van" de melder is de
// melding die hij namens een ander deed; het verslag erbij heet ook naar de melder (de stappen in verslag.stappen.ts).
// Alleen de DSL; geen HTTP of database.

const meldNamens = (melder: string, cliënt: string, instemming: boolean) => {
  laatste.inwoner = melder;
  return actorCalled(melder).attemptsTo(MeldtNamens(cliënt, instemming));
};

When('{string} zich meldt namens {string} zonder in te stemmen met berichten via het portaal', (m: string, c: string) =>
  meldNamens(m, c, false),
);
// De instemming geldt voor de melder zelf, nooit voor de cliënt (R-007).
Given('{string} heeft zich gemeld namens {string} en ingestemd met berichten via het portaal', (m: string, c: string) =>
  meldNamens(m, c, true),
);

// Er komt geen melding. Testbeheer merkt daarom de audittrail vlak voor de poging, zoals bij een contactmoment (LES-0011).
When('{string} probeert zich te melden namens {string}', async (melder: string, cliënt: string) => {
  laatste.consulent = melder;
  const inwoner = achtergrond.inwoners.find((i) => i.naam === melder);
  if (inwoner === undefined) throw new Error(`Het scenario noemt niet waar ${melder} woont`);
  await actorCalled(TESTBEHEER).attemptsTo(MerkDeAudittrail(inwoner.gemeente));
  await actorCalled(melder).attemptsTo(ProbeerTeMeldenNamens(cliënt));
});

// GC-222: de auditregel van de weigering, met de inlog van de melder als actor.
Then(
  'staat in de audittrail van gemeente {string} dat {string} probeerde te melden namens een ander, met doel {string}',
  (gemeente: string, melder: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(NieuweAuditregelsVan(gemeente, melder), contain({ handeling: 'melding indienen geweigerd', doel })),
    ),
);

// R-007: de lijst van eigen meldingen toont alleen meldingen waarin de inwoner cliënt is.
Then(
  'staat de melding van {string} bij de zaken van {string} met de status {string}',
  (melder: string, cliënt: string, status: string) =>
    actorCalled(cliënt).attemptsTo(Ensure.that(StatusVanDeEigenZaak(melder), equals(status))),
);

Then(
  /^ziet "([^"]+)" de melding die (?:zij|hij) namens "[^"]+" deed niet bij (?:haar|zijn) eigen zaken$/,
  (melder: string) =>
    actorCalled(melder).attemptsTo(Ensure.that(MeldingenBijDeEigenZaken(), not(contain(meldingVan(melder))))),
);

// GC-024: een auditregel "melding indienen" met de melder als actor; de melder is niet de cliënt.
Then(
  'staat in de audittrail van gemeente {string} dat {string} namens een ander een melding heeft ingediend, met doel {string} en tijdstip',
  (gemeente: string, melder: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(
        AuditOverDeMeldingVan(gemeente, melder),
        contain({ handeling: 'melding indienen', doel, door: 'een ander' }),
      ),
      Ensure.that(AuditOverDeMeldingHeeftEenTijdstip(gemeente, melder, 'melding indienen'), isTrue()),
    ),
);

// GC-026: de inhoud ziet alleen de cliënt; de weigering staat op de melding (de soort poging "portaal").
When(/^"([^"]+)" probeert de melding die (?:zij|hij) namens "[^"]+" deed te bekijken$/, (melder: string) => {
  laatste.consulent = melder;
  laatste.inwoner = melder;
  laatste.poging = 'portaal';
  return actorCalled(melder).attemptsTo(ProbeerDeMeldingTeBekijkenVan(melder));
});

// GC-066: de weigering staat op het verslag, met het doel "eigen zaak volgen", zoals bij een document van een ander.
When(
  /^"([^"]+)" probeert het verslag te lezen bij de melding die (?:zij|hij) namens "[^"]+" deed$/,
  (melder: string) => {
    laatste.consulent = melder;
    laatste.inwoner = melder;
    laatste.melding = verslagVan(melder);
    laatste.poging = 'document';
    return actorCalled(melder).attemptsTo(ProbeerHetVerslagTeLezen(melder));
  },
);

// R-014: de cliënt leest het verslag bij de melding die een ander namens hem deed.
Then(
  /^leest "([^"]+)" het verslag bij de melding die "([^"]+)" namens (?:hem|haar) deed$/,
  (cliënt: string, melder: string) =>
    actorCalled(cliënt).attemptsTo(Ensure.that(IngevuldeOnderwerpen(melder), equals([...ZEVEN_ONDERWERPEN]))),
);
