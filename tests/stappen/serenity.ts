import { After, AfterAll, Before, setDefaultTimeout } from '@cucumber/cucumber';
import { Cast, configure } from '@serenity-js/core';
import { ConsoleReporter } from '@serenity-js/console-reporter';
import { BeheerTestgegevensViaDeDatabase, sluitDatabases } from '../drivers/database/testgegevens-via-de-database.ts';
import { WerkMetHetPlatformViaDeApi } from '../drivers/api/werk-via-de-api.ts';
import {
  bewaarSporen,
  cspSchendingen,
  LANGSTE_WACHT_OP_INLOGLIMIET_MS,
  sluitBrowser,
  sluitContexten,
  WerkMetHetPlatformViaDeBrowser,
} from '../drivers/browser/werk-via-de-browser.ts';
import { VraagJeugdhulpInHetPortaalViaDeApi, WerkMetJeugdViaDeApi } from '../drivers/api/jeugd-via-de-api.ts';
import {
  VraagJeugdhulpInHetPortaalViaDeBrowser,
  WerkMetJeugdViaDeBrowser,
} from '../drivers/browser/jeugd-via-de-browser.ts';
import { BehandelBijstandViaDeApi, VraagBijstandInHetPortaalViaDeApi } from '../drivers/api/inkomen-via-de-api.ts';
import {
  BehandelBijstandViaDeBrowser,
  VraagBijstandInHetPortaalViaDeBrowser,
} from '../drivers/browser/inkomen-via-de-browser.ts';
import { BeheerInkomenstestgegevensViaDeDatabase } from '../drivers/database/inkomenstestgegevens.ts';
import { BeheerJeugdtestgegevensViaDeDatabase } from '../drivers/database/jeugdtestgegevens.ts';
import { GebruikHetPortaalViaDeApi } from '../drivers/api/portaal-via-de-api.ts';
import { GebruikHetPortaalViaDeBrowser } from '../drivers/browser/portaal-via-de-browser.ts';
import { nieuwScenario as nieuwDriverScenario } from '../drivers/context.ts';
import { nieuwScenario as nieuwAanvraagScenario } from '../dsl/aanvraag.ts';
import { nieuwScenario as nieuwArchiefScenario } from '../dsl/archief.ts';
import { nieuwScenario as nieuwBeheerScenario } from '../dsl/beheer.ts';
import { nieuwScenario as nieuwBerichtenScenario } from '../dsl/berichten.ts';
import { nieuwScenario as nieuwContactmomentScenario } from '../dsl/contactmoment.ts';
import { nieuwScenario as nieuwDocumentenScenario } from '../dsl/documenten.ts';
import { nieuwScenario as nieuwGoedkeurenScenario } from '../dsl/goedkeuren.ts';
import { nieuwScenario as nieuwInkomenScenario } from '../dsl/inkomen.ts';
import { nieuwScenario as nieuwInrichtingScenario } from '../dsl/inrichting.ts';
import { nieuwScenario as nieuwJeugdScenario } from '../dsl/jeugd.ts';
import { nieuwScenario as nieuwMijnTeamsScenario } from '../dsl/mijn-teams.ts';
import { nieuwScenario as nieuwPortaalScenario } from '../dsl/portaal.ts';
import { nieuwScenario as nieuwRaadplegingenScenario } from '../dsl/raadplegingen.ts';
import { nieuwScenario as nieuwToewijzingScenario } from '../dsl/toewijzing.ts';
import { nieuwScenario as nieuwVerslagScenario } from '../dsl/verslag.ts';
import { nieuwScenario as nieuwVersiesScenario } from '../dsl/versies.ts';
import { nieuwScenario as nieuwDslScenario } from '../dsl/werkvoorraad.ts';
import { nieuwScenario as nieuwZaakScenario } from '../dsl/zaak.ts';
import { nieuwScenario as nieuwStappenScenario, scenario } from './gedeeld.ts';

// De cast: "Testbeheer" zet testgegevens klaar en leest de audit; iedereen anders werkt via de API of
// via de browser: als consulent of teamleider in de werkplek, of als inwoner in het portaal (ADR-0006,
// ADR-0016, ADR-0026). Wat iemand mag, bepaalt de API, niet de cast.
// DRIVER=browser kiest de browser; zonder DRIVER de API.
export const TESTBEHEER = 'Testbeheer';
const viaDeBrowser = process.env['DRIVER'] === 'browser';

configure({
  actors: Cast.where((actor) =>
    actor.name === TESTBEHEER
      ? actor.whoCan(
          new BeheerTestgegevensViaDeDatabase(),
          new BeheerJeugdtestgegevensViaDeDatabase(),
          new BeheerInkomenstestgegevensViaDeDatabase(),
        )
      : viaDeBrowser
        ? actor.whoCan(
            new WerkMetHetPlatformViaDeBrowser(actor.name),
            new GebruikHetPortaalViaDeBrowser(actor.name),
            new WerkMetJeugdViaDeBrowser(actor.name),
            new VraagJeugdhulpInHetPortaalViaDeBrowser(actor.name),
            new VraagBijstandInHetPortaalViaDeBrowser(actor.name),
            new BehandelBijstandViaDeBrowser(actor.name),
          )
        : actor.whoCan(
            new WerkMetHetPlatformViaDeApi(actor.name),
            new GebruikHetPortaalViaDeApi(actor.name),
            new WerkMetJeugdViaDeApi(actor.name),
            new VraagJeugdhulpInHetPortaalViaDeApi(actor.name),
            new VraagBijstandInHetPortaalViaDeApi(actor.name),
            new BehandelBijstandViaDeApi(actor.name),
          ),
  ),
  crew: [ConsoleReporter.fromJSON({ theme: 'auto' })],
});

// Een stap krijgt 30 seconden. Via de browser kan een stap die inlogt eerst op de inloglimiet van de BFF moeten
// wachten (M4); die wachttijd komt erbij, anders breekt Cucumber de stap af terwijl de driver nog netjes wacht. De
// limiet is gedeeld: elk scenario dat naar de browser gaat, logt in en telt mee (LES-0011, LES-0016).
const STAP_MS = 30_000;
/** De time-out van een stap die hoogstens één keer inlogt. */
export const TIMEOUT_PER_INLOG_MS = viaDeBrowser ? STAP_MS + LANGSTE_WACHT_OP_INLOGLIMIET_MS : STAP_MS;
setDefaultTimeout(TIMEOUT_PER_INLOG_MS);

Before(({ pickle }) => {
  scenario.bestand = pickle.uri.split('/').pop() ?? '';
  nieuwDriverScenario();
  nieuwDslScenario();
  nieuwPortaalScenario();
  nieuwVerslagScenario();
  nieuwVersiesScenario();
  nieuwZaakScenario();
  nieuwDocumentenScenario();
  nieuwContactmomentScenario();
  nieuwBeheerScenario();
  nieuwBerichtenScenario();
  nieuwMijnTeamsScenario();
  nieuwRaadplegingenScenario();
  nieuwAanvraagScenario();
  nieuwArchiefScenario();
  nieuwToewijzingScenario();
  nieuwInrichtingScenario();
  nieuwGoedkeurenScenario();
  nieuwJeugdScenario();
  nieuwInkomenScenario();
  nieuwStappenScenario();
});

// Wat een scenario verandert (een extra rol in Keycloak, een verdeelregel of lidmaatschap van het
// portaalteam, de lidmaatschappen van de teams van het scenario; bij Jeugd wat de gezagsbron zegt, de laatste dag van
// een product en de leden van het Jeugdteam), gaat er na elk scenario weer af, ook als het scenario faalt.
After(() => new BeheerTestgegevensViaDeDatabase().ruimOp());
After(() => new BeheerJeugdtestgegevensViaDeDatabase().ruimOp());
After(() => new BeheerInkomenstestgegevensViaDeDatabase().ruimOp());

// Werkt de werkplek alleen door de CSP te schenden, dan faalt het scenario (LES-0006). Bij een
// fout, ook zo'n schending, de trace en schermafdrukken van de browser bewaren (BROWSER_SPOREN).
// Eén hook: Cucumber draait After-hooks in omgekeerde volgorde.
After(async ({ pickle, result }) => {
  const gevonden = cspSchendingen();
  await bewaarSporen(pickle.name, result?.status === 'FAILED' || gevonden.length > 0);
  // Daarna dicht: elke actor heeft per scenario een eigen context, en open contexten stapelen zich anders op.
  await sluitContexten();
  if (gevonden.length > 0) throw new Error(`Schending van de CSP in de werkplek:\n${gevonden.join('\n')}`);
});

AfterAll(async () => {
  await sluitDatabases();
  await sluitBrowser();
});
