import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, equals, isFalse, isTrue } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import {
  AantalTeBeoordelenStukken,
  BeoordeelMetEigenBijdrage,
  BerekenDeBijstand,
  BiedTerugvorderingAan,
  BiedToekenningAan,
  DeBerekendeBijstand,
  DeStandVanDeBetaling,
  DeTerugvorderingMetDeReden,
  DeToekenningMetDeBerekening,
  GeefDeBetalingVrij,
  LegLagereEigenBijdrageVast,
  LegVastHoeDeGemeenteRekent,
  SluitHetBijstandsdossier,
  StaatInDeEigenWerkvoorraad,
  WatSluitenTegenhoudt,
} from '../dsl/bijstand-toekennen.ts';
import { StelBijstandsbesluitVast, VoegBesluitVanDeRaadToe } from '../dsl/inkomen.ts';
import { LegVast } from '../dsl/werkvoorraad.ts';
import { TESTBEHEER, TIMEOUT_PER_INLOG_MS } from './serenity.ts';

// Stappen voor bijzondere-bijstand-toekennen.feature (R-063 tot en met R-071 van inkomen); de andere stappen staan in inkomen.stappen.ts. Alleen de DSL.

/** Een stap die hoogstens 25 seconden op het betaalproces wacht, en zelf ook kan inloggen. */
const MET_WACHTEN = { timeout: TIMEOUT_PER_INLOG_MS + 30_000 };

Given('gemeente {string} heeft vastgelegd hoe zij bijzondere bijstand berekent', (gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(LegVastHoeDeGemeenteRekent(gemeente)),
);

Given('uitkeringsadministrateur {string} werkt voor gemeente {string}', (naam: string, gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(LegVast(naam, gemeente)),
);

When(
  '{string} een eigen bijdrage van {int} euro overneemt en alle vragen van de beoordeling met ja beantwoordt',
  (consulent: string, euro: number) => actorCalled(consulent).attemptsTo(BeoordeelMetEigenBijdrage(euro)),
);

When('{string} de bijzondere bijstand berekent', (consulent: string) =>
  actorCalled(consulent).attemptsTo(BerekenDeBijstand()),
);

Then('komt de berekening uit op {int} euro bijzondere bijstand', (euro: number) =>
  actorCalled(TESTBEHEER).attemptsTo(Ensure.that(DeBerekendeBijstand(), equals<number | null>(euro))),
);

When('{string} die toekenning van bijzondere bijstand aanbiedt', (consulent: string) =>
  actorCalled(consulent).attemptsTo(BiedToekenningAan()),
);

async function kenToe(consulent: string, besluitvormer: string, euro: number): Promise<void> {
  await actorCalled(consulent).attemptsTo(
    BeoordeelMetEigenBijdrage(euro),
    BerekenDeBijstand(),
    Ensure.that(DeBerekendeBijstand(), equals<number | null>(euro)),
    BiedToekenningAan(),
  );
  await actorCalled(besluitvormer).attemptsTo(StelBijstandsbesluitVast());
}

Given(
  '{string} en {string} hebben {int} euro bijzondere bijstand toegekend',
  { timeout: 2 * TIMEOUT_PER_INLOG_MS },
  kenToe,
);

Given(
  '{string} en {string} hebben {int} euro bijzondere bijstand toegekend, en {string} heeft de betaling vrijgegeven',
  { timeout: 3 * TIMEOUT_PER_INLOG_MS },
  async (consulent: string, besluitvormer: string, euro: number, administrateur: string) => {
    await kenToe(consulent, besluitvormer, euro);
    await actorCalled(administrateur).attemptsTo(GeefDeBetalingVrij());
  },
);

Then(
  'leest {string} dat de gemeente {int} euro bijzondere bijstand toekent, met de motivering en de berekening',
  (inwoner: string, euro: number) =>
    actorCalled(inwoner).attemptsTo(Ensure.that(DeToekenningMetDeBerekening(euro), isTrue())),
);

When('{string} de betaling van die bijzondere bijstand vrijgeeft', (administrateur: string) =>
  actorCalled(administrateur).attemptsTo(GeefDeBetalingVrij()),
);

const isBetaald = (consulent: string) =>
  actorCalled(consulent).attemptsTo(Ensure.that(DeStandVanDeBetaling(), equals<string | null>('uitgevoerd')));
Then('ziet {string} dat die bijzondere bijstand is betaald', MET_WACHTEN, isBetaald);
Given('{string} ziet dat die bijzondere bijstand is betaald', MET_WACHTEN, isBetaald);

When('{string} een nieuw besluit van de Raad stuurt', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(VoegBesluitVanDeRaadToe()),
);

Then('ziet {string} dat er een nieuw stuk is om te beoordelen', (consulent: string) =>
  actorCalled(consulent).attemptsTo(Ensure.that(AantalTeBeoordelenStukken(), equals(1))),
);

When(
  '{string} uit dat stuk een eigen bijdrage van {int} euro overneemt, en een teruggave van {int} euro vastlegt',
  (consulent: string, eigenBijdrage: number, teruggave: number) =>
    actorCalled(consulent).attemptsTo(LegLagereEigenBijdrageVast(eigenBijdrage, teruggave)),
);

When('{string} aanbiedt om {int} euro bijzondere bijstand terug te vorderen', (consulent: string, euro: number) =>
  actorCalled(consulent).attemptsTo(BiedTerugvorderingAan(euro)),
);

Then(
  'leest {string} dat de gemeente {int} euro bijzondere bijstand terugvordert, en waarom',
  (inwoner: string, euro: number) =>
    actorCalled(inwoner).attemptsTo(Ensure.that(DeTerugvorderingMetDeReden(euro), isTrue())),
);

Then(
  'kan {string} dat dossier bijzondere bijstand niet sluiten, omdat de betaling nog niet is uitgevoerd',
  (consulent: string) =>
    actorCalled(consulent).attemptsTo(
      Ensure.that(WatSluitenTegenhoudt(), equals<readonly string[]>(['betaling niet uitgevoerd'])),
    ),
);

When('{string} dat dossier bijzondere bijstand sluit', (consulent: string) =>
  actorCalled(consulent).attemptsTo(SluitHetBijstandsdossier()),
);

Then('staat die aanvraag bijzondere bijstand niet meer in de werkvoorraad van {string}', (consulent: string) =>
  actorCalled(consulent).attemptsTo(Ensure.that(StaatInDeEigenWerkvoorraad(), isFalse())),
);
