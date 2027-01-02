import { Given, Then, When } from '@cucumber/cucumber';
import { contain, Ensure, equals, includes, isFalse, isTrue, not } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import {
  BereidEenAfwijzingVanJeugdhulpVoor,
  BereidVoorOmJeugdhulpNietTeBehandelen,
  beslisdatumBijHetAanvragen,
  deAanvulvraag,
  DeAanvulvraagOverJeugdhulp,
  DeUitersteBeslisdatumVolgensDeOuder,
  LaatDeTijdOmAanTeVullenVerstrijken,
  LegDeAanvullingVanDeOuderVast,
  VraagDeOuderOmEenAanvulling,
  BiedDeAfwijzingVanJeugdhulpAan,
  DeOuderLeestEenWeekLater,
  deReactievraag,
  DeReactievraagOverJeugdhulp,
  DeTekstVanHetBesluitOverJeugdhulp,
  HetAangebodenBesluitOverJeugdhulp,
  LegDeReactieVanDeOuderVast,
  LegEenWeekUitstelBijJeugdhulpVast,
  ProbeerDeAfwijzingVanJeugdhulpAanTeBieden,
  ProbeerDeOuderOmEenReactieTeVragen,
  VraagDeOuderOmEenReactie,
  AantalNieuweAanvragenVoor,
  AanvragenLukt,
  AuditOverDeAanvraagJeugdhulp,
  behandelaar,
  BekijkDeAanvraagJeugdhulp,
  BeoordeelDeAanvraag,
  BerichtenOverDeAanvraag,
  BezwaartermijnHoortBijHetVersturen,
  BiedEenToekenningVanJeugdhulpAan,
  DagVanOntvangstIsVandaag,
  DagWaaropHetBesluitIsVerstuurd,
  DagWaaropDeAanvraagIsIngetrokken,
  deDagVanIntrekken,
  DeelEenDocument,
  DeJeugdtoewijzing,
  deVerstuurdeBrief,
  eerdereJeugdtoewijzing,
  EigenWerk,
  HeeftEenJeugdtoewijzing,
  HerverdeelDeAanvraagJeugdhulp,
  HetAntwoordOpDeAanvraag,
  HetAntwoordOpDeMelding,
  HetAntwoordOpEenOnbekendeAanvraag,
  HetAntwoordOpEenOnbekendeMelding,
  HetBesluitInHetBericht,
  HetGedeeldeDocumentOphalen,
  HetIntrekkenInHetBericht,
  HetJeugddossier,
  HoeHetMetDeJeugdhulpVerderGing,
  laatsteDagVoorBezwaar,
  LaatDeGezagsbronZeggen,
  LaatDeJeugdhulpaanbieder,
  LaatDeJeugdhulpaanbiederStoppen,
  KiesAlsnogVoorBerichtenInHetPortaal,
  LaatVandaagJarigZijn,
  LegIntrekkenVanJeugdhulpVast,
  LegUitkomstAndereOuderVast,
  MailsOverDeAanvraag,
  nummerVanDeAanvraag,
  OnthoudDeJeugdtoewijzing,
  OpslaanVanDeBeoordeling,
  PakDeAanvraagJeugdhulpOp,
  PersoonInHetBerichtVan,
  ProbeerDeToekenningVanJeugdhulpVastTeStellen,
  ProbeerDeToewijzingstaakAfTeSluitenZonderUitkomst,
  ProbeerHetJeugddossierTeSluiten,
  ProbeerIntrekkenVanJeugdhulpVastTeLeggen,
  RedenVanDeWeigering,
  RedenVanHetTerugsturenVanJeugdhulp,
  RondDeEmailsAf,
  RondDeJeugdtoewijzingZelfAf,
  SluitHetJeugddossier,
  StaatBijDeEigenZaken,
  StandVanDeJeugdtoewijzing,
  StelDeToekenningVanJeugdhulpVast,
  StuurDeToekenningVanJeugdhulpTerug,
  TakenBijDeAanvraagJeugdhulp,
  TelDeAanvragenVoor,
  UitersteBeslisdatumHoortBijDeOntvangst,
  VertrouwenspersoonInDeBevestiging,
  VerstuurDeJeugdtoewijzingOpnieuw,
  VerstuurHetBesluitPerPost,
  VerwijzingNaarHetBesluit,
  VraagJeugdhulpAan,
  WachtOpDeTaakBijDeAanvraagJeugdhulp,
  WachtOpHetRetourbericht,
  WatErOpenstaat,
  WijsDeAanvraagJeugdhulpToe,
  WilGeenBerichtenInHetPortaal,
  WilJeugdhulpAanvragen,
  ZetHetJeugdteam,
  ZieHetGedeeldeDocument,
  DeAanvraagJeugdhulpInDeStap,
  DagWaaropDeAanvraagIsDoorgestuurd,
  deJeugddoorsturing,
  HetDoorsturenInHetBericht,
  HetSluitenInHetBericht,
  LegWoonplaatsInEenAndereGemeenteVast,
  LigtHetBesluitOverJeugdhulpTerVaststelling,
  nummerVanDeEerdereAanvraag,
  OpenDeJeugdzaakWeer,
  ProbeerDeAanvraagJeugdhulpDoorTeSturen,
  SluitDeDubbeleJeugdzaak,
  SluitDeJeugdzaakNaOverlijden,
  StuurDeAanvraagJeugdhulpDoor,
  VraagEerderDezelfdeJeugdhulpAan,
} from '../dsl/jeugd.ts';
import { type Jeugdketengedrag, TEKSTEN } from '../dsl/poorten-jeugd.ts';
import { MeldZichVoorZichzelf, meldingVan } from '../dsl/portaal.ts';
import { WijsDeMeldingToe } from '../dsl/verslag.ts';
import { vandaag } from '../dsl/raadplegingen.ts';
import { LegVast } from '../dsl/werkvoorraad.ts';
import { gemeenteVan } from './aanvraag.stappen.ts';
import { bekend, laatste } from './gedeeld.ts';
import { TESTBEHEER, TIMEOUT_PER_INLOG_MS } from './serenity.ts';

// Stappen voor jeugdhulp-aanvragen.feature (R-037 tot en met R-049 van jeugd; ADR-0042 tot en met ADR-0044). De gemeenten,
// inwoners en consulenten uit de achtergrond staan in werkvoorraad- en melden.stappen.ts, het eigen e-mailadres in
// berichten.stappen.ts. Alleen de DSL; geen HTTP, browser of database. Een scenario gaat over één aanvraag: "de aanvraag
// jeugdhulp", "het jeugddossier" en "de toewijzing van jeugdhulp" zonder naam horen daarbij.

const testbeheer = () => actorCalled(TESTBEHEER);

// Een stap die een hele voorgeschiedenis klaarzet, logt via de browser tot drie keer in (de ouder, de consulent en de
// besluitvormer) en kan op de ketenverzender wachten; elke inlog krijgt de tijd van een stap (LES-0016).
const VOORGESCHIEDENIS = { timeout: 4 * TIMEOUT_PER_INLOG_MS };

// Uit de achtergrond: wie aanvragen behandelt en wie vaststelt, en van welke gemeente.
let jeugdteam: { readonly gemeente: string; readonly consulent: string } | undefined;
let besluitvormer: string | undefined;
let redenVanHetTerugsturen: string | undefined;
const hetJeugdteam = () => {
  if (!jeugdteam) throw new Error('De achtergrond noemt geen Jeugdteam');
  return jeugdteam;
};
const gemeente = (): string => hetJeugdteam().gemeente;

// --- De achtergrond ---

Given(
  'gemeente {string} heeft een Jeugdteam met teamleider {string} en de jeugdconsulenten {string} en {string}',
  (naam: string, teamleider: string, eerste: string, tweede: string) => {
    jeugdteam = { gemeente: naam, consulent: eerste };
    return testbeheer().attemptsTo(
      LegVast(teamleider, naam),
      LegVast(eerste, naam),
      LegVast(tweede, naam),
      ZetHetJeugdteam(naam, teamleider, [eerste, tweede]),
    );
  },
);

Given('jeugdbesluitvormer {string} werkt voor gemeente {string}', (naam: string, bij: string) => {
  besluitvormer = naam;
  return testbeheer().attemptsTo(LegVast(naam, bij));
});

Given('{string} heeft als enige het gezag over {string}', (ouder: string, kind: string) =>
  testbeheer().attemptsTo(
    LaatDeGezagsbronZeggen(kind, { soort: 'eenhoofdig ouderlijk gezag', gezagsdragers: [ouder] }),
  ),
);

Given('{string} en {string} hebben samen het gezag over {string}', (eerste: string, tweede: string, kind: string) =>
  testbeheer().attemptsTo(
    LaatDeGezagsbronZeggen(kind, { soort: 'gezamenlijk ouderlijk gezag', gezagsdragers: [eerste, tweede] }),
  ),
);

// --- Voorgeschiedenis ---

/** Aangevraagd, toegewezen aan de consulent en opgepakt. */
async function inBehandeling(ouder: string, kind: string, consulent: string): Promise<void> {
  await actorCalled(ouder).attemptsTo(VraagJeugdhulpAan(kind));
  await testbeheer().attemptsTo(WijsDeAanvraagJeugdhulpToe(gemeenteVan(ouder), consulent));
  await actorCalled(consulent).attemptsTo(PakDeAanvraagJeugdhulpOp());
}

async function aangeboden(ouder: string, kind: string, consulent: string): Promise<void> {
  await inBehandeling(ouder, kind, consulent);
  await actorCalled(consulent).attemptsTo(BiedEenToekenningVanJeugdhulpAan());
}

/** Vastgesteld en bekendgemaakt; wat de aanbieder met het bericht doet, staat er vóór het vaststellen (ADR-0044). */
async function vastgesteldMet(ouder: string, kind: string, gedrag: Jeugdketengedrag): Promise<void> {
  await aangeboden(ouder, kind, hetJeugdteam().consulent);
  await testbeheer().attemptsTo(LaatDeJeugdhulpaanbieder(gemeente(), gedrag));
  await actorCalled(bekend(besluitvormer, 'jeugdbesluitvormer uit de achtergrond')).attemptsTo(
    StelDeToekenningVanJeugdhulpVast(),
  );
}

/** Tot en met het retourbericht van de aanbieder. */
async function beantwoord(ouder: string, kind: string, gedrag: 'goedkeuren' | 'afkeuren'): Promise<void> {
  await vastgesteldMet(ouder, kind, gedrag);
  await testbeheer().attemptsTo(WachtOpHetRetourbericht(gemeente(), 1), OnthoudDeJeugdtoewijzing(gemeente()));
}

Given('{string} heeft jeugdhulp aangevraagd voor {string}', (ouder: string, kind: string) =>
  actorCalled(ouder).attemptsTo(VraagJeugdhulpAan(kind)),
);

Given(
  '{string} beoordeelt de aanvraag van {string} voor {string}',
  VOORGESCHIEDENIS,
  async (consulent: string, ouder: string, kind: string) => {
    await inBehandeling(ouder, kind, consulent);
    await actorCalled(consulent).attemptsTo(BeoordeelDeAanvraag());
  },
);

Given(
  '{string} heeft een toekenning aangeboden op de aanvraag van {string} voor {string}',
  VOORGESCHIEDENIS,
  (consulent: string, ouder: string, kind: string) => aangeboden(ouder, kind, consulent),
);

Given(
  'de jeugdhulpaanbieder heeft de toewijzing voor {string} op de aanvraag van {string} geaccepteerd',
  VOORGESCHIEDENIS,
  (kind: string, ouder: string) => beantwoord(ouder, kind, 'goedkeuren'),
);

Given(
  'de jeugdhulpaanbieder heeft de toewijzing voor {string} op de aanvraag van {string} afgekeurd',
  VOORGESCHIEDENIS,
  (kind: string, ouder: string) => beantwoord(ouder, kind, 'afkeuren'),
);

/** Eerst een transportfout: zo is het bericht nog niet weg als het gezag overgaat. */
Given(
  'de toewijzing voor {string} op de aanvraag van {string} wacht omdat het gezag naar {string} ging',
  VOORGESCHIEDENIS,
  async (kind: string, ouder: string, nieuweGezagsdrager: string) => {
    await vastgesteldMet(ouder, kind, 'transportfout');
    // Eerst de e-mail over het besluit: draait de kennisgever ernaast, dan toetst ook die het gezag, en dan komt er een tweede taak bij.
    await testbeheer().attemptsTo(
      RondDeEmailsAf(gemeente()),
      LaatDeGezagsbronZeggen(kind, { soort: 'eenhoofdig ouderlijk gezag', gezagsdragers: [nieuweGezagsdrager] }),
    );
    await actorCalled(behandelaar()).attemptsTo(
      WachtOpDeTaakBijDeAanvraagJeugdhulp('toewijzing: gezagsdrager veranderd'),
    );
  },
);

Given('{string} heeft bij die aanvraag jeugdhulp een document gedeeld', VOORGESCHIEDENIS, async (consulent: string) => {
  await testbeheer().attemptsTo(WijsDeAanvraagJeugdhulpToe(gemeente(), consulent));
  await actorCalled(consulent).attemptsTo(PakDeAanvraagJeugdhulpOp(), DeelEenDocument());
});

Given('{string} is intussen twaalf geworden', (kind: string) =>
  testbeheer().attemptsTo(LaatVandaagJarigZijn(kind, 12)),
);

Given('{string} heeft vastgelegd dat {string} bezwaar heeft', (consulent: string, andereOuder: string) =>
  actorCalled(consulent).attemptsTo(LegUitkomstAndereOuderVast(andereOuder, 'bezwaar')),
);

Given('{string} heeft vastgelegd dat {string} niet is bereikt', (consulent: string, andereOuder: string) =>
  actorCalled(consulent).attemptsTo(LegUitkomstAndereOuderVast(andereOuder, 'niet bereikt')),
);

Given(
  '{string} heeft een melding voor de Wmo bij {string} en een aanvraag jeugdhulp voor {string} bij {string}',
  VOORGESCHIEDENIS,
  async (inwoner: string, consulentWmo: string, kind: string, jeugdconsulent: string) => {
    laatste.inwoner = inwoner;
    await actorCalled(inwoner).attemptsTo(MeldZichVoorZichzelf(false));
    await testbeheer().attemptsTo(WijsDeMeldingToe(inwoner, consulentWmo));
    await inBehandeling(inwoner, kind, jeugdconsulent);
  },
);

// Bij de run via de browser draait geen kennisgever; een e-mail die nog open staat, houdt het sluiten terecht tegen.
Given('er is geen e-mail over die aanvraag jeugdhulp meer te versturen', () =>
  testbeheer().attemptsTo(RondDeEmailsAf(gemeente())),
);

// --- De ouder in het portaal (R-037 tot en met R-039) ---

When('{string} jeugdhulp aanvraagt voor {string}', (ouder: string, kind: string) =>
  actorCalled(ouder).attemptsTo(VraagJeugdhulpAan(kind)),
);

Then('krijgt {string} een bevestiging met de dag van ontvangst en de uiterste beslisdatum', (ouder: string) =>
  actorCalled(ouder).attemptsTo(
    Ensure.that(DagVanOntvangstIsVandaag(), isTrue()),
    Ensure.that(UitersteBeslisdatumHoortBijDeOntvangst(), isTrue()),
  ),
);

Then('noemt de bevestiging de vertrouwenspersoon', () =>
  testbeheer().attemptsTo(Ensure.that(VertrouwenspersoonInDeBevestiging(), includes('vertrouwenspersoon'))),
);

Then('staat de aanvraag jeugdhulp bij de zaken van {string}', (ouder: string) =>
  actorCalled(ouder).attemptsTo(Ensure.that(StaatBijDeEigenZaken(), isTrue())),
);

Then('staat de aanvraag jeugdhulp niet bij de zaken van {string}', (ouder: string) =>
  actorCalled(ouder).attemptsTo(Ensure.that(StaatBijDeEigenZaken(), isFalse())),
);

Given('{string} wil jeugdhulp aanvragen voor {string}', async (ouder: string, kind: string) => {
  await testbeheer().attemptsTo(TelDeAanvragenVoor(kind));
  return actorCalled(ouder).attemptsTo(WilJeugdhulpAanvragen(kind));
});

When('niet meer te bepalen is wie het gezag heeft over {string}', (kind: string) =>
  testbeheer().attemptsTo(LaatDeGezagsbronZeggen(kind, { soort: 'niet te bepalen', gezagsdragers: [] })),
);

When('het gezag over {string} overgaat van {string} naar {string}', (kind: string, _van: string, naar: string) =>
  testbeheer().attemptsTo(LaatDeGezagsbronZeggen(kind, { soort: 'eenhoofdig ouderlijk gezag', gezagsdragers: [naar] })),
);

Then('kan {string} geen jeugdhulp aanvragen voor {string}', (ouder: string, kind: string) =>
  actorCalled(ouder).attemptsTo(Ensure.that(AanvragenLukt(kind), isFalse())),
);

Then('is er geen aanvraag jeugdhulp voor {string} bij gekomen', (kind: string) =>
  testbeheer().attemptsTo(Ensure.that(AantalNieuweAanvragenVoor(kind), equals(0))),
);

Given('{string} bekijkt haar/zijn aanvraag jeugdhulp', (ouder: string) =>
  actorCalled(ouder).attemptsTo(BekijkDeAanvraagJeugdhulp()),
);

/** Wat hier niet mag, is niet te onderscheiden van wat niet bestaat; het is dus precies hetzelfde antwoord. */
const krijgtHetAntwoordOpNiets = async (wie: string, rol: 'ouder' | 'medewerker') =>
  actorCalled(wie).attemptsTo(
    Ensure.that(
      HetAntwoordOpDeAanvraag(rol),
      equals(await actorCalled(wie).answer(HetAntwoordOpEenOnbekendeAanvraag(rol))),
    ),
  );

Then('kan {string} de aanvraag jeugdhulp niet meer openen', (ouder: string) =>
  krijgtHetAntwoordOpNiets(ouder, 'ouder'),
);

Given('{string} ziet dat document bij haar/zijn aanvraag jeugdhulp', (ouder: string) =>
  actorCalled(ouder).attemptsTo(ZieHetGedeeldeDocument()),
);

Then('kan {string} dat document niet ophalen', (ouder: string) =>
  actorCalled(ouder).attemptsTo(Ensure.that(HetGedeeldeDocumentOphalen(), equals('geweigerd'))),
);

// --- Wie er niet bij mag (R-039, R-041) ---

// De poging zelf: het antwoord vergelijkt de stap erna, die het verzoek nog eens doet.
let poging: { readonly rol: 'ouder' | 'medewerker' } | undefined;

When('{string} die aanvraag jeugdhulp probeert te openen', async (ouder: string) => {
  poging = { rol: 'ouder' };
  await actorCalled(ouder).answer(HetAntwoordOpDeAanvraag('ouder'));
});

When('{string} de aanvraag jeugdhulp probeert te openen', async (medewerker: string) => {
  poging = { rol: 'medewerker' };
  await actorCalled(medewerker).answer(HetAntwoordOpDeAanvraag('medewerker'));
});

Then('krijgt {string} hetzelfde antwoord als bij een aanvraag die niet bestaat', (wie: string) => {
  if (!poging) throw new Error('Niemand probeerde de aanvraag te openen');
  return krijgtHetAntwoordOpNiets(wie, poging.rol);
});

Then('heeft {string} geen bericht over die poging', (ouder: string) =>
  actorCalled(ouder).attemptsTo(Ensure.that(BerichtenOverDeAanvraag(), equals(['ontvangstbevestiging']))),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} de aanvraag jeugdhulp niet mocht openen',
  (naam: string, wie: string) =>
    testbeheer().attemptsTo(
      Ensure.that(
        AuditOverDeAanvraagJeugdhulp(naam, wie),
        contain({ handeling: 'raadplegen geweigerd', doel: 'jeugd zaak volgen' }),
      ),
    ),
);

When('{string} de melding voor de Wmo probeert te openen', async (medewerker: string) => {
  await actorCalled(medewerker).answer(HetAntwoordOpDeMelding(meldingVan(bekend(laatste.inwoner, 'inwoner'))));
});

Then('krijgt {string} hetzelfde antwoord als bij een melding die niet bestaat', async (wie: string) =>
  actorCalled(wie).attemptsTo(
    Ensure.that(
      HetAntwoordOpDeMelding(meldingVan(bekend(laatste.inwoner, 'inwoner'))),
      equals(await actorCalled(wie).answer(HetAntwoordOpEenOnbekendeMelding())),
    ),
  ),
);

Then('staat in het werk van {string} de melding wel en de aanvraag jeugdhulp niet', (wie: string) =>
  actorCalled(wie).attemptsTo(
    Ensure.that(EigenWerk('Wmo'), includes(meldingVan(bekend(laatste.inwoner, 'inwoner')))),
    Ensure.that(EigenWerk('Wmo'), not(includes(nummerVanDeAanvraag()))),
  ),
);

Then('staat in het werk van {string} de aanvraag jeugdhulp wel en de melding niet', (wie: string) =>
  actorCalled(wie).attemptsTo(
    Ensure.that(EigenWerk('Jeugd'), includes(nummerVanDeAanvraag())),
    Ensure.that(EigenWerk('Jeugd'), not(includes(meldingVan(bekend(laatste.inwoner, 'inwoner'))))),
  ),
);

// --- Het besluit en de andere ouder (R-040, R-043) ---

let wieProbeerde: string | undefined;
let gekozenUitkomst: string | undefined;

When('{string} de toekenning van jeugdhulp vaststelt', (wie: string) =>
  actorCalled(wie).attemptsTo(StelDeToekenningVanJeugdhulpVast()),
);

When('{string} de toekenning van jeugdhulp probeert vast te stellen', (wie: string) => {
  wieProbeerde = wie;
  return actorCalled(wie).attemptsTo(ProbeerDeToekenningVanJeugdhulpVastTeStellen());
});

const geweigerdOmdat = (reden: string) =>
  actorCalled(bekend(wieProbeerde, 'wie het probeerde')).attemptsTo(Ensure.that(RedenVanDeWeigering(), equals(reden)));

Then('wordt dat geweigerd omdat over de andere ouder nog niets is vastgelegd', () =>
  geweigerdOmdat('andere ouder niet vastgelegd'),
);

Then('wordt dat geweigerd omdat de andere ouder bezwaar heeft', () => geweigerdOmdat('bezwaar van de andere ouder'));

Then('heeft {string} geen besluit bij de berichten', (ouder: string) =>
  actorCalled(ouder).attemptsTo(Ensure.that(HetBesluitInHetBericht(), equals(null))),
);

Then('heeft {string} bij de aanvraag jeugdhulp een taak {string}', (wie: string, taak: string) =>
  actorCalled(wie).attemptsTo(Ensure.that(TakenBijDeAanvraagJeugdhulp(), equals([taak]))),
);

Then('heeft {string} bij de aanvraag jeugdhulp geen taken', (wie: string) =>
  actorCalled(wie).attemptsTo(Ensure.that(TakenBijDeAanvraagJeugdhulp(), equals([]))),
);

Then(
  'ziet {string} bij haar/zijn aanvraag jeugdhulp niets over {string} of een bezwaar',
  (ouder: string, ander: string) =>
    actorCalled(ouder).attemptsTo(
      Ensure.that(HetAntwoordOpDeAanvraag('ouder'), includes(TEKSTEN.hulpvraag)),
      Ensure.that(HetAntwoordOpDeAanvraag('ouder'), not(includes(ander))),
      Ensure.that(HetAntwoordOpDeAanvraag('ouder'), not(includes('bezwaar'))),
      Ensure.that(HetAntwoordOpDeAanvraag('ouder'), not(includes('andere ouder'))),
    ),
);

Then(
  'heeft {string} een bericht met het besluit voor {string} en de laatste dag voor bezwaar',
  (ouder: string, kind: string) =>
    actorCalled(ouder).attemptsTo(
      Ensure.that(HetBesluitInHetBericht(), equals({ kind, bezwaarTot: laatsteDagVoorBezwaar() })),
    ),
);

// Een besluit per post (R-043; ADR-0031, aanvulling 2026-12-23)

Given('{string} wil over haar/zijn aanvraag jeugdhulp geen berichten in het portaal', (ouder: string) =>
  actorCalled(ouder).attemptsTo(WilGeenBerichtenInHetPortaal()),
);

When('{string} alsnog kiest voor berichten over haar/zijn aanvraag jeugdhulp in het portaal', (ouder: string) =>
  actorCalled(ouder).attemptsTo(KiesAlsnogVoorBerichtenInHetPortaal()),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} alsnog instemde met berichten over de aanvraag jeugdhulp',
  (naam: string, ouder: string) =>
    testbeheer().attemptsTo(
      Ensure.that(
        AuditOverDeAanvraagJeugdhulp(naam, ouder),
        contain({ handeling: 'instemmen met het portaal', doel: 'jeugdhulp aanvragen' }),
      ),
    ),
);

Given('{string} heeft die toekenning van jeugdhulp vastgesteld', (wie: string) =>
  actorCalled(wie).attemptsTo(StelDeToekenningVanJeugdhulpVast()),
);

When('{string} de toekenning van jeugdhulp terugstuurt met de reden {string}', (wie: string, reden: string) => {
  redenVanHetTerugsturen = reden;
  return actorCalled(wie).attemptsTo(StuurDeToekenningVanJeugdhulpTerug(reden));
});

When('gemeente {string} vastlegt dat de jeugdhulpaanbieder stopt voordat de hulp ingaat', (gemeente: string) =>
  testbeheer().attemptsTo(LaatDeJeugdhulpaanbiederStoppen(gemeente)),
);

Then('leest {string} die reden bij het besluit over jeugdhulp', (wie: string) =>
  actorCalled(wie).attemptsTo(
    Ensure.that(
      RedenVanHetTerugsturenVanJeugdhulp(),
      equals(bekend(redenVanHetTerugsturen, 'reden van het terugsturen')),
    ),
  ),
);

When('{string} de brief met het besluit opent en vastlegt dat hij vandaag is verstuurd', (wie: string) =>
  actorCalled(wie).attemptsTo(VerstuurHetBesluitPerPost()),
);

Then('staat bij het jeugddossier nog geen laatste dag voor bezwaar', () =>
  actorCalled(behandelaar()).attemptsTo(
    Ensure.that(
      HetJeugddossier().as((d) => d.bezwaarTot),
      equals(null),
    ),
  ),
);

Then('heeft de jeugdhulpaanbieder nog geen toewijzing voor die aanvraag', () =>
  testbeheer().attemptsTo(Ensure.that(HeeftEenJeugdtoewijzing(gemeente()), isFalse())),
);

Then(
  'ziet {string} bij haar/zijn aanvraag jeugdhulp dat het besluit vandaag per post is verstuurd',
  (ouder: string) => {
    const { dag, brief } = deVerstuurdeBrief();
    return actorCalled(ouder).attemptsTo(
      Ensure.that(brief, includes(TEKSTEN.motivering)),
      Ensure.that(DagWaaropHetBesluitIsVerstuurd(), equals(dag)),
    );
  },
);

Then('kan er tot zes weken na het versturen bezwaar tegen het besluit worden gemaakt', () =>
  actorCalled(behandelaar()).attemptsTo(Ensure.that(BezwaartermijnHoortBijHetVersturen(), isTrue())),
);

Then('krijgt {string} een e-mail die naar het besluit verwijst', async (ouder: string) => {
  const verwijzing = await actorCalled(ouder).answer(VerwijzingNaarHetBesluit());
  return testbeheer().attemptsTo(
    Ensure.that(
      MailsOverDeAanvraag(ouder, verwijzing).as((mails) => mails.filter((m) => m.tekst.includes(verwijzing)).length),
      equals(1),
    ),
  );
});

// Alle e-mails van dit scenario: die over het besluit, en die over de ontvangstbevestiging.
Then(
  'noemt geen e-mail aan {string} het kind {string}, de aanvraag of jeugdhulp',
  async (ouder: string, kind: string) => {
    const mails = MailsOverDeAanvraag(ouder, '').as((alle) =>
      alle.map((m) => `${m.onderwerp}\n${m.tekst}`.toLowerCase()).join('\n'),
    );
    return testbeheer().attemptsTo(
      Ensure.that(mails, not(includes(kind.toLowerCase()))),
      Ensure.that(mails, not(includes(nummerVanDeAanvraag().toLowerCase()))),
      Ensure.that(mails, not(includes('jeugd'))),
    );
  },
);

// --- De aanbieder (R-044, R-045) ---

const element = (naam: string, waarde: string): string => `${naam}>${waarde}</`;

Then(
  'krijgt de jeugdhulpaanbieder één bericht met {string} als cliënt en {string} als gezagsdrager',
  async (kind: string, ouder: string) => {
    await testbeheer().attemptsTo(WachtOpHetRetourbericht(gemeente(), 1));
    const [cliënt, gezagsdrager] = [
      await testbeheer().answer(PersoonInHetBerichtVan(kind)),
      await testbeheer().answer(PersoonInHetBerichtVan(ouder)),
    ];
    // De cliënt met BSN en naam. Het BSN van de ouder gaat niet mee: de aanbieder heeft het niet nodig (R-044).
    const inhoud = DeJeugdtoewijzing(gemeente()).as((t) => t.berichten.map((b) => b.inhoud).join('\n'));
    return testbeheer().attemptsTo(
      Ensure.that(
        DeJeugdtoewijzing(gemeente()).as((t) => t.berichten.length),
        equals(1),
      ),
      Ensure.that(inhoud, includes(element('Bsn', cliënt.bsn))),
      Ensure.that(inhoud, includes(element('Achternaam', cliënt.geslachtsnaam))),
      Ensure.that(inhoud, includes(element('Achternaam', gezagsdrager.geslachtsnaam))),
    );
  },
);

Then('staan de hulpvraag, de beoordeling en de motivering niet in dat bericht', () => {
  const inhoud = DeJeugdtoewijzing(gemeente()).as((t) => t.berichten.map((b) => b.inhoud).join('\n'));
  return testbeheer().attemptsTo(
    ...Object.values(TEKSTEN).map((tekst) => Ensure.that(inhoud, not(includes(tekst)))),
    Ensure.that(inhoud, not(includes(nummerVanDeAanvraag()))),
  );
});

When(
  '{string} de toewijzing van jeugdhulp opnieuw verstuurt en de aanbieder haar goedkeurt',
  { timeout: 2 * TIMEOUT_PER_INLOG_MS },
  async (wie: string) => {
    await testbeheer().attemptsTo(LaatDeJeugdhulpaanbieder(gemeente(), 'goedkeuren'));
    await actorCalled(wie).attemptsTo(VerstuurDeJeugdtoewijzingOpnieuw());
    await testbeheer().attemptsTo(WachtOpHetRetourbericht(gemeente(), 2));
  },
);

Then('heeft de jeugdhulpaanbieder een tweede bericht met hetzelfde toewijzingsnummer', () => {
  const eerder = eerdereJeugdtoewijzing();
  return testbeheer().attemptsTo(
    Ensure.that(
      DeJeugdtoewijzing(gemeente()).as((t) => t.toewijzingsnummer),
      equals(eerder.toewijzingsnummer),
    ),
    Ensure.that(
      DeJeugdtoewijzing(gemeente()).as((t) => t.berichten.map((b) => b.retour ?? 'nog geen antwoord').join(', ')),
      equals('afgekeurd, goedgekeurd'),
    ),
    Ensure.that(
      DeJeugdtoewijzing(gemeente()).as((t) => new Set(t.berichten.map((b) => b.kenmerk)).size),
      equals(2),
    ),
  );
});

Then('ziet {string} dat de toewijzing van jeugdhulp is geaccepteerd', (wie: string) =>
  actorCalled(wie).attemptsTo(Ensure.that(StandVanDeJeugdtoewijzing(), equals('geaccepteerd'))),
);

When(
  '{string} de toewijzing van jeugdhulp zelf afrondt met de uitkomst {string}',
  async (wie: string, uitkomst: string) => {
    gekozenUitkomst = uitkomst;
    await actorCalled(wie).attemptsTo(RondDeJeugdtoewijzingZelfAf(uitkomst));
  },
);

Then('ziet {string} dat het bericht is ingetrokken en hoe het met de hulp verder ging', (wie: string) =>
  actorCalled(wie).attemptsTo(
    Ensure.that(StandVanDeJeugdtoewijzing(), equals('ingetrokken')),
    Ensure.that(
      HoeHetMetDeJeugdhulpVerderGing(),
      equals([{ uitkomst: bekend(gekozenUitkomst, 'uitkomst'), toelichting: TEKSTEN.toelichting }]),
    ),
  ),
);

Then('is er geen bericht bij de jeugdhulpaanbieder aangekomen', () =>
  testbeheer().attemptsTo(
    Ensure.that(
      DeJeugdtoewijzing(gemeente()).as((t) => t.berichten.map((b) => b.aangenomen)),
      equals([false]),
    ),
  ),
);

When('{string} die taak probeert af te sluiten zonder uitkomst', (wie: string) => {
  wieProbeerde = wie;
  return actorCalled(wie).attemptsTo(ProbeerDeToewijzingstaakAfTeSluitenZonderUitkomst());
});

Then('wordt dat geweigerd omdat de uitkomst ontbreekt', () => geweigerdOmdat('uitkomst ontbreekt'));

// --- Afwijzen, eerst laten reageren en uitstel (R-093 en R-094; ADR-0055) ---

async function afwijzingVoorbereid(
  consulent: string,
  ouder: string,
  kind: string,
  steuntOpAfwijkendeGegevens: boolean,
): Promise<void> {
  await inBehandeling(ouder, kind, consulent);
  await actorCalled(consulent).attemptsTo(BereidEenAfwijzingVanJeugdhulpVoor(steuntOpAfwijkendeGegevens));
}

Given(
  '{string} heeft een afwijzing aangeboden op de aanvraag van {string} voor {string}, omdat het gezin het zelf of met anderen kan oplossen',
  VOORGESCHIEDENIS,
  async (consulent: string, ouder: string, kind: string) => {
    await afwijzingVoorbereid(consulent, ouder, kind, false);
    await actorCalled(consulent).attemptsTo(BiedDeAfwijzingVanJeugdhulpAan());
  },
);

Given(
  '{string} heeft een afwijzing voorbereid op de aanvraag van {string} voor {string}, die steunt op gegevens die afwijken van wat de ouder gaf',
  VOORGESCHIEDENIS,
  (consulent: string, ouder: string, kind: string) => afwijzingVoorbereid(consulent, ouder, kind, true),
);

When('{string} de afwijzing van jeugdhulp aanbiedt', (wie: string) =>
  actorCalled(wie).attemptsTo(BiedDeAfwijzingVanJeugdhulpAan()),
);

When('{string} probeert de afwijzing van jeugdhulp aan te bieden', (wie: string) => {
  wieProbeerde = wie;
  return actorCalled(wie).attemptsTo(ProbeerDeAfwijzingVanJeugdhulpAanTeBieden());
});

Then('wordt dat geweigerd omdat de ouder eerst mag reageren', () => geweigerdOmdat('reactie nog niet gevraagd'));

When('{string} de ouder vraagt om uiterlijk morgen te reageren', (wie: string) =>
  actorCalled(wie).attemptsTo(VraagDeOuderOmEenReactie()),
);

When('{string} de ouder om een reactie probeert te vragen', (wie: string) => {
  wieProbeerde = wie;
  return actorCalled(wie).attemptsTo(ProbeerDeOuderOmEenReactieTeVragen());
});

Then('wordt dat geweigerd omdat de ouder niet meer bevoegd is', () => geweigerdOmdat('aanvrager niet bevoegd'));

Then(
  'leest {string} in een bericht over de aanvraag jeugdhulp wat er afwijkt en dat reageren kan tot en met morgen',
  (ouder: string) =>
    actorCalled(ouder).attemptsTo(Ensure.that(DeReactievraagOverJeugdhulp(), equals(deReactievraag()))),
);

When('{string} vastlegt wat de ouder vandaag per telefoon zei', (wie: string) =>
  actorCalled(wie).attemptsTo(LegDeReactieVanDeOuderVast()),
);

Then('ziet {string} bij het besluit over jeugdhulp wat de ouder zei', (wie: string) =>
  actorCalled(wie).attemptsTo(Ensure.that(HetAangebodenBesluitOverJeugdhulp(), includes(TEKSTEN.reactie))),
);

// Vaststellen is voor een toekenning en een afwijzing dezelfde handeling.
When('{string} de afwijzing van jeugdhulp vaststelt', (wie: string) =>
  actorCalled(wie).attemptsTo(StelDeToekenningVanJeugdhulpVast()),
);

Then(
  'leest {string} dat de aanvraag jeugdhulp is afgewezen, met de grond, het artikel uit de verordening en de motivering',
  (ouder: string) => {
    const tekst = DeTekstVanHetBesluitOverJeugdhulp();
    return actorCalled(ouder).attemptsTo(
      Ensure.that(tekst, includes('Wij wijzen uw aanvraag van ')),
      Ensure.that(tekst, includes('Uw gezin kan dit oplossen zonder jeugdhulp van de gemeente')),
      Ensure.that(tekst, includes(`art. 2.3 lid 1, en Verordening jeugdhulp ${gemeente()} 2027 (synthetisch), art. 5`)),
      Ensure.that(tekst, includes(TEKSTEN.motivering)),
    );
  },
);

When('{string} vastlegt dat de ouder vandaag per e-mail instemde met een week uitstel', (wie: string) =>
  actorCalled(wie).attemptsTo(LegEenWeekUitstelBijJeugdhulpVast()),
);

Then('leest {string} bij haar/zijn aanvraag jeugdhulp een uiterste beslisdatum van een week later', (ouder: string) =>
  actorCalled(ouder).attemptsTo(Ensure.that(DeOuderLeestEenWeekLater(), isTrue())),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} bij de aanvraag jeugdhulp een {string} vastlegde',
  (naam: string, wie: string, wat: string) =>
    testbeheer().attemptsTo(
      Ensure.that(
        AuditOverDeAanvraagJeugdhulp(naam, wie),
        contain({ handeling: `${wat} vastleggen`, doel: 'jeugdhulp beoordelen' }),
      ),
    ),
);

// --- Om een aanvulling vragen en niet behandelen (R-094; ADR-0055) ---

When('{string} de ouder vraagt om de aanvraag jeugdhulp binnen een week aan te vullen', (wie: string) =>
  actorCalled(wie).attemptsTo(VraagDeOuderOmEenAanvulling()),
);

Then(
  'leest {string} in een bericht over de aanvraag jeugdhulp wat er ontbreekt en dat aanvullen een week kan',
  (ouder: string) => actorCalled(ouder).attemptsTo(Ensure.that(DeAanvulvraagOverJeugdhulp(), equals(deAanvulvraag()))),
);

Then('leest {string} bij haar/zijn aanvraag jeugdhulp nog geen uiterste beslisdatum', (ouder: string) =>
  actorCalled(ouder).attemptsTo(Ensure.that(DeUitersteBeslisdatumVolgensDeOuder(), equals(null))),
);

When('{string} vastlegt dat de aanvulling van de ouder vandaag per e-mail binnenkwam', (wie: string) =>
  actorCalled(wie).attemptsTo(LegDeAanvullingVanDeOuderVast()),
);

Then('leest {string} bij haar/zijn aanvraag jeugdhulp weer de uiterste beslisdatum', (ouder: string) =>
  actorCalled(ouder).attemptsTo(
    Ensure.that(DeUitersteBeslisdatumVolgensDeOuder(), equals(beslisdatumBijHetAanvragen())),
  ),
);

When('er niets binnenkomt en de tijd om aan te vullen voorbij is', () =>
  testbeheer().attemptsTo(LaatDeTijdOmAanTeVullenVerstrijken(gemeente())),
);

When('{string} voorbereidt om de aanvraag jeugdhulp niet te behandelen en dat aanbiedt', (wie: string) =>
  actorCalled(wie).attemptsTo(BereidVoorOmJeugdhulpNietTeBehandelen(), BiedDeAfwijzingVanJeugdhulpAan()),
);

Then('ziet {string} bij het besluit over jeugdhulp wat er ontbreekt', (wie: string) =>
  actorCalled(wie).attemptsTo(Ensure.that(HetAangebodenBesluitOverJeugdhulp(), includes(TEKSTEN.stuk))),
);

// Vaststellen is voor elke uitkomst dezelfde handeling.
When('{string} vaststelt dat de aanvraag jeugdhulp niet wordt behandeld', (wie: string) =>
  actorCalled(wie).attemptsTo(StelDeToekenningVanJeugdhulpVast()),
);

Then(
  'leest {string} dat de aanvraag jeugdhulp niet wordt behandeld, met wat er ontbreekt en dat opnieuw aanvragen kan',
  (ouder: string) => {
    const tekst = DeTekstVanHetBesluitOverJeugdhulp();
    return actorCalled(ouder).attemptsTo(
      Ensure.that(tekst, includes('Wij behandelen uw aanvraag van ')),
      Ensure.that(tekst, includes(TEKSTEN.stuk)),
      Ensure.that(tekst, includes('U kunt opnieuw een aanvraag doen.')),
      Ensure.that(tekst, includes(TEKSTEN.motivering)),
    );
  },
);

// --- Intrekken (R-049; ADR-0045, aanvulling Jeugd) ---

When('{string} vastlegt dat {string} de aanvraag jeugdhulp vandaag per telefoon introk', (wie: string, ouder: string) =>
  actorCalled(wie).attemptsTo(LegIntrekkenVanJeugdhulpVast(ouder)),
);

When('{string} probeert vast te leggen dat {string} de aanvraag jeugdhulp introk', (wie: string, ouder: string) => {
  wieProbeerde = wie;
  return actorCalled(wie).attemptsTo(ProbeerIntrekkenVanJeugdhulpVastTeLeggen(ouder));
});

Then('wordt dat geweigerd omdat de andere ouder ook het gezag heeft', () =>
  geweigerdOmdat('andere ouder heeft ook het gezag'),
);

Then(
  'heeft {string} een bericht dat de aanvraag jeugdhulp voor {string} vandaag is ingetrokken',
  (ouder: string, kind: string) =>
    actorCalled(ouder).attemptsTo(
      Ensure.that(HetIntrekkenInHetBericht(), equals({ kind, ingetrokkenOp: deDagVanIntrekken() })),
    ),
);

Then('heeft {string} geen bericht dat de aanvraag jeugdhulp is ingetrokken', (ouder: string) =>
  actorCalled(ouder).attemptsTo(Ensure.that(HetIntrekkenInHetBericht(), equals(null))),
);

Then('ziet {string} bij haar/zijn aanvraag jeugdhulp dat ze vandaag is ingetrokken', (ouder: string) =>
  actorCalled(ouder).attemptsTo(Ensure.that(DagWaaropDeAanvraagIsIngetrokken(), equals(deDagVanIntrekken()))),
);

Then('is het jeugddossier gesloten zonder bewaartermijn', () =>
  actorCalled(behandelaar()).attemptsTo(
    Ensure.that(
      HetJeugddossier().as((d) => d.gesloten),
      isTrue(),
    ),
    Ensure.that(
      HetJeugddossier().as((d) => d.bewaartermijnJaren),
      equals(null),
    ),
  ),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} het intrekken van de aanvraag jeugdhulp vastlegde',
  (naam: string, wie: string) =>
    testbeheer().attemptsTo(
      Ensure.that(
        AuditOverDeAanvraagJeugdhulp(naam, wie),
        contain({ handeling: 'aanvraag intrekken', doel: 'jeugdhulp beoordelen' }),
      ),
    ),
);

// --- Doorsturen, sluiten en weer openen (R-095 en R-096; ADR-0055) ---

Given('{string} heeft vastgelegd dat {string} in een andere gemeente woont', (wie: string, kind: string) =>
  actorCalled(wie).attemptsTo(LegWoonplaatsInEenAndereGemeenteVast(kind)),
);

When('{string} vastlegt dat zij/hij de aanvraag jeugdhulp vandaag naar die gemeente doorstuurde', (wie: string) =>
  actorCalled(wie).attemptsTo(StuurDeAanvraagJeugdhulpDoor()),
);

When('{string} de aanvraag jeugdhulp naar een andere gemeente probeert door te sturen', (wie: string) => {
  wieProbeerde = wie;
  return actorCalled(wie).attemptsTo(ProbeerDeAanvraagJeugdhulpDoorTeSturen());
});

Then('wordt dat geweigerd omdat het kind volgens de vastlegging niet in een andere gemeente woont', () =>
  geweigerdOmdat('woonplaats niet in een andere gemeente'),
);

Then(
  'leest {string} in een bericht naar welke gemeente de aanvraag jeugdhulp voor {string} ging en waarom',
  (ouder: string, kind: string) =>
    actorCalled(ouder).attemptsTo(Ensure.that(HetDoorsturenInHetBericht(), equals({ ...deJeugddoorsturing(), kind }))),
);

Then(
  'ziet {string} bij haar/zijn aanvraag jeugdhulp dat ze vandaag is doorgestuurd, zonder uiterste beslisdatum',
  (ouder: string) =>
    actorCalled(ouder).attemptsTo(
      Ensure.that(DagWaaropDeAanvraagIsDoorgestuurd(), equals(vandaag())),
      Ensure.that(DeUitersteBeslisdatumVolgensDeOuder(), equals(null)),
    ),
);

Given('{string} heeft dezelfde jeugdhulp voor {string} al eerder aangevraagd', (ouder: string, kind: string) =>
  actorCalled(ouder).attemptsTo(VraagEerderDezelfdeJeugdhulpAan(kind)),
);

When('{string} de zaak over jeugdhulp sluit omdat de eerdere aanvraag doorloopt', (wie: string) =>
  actorCalled(wie).attemptsTo(SluitDeDubbeleJeugdzaak()),
);

When('{string} de zaak over jeugdhulp sluit omdat {string} is overleden', (wie: string, kind: string) =>
  actorCalled(wie).attemptsTo(SluitDeJeugdzaakNaOverlijden(kind)),
);

When('{string} de zaak over jeugdhulp weer opent', (wie: string) => actorCalled(wie).attemptsTo(OpenDeJeugdzaakWeer()));

Then(
  'leest {string} in een bericht dat de zaak over jeugdhulp vandaag is gesloten, met het nummer van de eerdere aanvraag',
  (ouder: string) => {
    const sluiting = HetSluitenInHetBericht().as((s) => {
      if (s === null) throw new Error(`${ouder} heeft geen bericht dat de zaak over jeugdhulp is gesloten`);
      return s;
    });
    return actorCalled(ouder).attemptsTo(
      Ensure.that(sluiting.geslotenOp, equals(vandaag())),
      Ensure.that(sluiting.reden, includes(nummerVanDeEerdereAanvraag())),
    );
  },
);

Then('heeft {string} geen bericht dat de zaak over jeugdhulp is gesloten', (ouder: string) =>
  actorCalled(ouder).attemptsTo(Ensure.that(HetSluitenInHetBericht(), equals(null))),
);

Then('ziet {string} de toekenning van jeugdhulp niet meer bij de besluiten om vast te stellen', (wie: string) =>
  actorCalled(wie).attemptsTo(Ensure.that(LigtHetBesluitOverJeugdhulpTerVaststelling(), isFalse())),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} bij de aanvraag jeugdhulp {string} deed',
  (naam: string, wie: string, handeling: string) =>
    testbeheer().attemptsTo(
      Ensure.that(AuditOverDeAanvraagJeugdhulp(naam, wie), contain({ handeling, doel: 'jeugdhulp beoordelen' })),
    ),
);

// --- Het dossier (R-046) ---

When('{string} het jeugddossier sluit', (wie: string) => actorCalled(wie).attemptsTo(SluitHetJeugddossier()));

When('{string} het jeugddossier probeert te sluiten', (wie: string) => {
  wieProbeerde = wie;
  return actorCalled(wie).attemptsTo(ProbeerHetJeugddossierTeSluiten());
});

Then('wordt dat geweigerd en staat erbij dat er nog een taak open is', async () => {
  await geweigerdOmdat('er staat nog iets open');
  return actorCalled(bekend(wieProbeerde, 'wie het probeerde')).attemptsTo(
    Ensure.that(WatErOpenstaat(), contain('open taak')),
  );
});

const dossier = () => HetJeugddossier();

Then('is het jeugddossier nog open', () =>
  actorCalled(behandelaar()).attemptsTo(
    Ensure.that(
      dossier().as((d) => d.gesloten),
      isFalse(),
    ),
  ),
);

Then('staat bij het jeugddossier dat het twintig jaar bewaard blijft', () =>
  actorCalled(behandelaar()).attemptsTo(
    Ensure.that(
      dossier().as((d) => d.gesloten),
      isTrue(),
    ),
    Ensure.that(
      dossier().as((d) => d.bewaartermijnJaren),
      equals(20),
    ),
  ),
);

Then('staat erbij tot wanneer er bezwaar tegen het besluit kan', () =>
  actorCalled(behandelaar()).attemptsTo(
    Ensure.that(
      dossier().as((d) => d.bezwaarTot),
      equals(laatsteDagVoorBezwaar()),
    ),
  ),
);

// --- Herverdelen (R-041) ---

When(
  'teamleider {string} de aanvraag jeugdhulp van {string} aan {string} geeft',
  (teamleider: string, van: string, naar: string) =>
    actorCalled(teamleider).attemptsTo(HerverdeelDeAanvraagJeugdhulp(van, naar)),
);

Then('kan {string} haar/zijn beoordeling niet meer opslaan', (wie: string) =>
  actorCalled(wie).attemptsTo(Ensure.that(OpslaanVanDeBeoordeling(), equals('geweigerd'))),
);

// --- Waar ligt het werk (R-084) ---

Then(
  'ziet teamleider {string} de aanvraag jeugdhulp in de stap {string}, zonder de naam van {string}',
  (teamleider: string, stap: string, consulent: string) =>
    actorCalled(teamleider).attemptsTo(
      Ensure.that(DeAanvraagJeugdhulpInDeStap(stap), includes('"dagen":0')),
      Ensure.that(DeAanvraagJeugdhulpInDeStap(stap), not(includes(consulent))),
    ),
);

Then('ziet teamleider {string} de aanvraag jeugdhulp niet in de stap {string}', (teamleider: string, stap: string) =>
  actorCalled(teamleider).attemptsTo(Ensure.that(DeAanvraagJeugdhulpInDeStap(stap), equals(null))),
);

Then('krijgt {string} niet te zien waar het werk van het Jeugdteam ligt', (consulent: string) =>
  actorCalled(consulent).attemptsTo(Ensure.that(DeAanvraagJeugdhulpInDeStap('Vaststellen'), equals('geweigerd'))),
);
