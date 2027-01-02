import { Given, Then, When } from '@cucumber/cucumber';
import { contain, Ensure, equals, includes, isFalse, isTrue, not, startsWith } from '@serenity-js/assertions';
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
  AkkoordZonderBezwaarNaTeGaan,
  AuditOverHetOudeDossier,
  DeVerklaringVanHetOudeDossier,
  GeefAkkoordOpVernietigenVanBijstand,
  HetAntwoordOpDeVernietigingslijstVanBijstand,
  HetOudeDossierBestaatNog,
  StandOpDeVernietigingslijst,
  HetVernietigenLietHetStaanOm,
  DeUitzonderingVanHetOudeDossier,
  KiesEenAndereLaatsteDag,
  LegEenOudBijstandsdossierVast,
  VernietigHetOudeBijstandsdossier,
  VervolgInDeBevestiging,
  VoegBesluitVanDeRaadToe,
  VraagBijstandAan,
  VraagOmStukken,
  ZetInHetTeamVanInkomen,
  ZonderHetOudeDossierUit,
  DeBijstandsaanvraagInDeStap,
  DatumsHorenBijDeBrief,
  DeBriefOvernemen,
  DeVraagStaatBijDeBerichten,
  ErKwamGisterenEenBrief,
  NeemDeBriefOver,
  AntwoordAlsPartner,
  DeBerekeningIsVanSamen,
  HetAntwoordOpToestemming,
  LegToestemmingOpPapierVast,
  WaaromAanvragenNietKanMet,
  WaaromBuitenDeRoute,
  WatDeBerekeningMist,
} from '../dsl/inkomen.ts';
import { IdVanMedewerker } from '../dsl/archief.ts';
import { TESTBEHEER, TIMEOUT_PER_INLOG_MS } from './serenity.ts';

// Stappen voor bijzondere-bijstand-*.feature (R-060 tot en met R-063, R-068, R-072 en R-073 van inkomen). De inwoners uit de achtergrond staan in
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

// Waar ligt het werk (R-085)

Then(
  'ziet teamleider {string} die aanvraag bijzondere bijstand in de stap {string}, zonder de naam van {string}',
  (teamleider: string, stap: string, consulent: string) =>
    actorCalled(teamleider).attemptsTo(
      Ensure.that(DeBijstandsaanvraagInDeStap(stap), includes('"dagen":0')),
      Ensure.that(DeBijstandsaanvraagInDeStap(stap), not(includes(consulent))),
    ),
);

Then(
  'ziet teamleider {string} die aanvraag bijzondere bijstand niet in de stap {string}',
  (teamleider: string, stap: string) =>
    actorCalled(teamleider).attemptsTo(Ensure.that(DeBijstandsaanvraagInDeStap(stap), equals(null))),
);

Then('krijgt {string} niet te zien waar het werk van het team van Inkomen ligt', (consulent: string) =>
  actorCalled(consulent).attemptsTo(
    Ensure.that(DeBijstandsaanvraagInDeStap('Besluit voorbereiden'), equals('geweigerd')),
  ),
);

// bijzondere-bijstand-op-papier.feature

Given(
  'van {string} kwam gisteren een brief met een aanvraag voor bijzondere bijstand, zonder het vermogen en zonder rekeningnummer',
  (inwoner: string) => testbeheer().attemptsTo(ErKwamGisterenEenBrief(inwoner)),
);

const neemtDeBriefOver = (consulent: string) => actorCalled(consulent).attemptsTo(NeemDeBriefOver());
When('{string} die brief overneemt', neemtDeBriefOver);
Given('{string} heeft die brief overgenomen', neemtDeBriefOver);

Then(
  'ziet {string} gisteren als dag van ontvangst van die aanvraag bijzondere bijstand, met de uiterste beslisdatum die daarbij hoort',
  (consulent: string) => actorCalled(consulent).attemptsTo(Ensure.that(DatumsHorenBijDeBrief(), isTrue())),
);

When('{string} de inwoner vraagt om een opgave van het vermogen en van het rekeningnummer', (consulent: string) =>
  actorCalled(consulent).attemptsTo(VraagOmStukken(['opgave vermogen', 'opgave rekeningnummer'])),
);

Then(
  'staat de vraag om stukken niet bij de berichten van {string}, omdat die alleen berichten per post krijgt',
  (inwoner: string) => actorCalled(inwoner).attemptsTo(Ensure.that(DeVraagStaatBijDeBerichten(), isFalse())),
);

Then('kan consulent {string} die brief met een aanvraag voor bijzondere bijstand niet overnemen', (consulent: string) =>
  actorCalled(consulent).attemptsTo(Ensure.that(DeBriefOvernemen(), equals('geweigerd'))),
);

// bijzondere-bijstand-met-partner.feature (R-098 en R-099)

Given(
  '{string} heeft bijzondere bijstand aangevraagd met {string} als partner en samen {int} euro inkomen',
  (inwoner: string, partner: string, euro: number) =>
    actorCalled(inwoner).attemptsTo(
      VraagBijstandAan({
        metPartner: true,
        partner: { naam: partner, geboortedatumKlopt: true },
        maandinkomen: euro * 100,
        berichtenViaHetPortaal: true,
      }),
    ),
);

Given(
  '{string} heeft bijzondere bijstand aangevraagd, en gezegd dat de rechtszaak tussen haar en haar partner is',
  (inwoner: string) =>
    actorCalled(inwoner).attemptsTo(
      VraagBijstandAan({ metPartner: true, partner: { nietGenoemdOm: 'zaak tussen partners' } }),
    ),
);

Given(
  'van {string} kwam gisteren een brief met een aanvraag voor bijzondere bijstand, met {string} als partner die niet meetekende',
  (inwoner: string, partner: string) => testbeheer().attemptsTo(ErKwamGisterenEenBrief(inwoner, partner)),
);

Then(
  'kan {string} de bijzondere bijstand nog niet berekenen, omdat de partner niet heeft geantwoord',
  (consulent: string) =>
    actorCalled(consulent).attemptsTo(
      Ensure.that(WatDeBerekeningMist(), equals<readonly string[]>(['toestemming partner'])),
    ),
);

When('{string} toestemming geeft voor die aanvraag bijzondere bijstand', (partner: string) =>
  actorCalled(partner).attemptsTo(AntwoordAlsPartner('ja')),
);

When('{string} geen toestemming geeft voor die aanvraag bijzondere bijstand', (partner: string) =>
  actorCalled(partner).attemptsTo(AntwoordAlsPartner('nee')),
);

Then('staat in die berekening voor {string} het inkomen van haar en haar partner samen', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(Ensure.that(DeBerekeningIsVanSamen(), isTrue())),
);

// Er kan nog een reden bij staan: kreeg dit stel eerder samen bijstand, dan loopt er ook een draagkrachtperiode van allebei.
const buitenDeRouteOm = (consulent: string, reden: string) =>
  actorCalled(consulent).attemptsTo(Ensure.that(WaaromBuitenDeRoute(), contain(reden)));
Then(
  'ziet {string} dat een medewerker die aanvraag buiten het systeem behandelt, omdat de partner niet instemt',
  (consulent: string) => buitenDeRouteOm(consulent, 'partner stemt niet in'),
);
Then(
  'ziet {string} dat een medewerker die aanvraag buiten het systeem behandelt, omdat de rechtszaak tussen de partners is',
  (consulent: string) => buitenDeRouteOm(consulent, 'zaak tussen partners'),
);

// De poging zelf; de stap erna vergelijkt het antwoord.
const probeertToestemmingTeGeven = async (inwoner: string) => {
  await actorCalled(inwoner).answer(HetAntwoordOpToestemming('die aanvraag'));
};
When('{string} zelf toestemming probeert te geven voor die aanvraag bijzondere bijstand', probeertToestemmingTeGeven);
When('{string} toestemming probeert te geven voor die aanvraag bijzondere bijstand', probeertToestemmingTeGeven);

Then(
  'krijgt {string} hetzelfde antwoord als bij toestemming voor een aanvraag bijzondere bijstand die niet bestaat',
  async (inwoner: string) =>
    actorCalled(inwoner).attemptsTo(
      Ensure.that(
        HetAntwoordOpToestemming('die aanvraag'),
        equals(await actorCalled(inwoner).answer(HetAntwoordOpToestemming('een onbekende'))),
      ),
    ),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} geen toestemming mocht geven voor die aanvraag',
  (gemeente: string, wie: string) =>
    testbeheer().attemptsTo(
      Ensure.that(
        AuditOverDeBijstandsaanvraag(gemeente, wie),
        contain({ handeling: 'toestemming geven geweigerd', doel: 'bijstand toestemming geven' }),
      ),
    ),
);

// De reden van de weigering zegt niet welk van de twee gegevens niet klopt, en noemt niets over de partner.
let weigering: { readonly reden: string; readonly erbij: number };
When(
  '{string} bijzondere bijstand probeert aan te vragen met een verkeerde geboortedatum van {string}',
  async (inwoner: string, partner: string) => {
    weigering = await actorCalled(inwoner).answer(WaaromAanvragenNietKanMet(partner));
  },
);
Then(
  'hoort {string} alleen dat de gegevens van de partner niet bij elkaar horen, en is er niets aangevraagd',
  (inwoner: string) =>
    actorCalled(inwoner).attemptsTo(Ensure.that(weigering, equals({ reden: 'partner niet gevonden', erbij: 0 }))),
);

When(
  '{string} de inwoner vraagt om een opgave van het vermogen en om de toestemming van de partner',
  (consulent: string) => actorCalled(consulent).attemptsTo(VraagOmStukken(['opgave vermogen', 'toestemming partner'])),
);

When('{string} vastlegt dat de partner op papier toestemming gaf', (consulent: string) =>
  actorCalled(consulent).attemptsTo(LegToestemmingOpPapierVast()),
);

Then(
  'ziet {string} dat de toestemming van de partner er is en de opgave van het vermogen nog niet',
  (consulent: string) =>
    actorCalled(consulent).attemptsTo(Ensure.that(OntvangenStukken(), equals(['toestemming partner']))),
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

// bijzondere-bijstand-vernietigen.feature. Vernietigen is een beheercommando, geen route (ADR-0041).

Given(
  'het team van Inkomen van gemeente {string} heeft een afgewezen aanvraag voor bijzondere bijstand die zes jaar geleden is gesloten',
  (gemeente: string) => testbeheer().attemptsTo(LegEenOudBijstandsdossierVast(gemeente)),
);

const geeftAkkoord = (teamleider: string) => actorCalled(teamleider).attemptsTo(GeefAkkoordOpVernietigenVanBijstand());
When('{string} nagaat dat er geen bezwaar loopt en akkoord geeft op het vernietigen van dat dossier', geeftAkkoord);

Then('krijgt {string} geen akkoord vastgelegd zonder na te gaan of er bezwaar loopt', (teamleider: string) =>
  actorCalled(teamleider).attemptsTo(Ensure.that(AkkoordZonderBezwaarNaTeGaan(), equals('geweigerd'))),
);

Then('staat dat dossier bij {string} op de vernietigingslijst met {string}', (teamleider: string, stand: string) =>
  actorCalled(teamleider).attemptsTo(Ensure.that(StandOpDeVernietigingslijst(), equals(stand))),
);

Then('staat dat dossier bij {string} niet meer op de vernietigingslijst', (teamleider: string) =>
  actorCalled(teamleider).attemptsTo(Ensure.that(StandOpDeVernietigingslijst(), equals('niet op de lijst'))),
);

When(
  '{string} dat dossier uitzondert van vernietigen tot en met {string} met de reden {string}',
  (teamleider: string, totEnMet: string, reden: string) =>
    actorCalled(teamleider).attemptsTo(ZonderHetOudeDossierUit({ totEnMet, reden })),
);

When(
  '{string} voor dat uitgezonderde dossier {string} als laatste dag kiest met de reden {string}',
  (teamleider: string, totEnMet: string, reden: string) =>
    actorCalled(teamleider).attemptsTo(KiesEenAndereLaatsteDag({ totEnMet, reden })),
);

Then(
  'staat dat dossier bij {string} als uitgezonderd tot en met {string} met de reden {string}',
  (teamleider: string, totEnMet: string, reden: string) =>
    actorCalled(teamleider).attemptsTo(Ensure.that(DeUitzonderingVanHetOudeDossier(), equals({ totEnMet, reden }))),
);

Then('krijgt {string} de vernietigingslijst van bijzondere bijstand niet', (medewerker: string) =>
  actorCalled(medewerker).attemptsTo(Ensure.that(HetAntwoordOpDeVernietigingslijstVanBijstand(), startsWith('403'))),
);

When('beheer het vernietigen uitvoert voor dat dossier in gemeente {string}', (gemeente: string) =>
  testbeheer().attemptsTo(VernietigHetOudeBijstandsdossier(gemeente)),
);

Then('laat het vernietigen dat dossier staan om {string}', (reden: string) =>
  testbeheer().attemptsTo(Ensure.that(HetVernietigenLietHetStaanOm(reden), isTrue())),
);

Then('bestaat dat dossier nog in gemeente {string}', (gemeente: string) =>
  testbeheer().attemptsTo(Ensure.that(HetOudeDossierBestaatNog(gemeente), isTrue())),
);

Then(
  'is er van dat dossier in gemeente {string} alleen nog een verklaring, met de categorie {string} en het akkoord van {string}',
  async (gemeente: string, categorie: string, teamleider: string) => {
    const akkoordDoor = await testbeheer().answer(IdVanMedewerker(teamleider));
    await testbeheer().attemptsTo(
      Ensure.that(HetOudeDossierBestaatNog(gemeente), isFalse()),
      Ensure.that(DeVerklaringVanHetOudeDossier(gemeente), equals({ categorie, akkoordDoor })),
    );
  },
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} akkoord gaf op het vernietigen van dat dossier, met doel {string}',
  (gemeente: string, teamleider: string, doel: string) =>
    testbeheer().attemptsTo(
      Ensure.that(
        AuditOverHetOudeDossier(gemeente, teamleider),
        contain({ handeling: 'akkoord op vernietigen', doel }),
      ),
    ),
);
