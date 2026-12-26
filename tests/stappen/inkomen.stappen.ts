import { Given, Then, When } from '@cucumber/cucumber';
import { contain, Ensure, equals, includes, isFalse, isTrue } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import {
  AantalBesluitenVanDeRaad,
  AantalOntbrekendeStukken,
  AuditOverDeBijstandsaanvraag,
  BerichtNoemtDezelfdeDatums,
  BerichtNoemtDezelfdeLaatsteDag,
  BeslisdatumVanBijstandHoortBijDeOntvangst,
  BezwaarKanZesWeken,
  BiedAfwijzingAan,
  BiedNietBehandelenAan,
  DeAfwijzingMetDeReden,
  DeRedenVanTerugsturenKlopt,
  ErIsEenBijstandsbesluit,
  HetAntwoordOpVaststellen,
  HetBesluitStaatOokBijDeBerichten,
  LegVerzendingVanVandaagVast,
  StelBijstandsbesluitVast,
  StuurBijstandsbesluitTerug,
  BijstandStaatBijDeEigenZaken,
  GeefBijstandsaanvraagAan,
  HetAntwoordAanEenMedewerker,
  HetAntwoordOpDeBijstandsaanvraag,
  HetAntwoordOpEenOnbekendeBijstandsaanvraag,
  LaatAanvragenVoorBijstandToe,
  LaatDeTermijnVoorHetBewijsVoorbijgaan,
  NietBehandeldOmHetBewijs,
  OntvangenStukken,
  OntvangstVanBijstandIsVandaag,
  PakBijstandsaanvraagOp,
  VervolgInDeBevestiging,
  VoegBesluitVanDeRaadToe,
  VraagBijstandAan,
  VraagOmStukken,
  ZetInHetTeamVanInkomen,
} from '../dsl/inkomen.ts';
import { TESTBEHEER, TIMEOUT_PER_INLOG_MS } from './serenity.ts';

// Stappen voor bijzondere-bijstand-*.feature (R-060 tot en met R-063, R-068 en R-072 van inkomen). De inwoners uit de achtergrond staan in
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

// bijzondere-bijstand-behandelen.feature

Given(
  'gemeente {string} heeft een team van Inkomen met teamleider {string} en consulent {string}',
  (gemeente: string, teamleider: string, consulent: string) =>
    testbeheer().attemptsTo(ZetInHetTeamVanInkomen(gemeente, teamleider, consulent)),
);

Given('{string} heeft bijzondere bijstand aangevraagd met berichten via het portaal', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(VraagBijstandAan({ berichtenViaHetPortaal: true })),
);

Given(
  '{string} geeft die aanvraag bijzondere bijstand aan {string}, die haar oppakt',
  { timeout: 2 * TIMEOUT_PER_INLOG_MS },
  async (teamleider: string, consulent: string) => {
    await actorCalled(teamleider).attemptsTo(GeefBijstandsaanvraagAan(consulent));
    await actorCalled(consulent).attemptsTo(PakBijstandsaanvraagOp());
  },
);

const vraagtOmStukken = (consulent: string) =>
  actorCalled(consulent).attemptsTo(VraagOmStukken(['besluit van de Raad', 'bewijs van inkomen']));
When('{string} de inwoner om het besluit van de Raad en een bewijs van inkomen vraagt', vraagtOmStukken);
Given('{string} heeft de inwoner om het besluit van de Raad en een bewijs van inkomen gevraagd', vraagtOmStukken);

Then(
  'ziet {string} bij de aanvraag bijzondere bijstand dat de gemeente op {int} stukken wacht',
  (inwoner: string, aantal: number) =>
    actorCalled(inwoner).attemptsTo(Ensure.that(AantalOntbrekendeStukken(), equals(aantal))),
);

Then('vindt {string} de vraag om stukken met dezelfde laatste dag bij de berichten', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(Ensure.that(BerichtNoemtDezelfdeLaatsteDag(), isTrue())),
);

Then('ziet {string} dat het besluit van de Raad er is en het bewijs van inkomen nog niet', (consulent: string) =>
  actorCalled(consulent).attemptsTo(Ensure.that(OntvangenStukken(), equals(['besluit van de Raad']))),
);

// De poging zelf; de stap erna vergelijkt het antwoord.
When('consulent {string} van de Wmo die aanvraag bijzondere bijstand probeert te openen', async (consulent: string) => {
  await actorCalled(consulent).answer(HetAntwoordAanEenMedewerker('die aanvraag'));
});

Then(
  'krijgt consulent {string} hetzelfde antwoord als bij een aanvraag bijzondere bijstand die niet bestaat',
  async (consulent: string) =>
    actorCalled(consulent).attemptsTo(
      Ensure.that(
        HetAntwoordAanEenMedewerker('die aanvraag'),
        equals(await actorCalled(consulent).answer(HetAntwoordAanEenMedewerker('een onbekende'))),
      ),
    ),
);

// bijzondere-bijstand-besluiten.feature

const biedtAfwijzingAan = (consulent: string) => actorCalled(consulent).attemptsTo(BiedAfwijzingAan());
When('{string} een afwijzing aanbiedt omdat er geen eigen bijdrage is', biedtAfwijzingAan);
Given('{string} heeft een afwijzing aangeboden omdat er geen eigen bijdrage is', biedtAfwijzingAan);

Given(
  'gemeente {string} vroeg bij die aanvraag bijzondere bijstand om een bewijs van inkomen, en de termijn is voorbij',
  (gemeente: string) => testbeheer().attemptsTo(LaatDeTermijnVoorHetBewijsVoorbijgaan(gemeente)),
);

When('{string} voorstelt die aanvraag bijzondere bijstand niet te behandelen', (consulent: string) =>
  actorCalled(consulent).attemptsTo(BiedNietBehandelenAan()),
);

Then(
  'leest {string} dat de gemeente de aanvraag bijzondere bijstand niet behandelt, en dat het bewijs van inkomen ontbreekt',
  (inwoner: string) => actorCalled(inwoner).attemptsTo(Ensure.that(NietBehandeldOmHetBewijs(), isTrue())),
);

const steltVast = (besluitvormer: string) => actorCalled(besluitvormer).attemptsTo(StelBijstandsbesluitVast());
When('{string} dat besluit over bijzondere bijstand vaststelt', steltVast);
Given('{string} heeft dat besluit over bijzondere bijstand vastgesteld', steltVast);

When('{string} dat voorstel voor bijzondere bijstand terugstuurt', (besluitvormer: string) =>
  actorCalled(besluitvormer).attemptsTo(StuurBijstandsbesluitTerug()),
);

When('{string} vastlegt dat de brief met dat besluit vandaag op de post ging', (consulent: string) =>
  actorCalled(consulent).attemptsTo(LegVerzendingVanVandaagVast()),
);

// De poging zelf; de stap erna vergelijkt het antwoord.
When('{string} dat besluit over bijzondere bijstand probeert vast te stellen', async (medewerker: string) => {
  await actorCalled(medewerker).answer(HetAntwoordOpVaststellen('dat besluit'));
});

Then(
  'krijgt {string} hetzelfde antwoord als bij een besluit over bijzondere bijstand dat niet bestaat',
  async (medewerker: string) =>
    actorCalled(medewerker).attemptsTo(
      Ensure.that(
        HetAntwoordOpVaststellen('dat besluit'),
        equals(await actorCalled(medewerker).answer(HetAntwoordOpVaststellen('een onbekend'))),
      ),
    ),
);

Then('leest {string} bij de aanvraag bijzondere bijstand de afwijzing en de reden', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(Ensure.that(DeAfwijzingMetDeReden(), isTrue())),
);

Then('is de laatste dag voor bezwaar tegen dat besluit voor {string} zes weken na vandaag', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(Ensure.that(BezwaarKanZesWeken(), isTrue())),
);

Then('vindt {string} dat besluit met dezelfde laatste dag bij de berichten', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(Ensure.that(HetBesluitStaatOokBijDeBerichten(), isTrue())),
);

Then('ziet {string} bij de aanvraag bijzondere bijstand nog geen besluit', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(Ensure.that(ErIsEenBijstandsbesluit(), isFalse())),
);

Then('leest {string} waarom het voorstel voor bijzondere bijstand terugkwam', (consulent: string) =>
  actorCalled(consulent).attemptsTo(Ensure.that(DeRedenVanTerugsturenKlopt(), isTrue())),
);
