import { Given, Then, When } from '@cucumber/cucumber';
import { contain, Ensure, equals, includes, isTrue } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import {
  AantalBesluitenVanDeRaad,
  AuditOverDeBijstandsaanvraag,
  BerichtNoemtDezelfdeDatums,
  BeslisdatumVanBijstandHoortBijDeOntvangst,
  BijstandStaatBijDeEigenZaken,
  HetAntwoordOpDeBijstandsaanvraag,
  HetAntwoordOpEenOnbekendeBijstandsaanvraag,
  LaatAanvragenVoorBijstandToe,
  OntvangstVanBijstandIsVandaag,
  VervolgInDeBevestiging,
  VoegBesluitVanDeRaadToe,
  VraagBijstandAan,
} from '../dsl/inkomen.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor bijzondere-bijstand-aanvragen.feature (R-060 tot en met R-062 en R-072 van inkomen). De inwoners uit de achtergrond staan in
// melden.stappen.ts. Alleen de DSL; geen HTTP, browser of database. Een scenario gaat over één aanvraag.

const testbeheer = () => actorCalled(TESTBEHEER);

Given('gemeente {string} neemt aanvragen voor bijzondere bijstand aan', (gemeente: string) =>
  testbeheer().attemptsTo(LaatAanvragenVoorBijstandToe(gemeente)),
);

Given('{string} heeft bijzondere bijstand aangevraagd zonder het besluit van de Raad', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(VraagBijstandAan(), Ensure.that(AantalBesluitenVanDeRaad(), equals(0))),
);

When('{string} bijzondere bijstand aanvraagt met berichten via het portaal', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(VraagBijstandAan({ berichtenViaHetPortaal: true })),
);

When('{string} bijzondere bijstand aanvraagt en met een partner woont', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(VraagBijstandAan({ metPartner: true })),
);

Then('noemt de bevestiging voor {string} vandaag als dag van ontvangst en de uiterste beslisdatum', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(
    Ensure.that(OntvangstVanBijstandIsVandaag(), isTrue()),
    Ensure.that(BeslisdatumVanBijstandHoortBijDeOntvangst(), isTrue()),
  ),
);

Then('zegt de bevestiging voor {string} dat een medewerker de aanvraag behandelt', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(
    Ensure.that(VervolgInDeBevestiging(), includes('Een medewerker van de gemeente behandelt uw aanvraag')),
  ),
);

Then('staat de aanvraag bijzondere bijstand bij de zaken van {string}', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(Ensure.that(BijstandStaatBijDeEigenZaken(), isTrue())),
);

Then('vindt {string} de ontvangstbevestiging van die aanvraag bij de berichten', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(Ensure.that(BerichtNoemtDezelfdeDatums(), isTrue())),
);

When('{string} het besluit van de Raad bij die aanvraag toevoegt', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(VoegBesluitVanDeRaadToe()),
);

Then('staat het besluit van de Raad bij die aanvraag van {string}', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(Ensure.that(AantalBesluitenVanDeRaad(), equals(1))),
);

// De poging zelf: het antwoord vergelijkt de stap erna, die het verzoek nog eens doet.
When('{string} die aanvraag bijzondere bijstand probeert te openen', async (inwoner: string) => {
  await actorCalled(inwoner).answer(HetAntwoordOpDeBijstandsaanvraag());
});

/** Wat hier niet mag, is niet te onderscheiden van wat niet bestaat; het is dus precies hetzelfde antwoord. */
Then(
  'krijgt {string} hetzelfde antwoord als bij een aanvraag bijzondere bijstand die niet bestaat',
  async (inwoner: string) =>
    actorCalled(inwoner).attemptsTo(
      Ensure.that(
        HetAntwoordOpDeBijstandsaanvraag(),
        equals(await actorCalled(inwoner).answer(HetAntwoordOpEenOnbekendeBijstandsaanvraag())),
      ),
    ),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} de aanvraag bijzondere bijstand niet mocht openen',
  (gemeente: string, wie: string) =>
    testbeheer().attemptsTo(
      Ensure.that(
        AuditOverDeBijstandsaanvraag(gemeente, wie),
        contain({ handeling: 'raadplegen geweigerd', doel: 'bijstand zaak volgen' }),
      ),
    ),
);
