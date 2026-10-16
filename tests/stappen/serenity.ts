import { AfterAll, Before, setDefaultTimeout } from '@cucumber/cucumber';
import { Cast, configure } from '@serenity-js/core';
import { ConsoleReporter } from '@serenity-js/console-reporter';
import { BeheerTestgegevensViaDeDatabase, sluitDatabases } from '../drivers/database/testgegevens-via-de-database.ts';
import { WerkMetHetPlatformViaDeApi } from '../drivers/api/werk-via-de-api.ts';
import { nieuwScenario as nieuwDriverScenario } from '../drivers/context.ts';
import { nieuwScenario as nieuwDslScenario } from '../dsl/werkvoorraad.ts';

// De cast: "Testbeheer" zet testgegevens klaar en leest de audit; iedereen anders is een
// consulent die via de API werkt (ADR-0016). Een browserdriver kan hier later bij.
export const TESTBEHEER = 'Testbeheer';

configure({
  actors: Cast.where((actor) =>
    actor.name === TESTBEHEER
      ? actor.whoCan(new BeheerTestgegevensViaDeDatabase())
      : actor.whoCan(new WerkMetHetPlatformViaDeApi(actor.name)),
  ),
  crew: [ConsoleReporter.fromJSON({ theme: 'auto' })],
});

setDefaultTimeout(30_000);

Before(() => {
  nieuwDriverScenario();
  nieuwDslScenario();
});

AfterAll(async () => {
  await sluitDatabases();
});
