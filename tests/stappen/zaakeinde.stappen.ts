import { contain, Ensure, equals, includes, isTrue, not } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import { Given, Then, When } from '@cucumber/cucumber';
import {
  DeDoorsturingBijDeBerichten,
  DeEigenAanvraag,
  deDoorsturing,
  DeSluitingBijDeBerichten,
  LegHetDoorsturenVast,
  OpenDeZaakWeer,
  ProbeerHetDoorsturenVastTeLeggen,
  RedenVanDeGeweigerdeHandeling,
  SluitDeZaakNaOverlijden,
  SluitDeZaakOmdatDeInwonerNietVerderWil,
} from '../dsl/aanvraag.ts';
import { AuditOverDeMeldingVan, meldingVan } from '../dsl/portaal.ts';
import { vandaag } from '../dsl/raadplegingen.ts';
import { AuditregelsOver, BekijkDeWerkvoorraad, MeldingenInDeWerkvoorraad } from '../dsl/werkvoorraad.ts';
import { bekend, laatste } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor "Doorsturen, sluiten en weer openen" in aanvragen-en-beschikken.feature (R-091 en R-092; ADR-0055). De voorgeschiedenis en de
// gedeelde stappen staan in aanvraag.stappen.ts. Alleen de DSL; geen HTTP, browser of database.

const geweigerdOmdat = (reden: string) =>
  actorCalled(bekend(laatste.consulent, 'wie het probeerde')).attemptsTo(
    Ensure.that(RedenVanDeGeweigerdeHandeling(), equals(reden)),
  );

/** Wat een consulent met de zaak deed, staat op de melding: er hoeft geen aanvraag te zijn. */
const opDeMelding = (gemeente: string, behandelaar: string, doel: string, ...handelingen: string[]) => {
  const melding = meldingVan(bekend(laatste.inwoner, 'inwoner van de zaak'));
  return actorCalled(TESTBEHEER).attemptsTo(
    ...handelingen.map((handeling) =>
      Ensure.that(AuditregelsOver(gemeente, behandelaar, melding), contain({ melding, handeling, doel })),
    ),
  );
};

When(
  '{string} vastlegt dat zij/hij de aanvraag van {string} vandaag naar een andere gemeente doorstuurde',
  (behandelaar: string, inwoner: string) => actorCalled(behandelaar).attemptsTo(LegHetDoorsturenVast(inwoner)),
);

When('{string} probeert de aanvraag van {string} door te sturen', (behandelaar: string, inwoner: string) => {
  laatste.consulent = behandelaar;
  return actorCalled(behandelaar).attemptsTo(ProbeerHetDoorsturenVastTeLeggen(inwoner));
});

Then('wordt dat geweigerd omdat het besluit bij een ander ligt', () => geweigerdOmdat('besluit aangeboden'));
Then('wordt dat geweigerd omdat de zaak is gesloten', () => geweigerdOmdat('zaak gesloten'));

Then('leest {string} in een bericht naar welke gemeente haar/zijn aanvraag ging en waarom', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(Ensure.that(DeDoorsturingBijDeBerichten(), equals(deDoorsturing()))),
);

Then('leest {string} bij haar/zijn melding geen uiterste datum meer', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(
    Ensure.that(
      DeEigenAanvraag().as((a) => a !== null && a.uitersteDatum === null),
      isTrue(),
    ),
  ),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} het doorsturen heeft vastgelegd, met doel {string}',
  (gemeente: string, behandelaar: string, doel: string) => opDeMelding(gemeente, behandelaar, doel, 'doorsturen'),
);

When(
  '{string} de zaak van {string} sluit omdat zij/hij vandaag per telefoon zei dat zij/hij niet verder wil',
  (behandelaar: string, inwoner: string) =>
    actorCalled(behandelaar).attemptsTo(SluitDeZaakOmdatDeInwonerNietVerderWil(inwoner)),
);

Given(
  '{string} heeft de zaak van {string} gesloten omdat zij/hij is overleden',
  (behandelaar: string, inwoner: string) => actorCalled(behandelaar).attemptsTo(SluitDeZaakNaOverlijden(inwoner)),
);

When('{string} de zaak van {string} weer opent', (behandelaar: string, inwoner: string) =>
  actorCalled(behandelaar).attemptsTo(OpenDeZaakWeer(inwoner)),
);

Then('leest {string} in een bericht waarom de zaak is gesloten en dat een aanvraag nog kan', (inwoner: string) => {
  const sluiting = DeSluitingBijDeBerichten().as((s) => {
    if (s === null) throw new Error(`${inwoner} heeft geen bericht dat de zaak is gesloten`);
    return s;
  });
  return actorCalled(inwoner).attemptsTo(
    Ensure.that(sluiting.geslotenOp, equals(vandaag())),
    Ensure.that(sluiting.reden, includes('per telefoon weten dat u niet verder wilt')),
    Ensure.that(sluiting.daarna, includes('nog steeds een aanvraag doen')),
  );
});

Then('heeft {string} geen bericht dat de zaak is gesloten', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(Ensure.that(DeSluitingBijDeBerichten(), equals(null))),
);

Then(
  'staat de melding van {string} niet meer in de werkvoorraad van {string}',
  (inwoner: string, behandelaar: string) =>
    actorCalled(behandelaar).attemptsTo(
      BekijkDeWerkvoorraad(),
      Ensure.that(MeldingenInDeWerkvoorraad(), not(contain(meldingVan(inwoner)))),
    ),
);

Then(
  'staat in de audittrail van gemeente {string} dat de zaak door de aanvraag van {string} weer openging',
  (gemeente: string, inwoner: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(
        AuditOverDeMeldingVan(gemeente, inwoner),
        contain({ handeling: 'zaak heropenen', doel: 'aanvraag doen', door: 'de cliënt' }),
      ),
    ),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} de zaak heeft gesloten en weer geopend',
  (gemeente: string, behandelaar: string) =>
    opDeMelding(gemeente, behandelaar, 'besluit voorbereiden', 'zaak sluiten', 'zaak heropenen'),
);
