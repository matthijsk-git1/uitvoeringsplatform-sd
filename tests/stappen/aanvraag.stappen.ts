import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, contain, equals, includes, isGreaterThan, isTrue, matches, not } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import {
  AFWIJKING,
  aanvulvraag,
  BereidNietBehandelenVoor,
  DeAanvulvraagBijDeBerichten,
  LaatDeAanvultermijnVerstrijken,
  LegDeAanvullingVast,
  MOTIVERING_NIET_BEHANDELEN,
  ProbeerNietBehandelenVoorTeBereiden,
  STUK,
  VraagOmEenAanvulling,
  AanvraagdatumIsVandaag,
  AuditOverDeAanvraagVan,
  BekijkDeConceptbeschikkingVan,
  BekijkDeLijstBesluiten,
  BereidEenAfwijzingVoor,
  BereidEenToekenningVoor,
  BerichtMetDeBeschikkingVan,
  BevestigingVanDeAanvraagBijDeBerichten,
  BiedDeConceptbeschikkingAan,
  DeBeschikkingBijDeBerichten,
  DeEigenAanvraag,
  DeReactievraagBijDeBerichten,
  GemeenteVan,
  HetBekekenBesluit,
  InDeLijstBesluiten,
  IngetrokkenVolgensHetBericht,
  KennisgeverOverDeBeschikking,
  HeeftNooitIngestemd,
  KiesAlsnogVoorHetPortaal,
  KeurDeConceptbeschikkingGoed,
  LaatDeOnderzoekstermijnVerstrijken,
  LegDeReactieVast,
  LegEenWeekUitstelVast,
  LegVastDatDeAanvraagIsIngetrokken,
  MOTIVERING,
  MOTIVERING_AFWIJZING,
  OpenDeBeschikkingOmVastTeStellen,
  ProbeerAanTeVragen,
  ProbeerDeConceptbeschikkingAanTeBieden,
  ProbeerDeConceptbeschikkingGoedTeKeuren,
  ProbeerEenAanvraagTeRegistrerenDieMorgenKomt,
  ProbeerTerugTeSturenZonderReden,
  ProbeerVastTeStellen,
  ProbeerVastTeStellenVanafHetOpenScherm,
  REACTIE,
  RedenVanDeGeweigerdeAanvraag,
  RedenVanDeGeweigerdeHandeling,
  RegistreerEenAanvraagVan,
  StandVanDeConceptbeschikking,
  StelVastEnMaakBekend,
  StelVastVoorDePost,
  StuurDeConceptbeschikkingTerug,
  TakenBijDeMeldingVan,
  ToetsBijDeBeschikkingVan,
  UitersteDatumHoortBijDeAanvraagdatum,
  UitersteDatumIsEenWeekLater,
  VerslagversieInDeBeschikkingVan,
  VerstuurDeBeschikkingPerPost,
  VraagAan,
  VraagOmEenReactie,
  WatErOntbreekt,
  aanvraagVan,
  aanvraagdatumVan,
  deVerstuurdeBeschikking,
  uitersteDatumVan,
  voorzieningVan,
} from '../dsl/aanvraag.ts';
import { MailsAanHetEigenAdres, ProbeerHetBerichtTeOpenen, WACHT_OP_DE_KENNISGEVER_MS } from '../dsl/berichten.ts';
import {
  AuditOverDeMeldingVan,
  KiesEenAndereAanbieder,
  MaakLidVanHetPortaalteam,
  MeldZichVoorZichzelf,
  StatusVanDeEigenZaak,
  dagErna,
  meldingVan,
  meldingsdatumVan,
} from '../dsl/portaal.ts';
import { ErBijGekomen, OnthoudWatAlBekendWas, vandaag } from '../dsl/raadplegingen.ts';
import { VerstrekHetVerslag, VulHetVerslagIn, WijsDeMeldingToe, ZEVEN_ONDERWERPEN } from '../dsl/verslag.ts';
import {
  AfgerondVolgensDeLijst,
  AuditregelsOver,
  BekijkDeTeamwerkvoorraad,
  BekijkDeWerkvoorraad,
  EinddatumVan,
  TermijnstatusVan,
  GeefOokDeRolConsulent,
  LegVast,
  MeldingenInDeWerkvoorraad,
  TekstVanDeRegel,
  TermijnVan,
  UitkomstVanDePoging,
  WieAanZetIsBij,
} from '../dsl/werkvoorraad.ts';
import type { Ketengedrag } from '../dsl/poorten.ts';
import { LaatDeAanbieder } from '../dsl/toewijzing.ts';
import { achtergrond, bekend, laatste, scenario } from './gedeeld.ts';
import { TESTBEHEER, TIMEOUT_PER_INLOG_MS } from './serenity.ts';

// Stappen voor aanvragen-en-beschikken.feature (R-025 tot en met R-030; ADR-0037). De achtergrond met gemeenten,
// inwoners en consulenten, melden, toewijzen en het verslag verstrekken staan in werkvoorraad-, melden- en
// verslag.stappen.ts; de werkvoorraad bekijken in werkvoorraad.stappen.ts; "bekijkt wie zijn gegevens zag" en "staat de
// geweigerde poging van ... in de audittrail" in raadplegingen.stappen.ts (dat hier naartoe verwijst voor de pogingen
// van dit bestand). Alleen de DSL; geen HTTP, browser of database. "De conceptbeschikking" en "de beschikking" zonder
// naam horen bij de melding van de inwoner van het scenario; "zij" is wie het laatst iets probeerde.

const cliënt = (): string => bekend(laatste.inwoner, 'inwoner van de aanvraag');
const consulent = (): string => bekend(laatste.toegewezenAan, 'consulent van de melding');
const wieProbeerde = (): string => bekend(laatste.consulent, 'wie het probeerde');
export const gemeenteVan = (inwoner: string): string => {
  const gevonden = achtergrond.inwoners.find((i) => i.naam === inwoner);
  if (!gevonden) throw new Error(`De achtergrond noemt de gemeente van ${inwoner} niet`);
  return gevonden.gemeente;
};

// Een stap die een hele voorgeschiedenis klaarzet, logt via de browser tot vier keer in (de inwoner, de consulent, de
// toetser en de besluitvormer); elke inlog krijgt de tijd van een stap (LES-0016).
const VOORGESCHIEDENIS = { timeout: 5 * TIMEOUT_PER_INLOG_MS };

// Wie in een gemeente toetst en wie vaststelt, uit de achtergrond. In Vlietdorp is dat dezelfde persoon; Heuvelstad
// toetst niet (besluit 5 en 7 van briefing E).
const toetsers = new Map<string, string>();
const besluitvormers = new Map<string, string>();
const uitDeAchtergrond = (rollen: Map<string, string>, rol: string, gemeente: string): string => {
  const naam = rollen.get(gemeente);
  if (!naam) throw new Error(`De achtergrond noemt geen ${rol} voor gemeente ${gemeente}`);
  return naam;
};

/** De eerste consulent uit de achtergrond die voor de gemeente van de inwoner werkt. */
async function consulentVoor(inwoner: string): Promise<string> {
  const gemeente = await actorCalled(TESTBEHEER).answer(GemeenteVan(inwoner));
  for (const naam of achtergrond.consulenten) {
    if ((await actorCalled(TESTBEHEER).answer(GemeenteVan(naam))) === gemeente) return naam;
  }
  throw new Error(`De achtergrond noemt geen consulent voor de gemeente van ${inwoner}`);
}

// --- De achtergrond ---

Given('toetser en besluitvormer {string} werkt voor gemeente {string}', (naam: string, gemeente: string) => {
  toetsers.set(gemeente, naam);
  besluitvormers.set(gemeente, naam);
  return actorCalled(TESTBEHEER).attemptsTo(LegVast(naam, gemeente));
});

Given('besluitvormer {string} werkt voor gemeente {string}', (naam: string, gemeente: string) => {
  toetsers.delete(gemeente);
  besluitvormers.set(gemeente, naam);
  return actorCalled(TESTBEHEER).attemptsTo(LegVast(naam, gemeente));
});

// De instelling per gemeente staat in de database (migratie 0029): de testgemeenten krijgen haar bij het migreren. De
// stap zet niets; de scenario's toetsen het gedrag (Vlietdorp: het concept wacht op de toets; Heuvelstad: de
// beschikking legt vast dat er geen toets gold).
Given('gemeente {string} toetst elke beschikking en gemeente {string} geen', (wel: string, niet: string) => {
  if (!toetsers.has(wel)) throw new Error(`De achtergrond noemt geen toetser voor gemeente ${wel}`);
  if (toetsers.has(niet)) throw new Error(`De achtergrond noemt een toetser voor gemeente ${niet}, die niet toetst`);
});

// --- Voorgeschiedenis ---

/** Melden met instemming, toewijzen, het verslag verstrekken en aanvragen: zo kan een aanvraag (R-016, R-025). */
async function aanvraagGedaan(inwoner: string, voorziening: string, behandelaar: string): Promise<void> {
  laatste.inwoner = inwoner;
  laatste.toegewezenAan = behandelaar;
  await actorCalled(inwoner).attemptsTo(MeldZichVoorZichzelf(true));
  await actorCalled(TESTBEHEER).attemptsTo(WijsDeMeldingToe(inwoner, behandelaar));
  await actorCalled(behandelaar).attemptsTo(VulHetVerslagIn(inwoner, ZEVEN_ONDERWERPEN), VerstrekHetVerslag(inwoner));
  await actorCalled(inwoner).attemptsTo(VraagAan(voorziening));
}

async function wachtOpDeToets(inwoner: string, behandelaar: string): Promise<void> {
  await aanvraagGedaan(inwoner, 'hulp bij het huishouden', behandelaar);
  await actorCalled(behandelaar).attemptsTo(
    BereidEenToekenningVoor(inwoner, true),
    BiedDeConceptbeschikkingAan(inwoner),
  );
}

Given(
  '{string} heeft een aanvraag gedaan voor {string} bij een melding van {string}',
  VOORGESCHIEDENIS,
  (inwoner: string, voorziening: string, behandelaar: string) => aanvraagGedaan(inwoner, voorziening, behandelaar),
);

Given('de onderzoekstermijn bij de melding van {string} is verstreken zonder verslag', (inwoner: string) =>
  actorCalled(TESTBEHEER).attemptsTo(LaatDeOnderzoekstermijnVerstrijken(inwoner)),
);

Given(
  '{string} heeft een toekenning voorbereid met een motivering, een ingangsdatum, een einddatum en een omvang',
  (behandelaar: string) => actorCalled(behandelaar).attemptsTo(BereidEenToekenningVoor(cliënt(), true)),
);

Given('{string} heeft een toekenning voorbereid zonder motivering', (behandelaar: string) =>
  actorCalled(behandelaar).attemptsTo(BereidEenToekenningVoor(cliënt(), false)),
);

Given('{string} heeft een toekenning voorbereid en aangeboden', (behandelaar: string) =>
  actorCalled(behandelaar).attemptsTo(BereidEenToekenningVoor(cliënt(), true), BiedDeConceptbeschikkingAan(cliënt())),
);

Given(
  'een conceptbeschikking voor {string} van {string} wacht op de toets',
  VOORGESCHIEDENIS,
  (inwoner: string, behandelaar: string) => wachtOpDeToets(inwoner, behandelaar),
);

// Wie voorbereidde, toetst niet (R-029). De toetser krijgt voor dit scenario ook de rol consulent en de melding, als
// testgegevens, en slaat dan zelf een versie van het concept op en biedt haar aan.
Given(
  'een conceptbeschikking voor {string} wacht op de toets, en {string} werkte mee aan de voorbereiding',
  VOORGESCHIEDENIS,
  async (inwoner: string, toetser: string) => {
    await aanvraagGedaan(inwoner, 'hulp bij het huishouden', await consulentVoor(inwoner));
    await actorCalled(TESTBEHEER).attemptsTo(GeefOokDeRolConsulent(toetser), WijsDeMeldingToe(inwoner, toetser));
    laatste.toegewezenAan = toetser;
    await actorCalled(toetser).attemptsTo(BereidEenToekenningVoor(inwoner, true), BiedDeConceptbeschikkingAan(inwoner));
  },
);

Given(
  'een conceptbeschikking voor {string} van {string} is goedgekeurd door {string}',
  VOORGESCHIEDENIS,
  async (inwoner: string, behandelaar: string, toetser: string) => {
    await wachtOpDeToets(inwoner, behandelaar);
    await actorCalled(toetser).attemptsTo(KeurDeConceptbeschikkingGoed(inwoner));
  },
);

// Zonder instemming: de consulent registreert de aanvraag (de onderzoekstermijn is verstreken), bereidt voor en biedt
// aan, en de toetser van de gemeente keurt goed.
Given(
  'voor {string} is een aanvraag geregistreerd en een conceptbeschikking goedgekeurd',
  VOORGESCHIEDENIS,
  async (inwoner: string) => {
    laatste.inwoner = inwoner;
    await actorCalled(consulent()).attemptsTo(
      RegistreerEenAanvraagVan(inwoner, 'begeleiding'),
      BereidEenToekenningVoor(inwoner, true),
      BiedDeConceptbeschikkingAan(inwoner),
    );
    const toetser = uitDeAchtergrond(toetsers, 'toetser', gemeenteVan(inwoner));
    await actorCalled(toetser).attemptsTo(KeurDeConceptbeschikkingGoed(inwoner));
  },
);

// De hele weg tot en met de bekendmaking, met de mensen uit de achtergrond. De inwoner onthoudt eerst wie zijn
// gegevens al zag, zodat "wie zag mijn gegevens" alleen telt wat er in dit scenario bij kwam (LES-0011).
//
// `ketengedrag`: wat de nagebootste keten met het bericht voor de aanbieder doet (ADR-0038). Dat moet er vóór het
// bekendmaken staan: de verzender biedt het bericht aan en verwerkt het retourbericht in één ronde.
export const TIJD_VOOR_BEKENDMAKEN = { timeout: 6 * TIMEOUT_PER_INLOG_MS };
export async function maakDeBeschikkingBekend(inwoner: string, ketengedrag?: Ketengedrag): Promise<void> {
  const gemeente = gemeenteVan(inwoner);
  await actorCalled(inwoner).attemptsTo(OnthoudWatAlBekendWas());
  await wachtOpDeToets(inwoner, await consulentVoor(inwoner));
  if (toetsers.has(gemeente)) {
    await actorCalled(uitDeAchtergrond(toetsers, 'toetser', gemeente)).attemptsTo(
      KeurDeConceptbeschikkingGoed(inwoner),
    );
  }
  if (ketengedrag !== undefined) {
    await actorCalled(TESTBEHEER).attemptsTo(LaatDeAanbieder(gemeente, inwoner, ketengedrag));
  }
  await actorCalled(uitDeAchtergrond(besluitvormers, 'besluitvormer', gemeente)).attemptsTo(
    StelVastEnMaakBekend(inwoner),
  );
}

// In toewijzing-naar-aanbieder.feature houdt deze stap het bericht eerst vast met een transportfout: de volgende stap
// zegt wat de aanbieder doet (toewijzing.stappen.ts). Elders doet de keten wat ze zonder aanwijzing doet.
Given('de beschikking voor {string} is bekendgemaakt', TIJD_VOOR_BEKENDMAKEN, (inwoner: string) =>
  maakDeBeschikkingBekend(
    inwoner,
    scenario.bestand === 'toewijzing-naar-aanbieder.feature' ? 'transportfout' : undefined,
  ),
);

// --- De aanvraag (R-025, R-026) ---

When('{string} een aanvraag doet voor {string}', (inwoner: string, voorziening: string) => {
  laatste.inwoner = inwoner;
  return actorCalled(inwoner).attemptsTo(VraagAan(voorziening));
});

/** Een poging in het portaal; de weigering staat in de audittrail op de melding (ADR-0037). */
const probeerAanTeVragen = (wie: string, bijDeMeldingVan: string, voorziening: string) => {
  laatste.consulent = wie;
  laatste.inwoner = bijDeMeldingVan;
  laatste.poging = 'aanvragen';
  return actorCalled(wie).attemptsTo(ProbeerAanTeVragen(bijDeMeldingVan, voorziening));
};

When('{string} probeert een aanvraag te doen voor {string}', (inwoner: string, voorziening: string) =>
  probeerAanTeVragen(inwoner, inwoner, voorziening),
);

When('{string} probeert nog een aanvraag te doen bij die melding', (inwoner: string) =>
  probeerAanTeVragen(inwoner, inwoner, voorzieningVan(inwoner)),
);

When('{string} probeert een aanvraag te doen bij de melding van {string}', (wie: string, inwoner: string) =>
  probeerAanTeVragen(wie, inwoner, 'hulp bij het huishouden'),
);

When(
  '{string} een aanvraag van {string} registreert voor {string}, ontvangen vandaag',
  (behandelaar: string, inwoner: string, voorziening: string) => {
    laatste.inwoner = inwoner;
    return actorCalled(behandelaar).attemptsTo(RegistreerEenAanvraagVan(inwoner, voorziening));
  },
);

When(
  '{string} probeert een aanvraag van {string} te registreren voor {string}, ontvangen morgen',
  (behandelaar: string, inwoner: string, voorziening: string) => {
    laatste.consulent = behandelaar;
    laatste.inwoner = inwoner;
    return actorCalled(behandelaar).attemptsTo(ProbeerEenAanvraagTeRegistrerenDieMorgenKomt(inwoner, voorziening));
  },
);

Then('is vandaag de aanvraagdatum', () =>
  actorCalled(TESTBEHEER).attemptsTo(Ensure.that(AanvraagdatumIsVandaag(cliënt()), isTrue())),
);

Then('noemt de bevestiging de uiterste datum van de beslissing die bij die aanvraagdatum hoort', () =>
  actorCalled(TESTBEHEER).attemptsTo(Ensure.that(UitersteDatumHoortBijDeAanvraagdatum(cliënt()), isTrue())),
);

Then('heeft {string} een bericht "ontvangstbevestiging aanvraag" met de voorziening en die datum', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(
    Ensure.that(
      BevestigingVanDeAanvraagBijDeBerichten(),
      equals({ voorziening: voorzieningVan(inwoner), uitersteDatum: uitersteDatumVan(inwoner) }),
    ),
  ),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} een aanvraag heeft gedaan, met doel {string}',
  (gemeente: string, inwoner: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(
        AuditOverDeAanvraagVan(gemeente, inwoner),
        contain({ handeling: 'aanvragen', doel, door: 'de cliënt' }),
      ),
    ),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} de aanvraag heeft geregistreerd',
  (gemeente: string, behandelaar: string) => {
    const aanvraag = aanvraagVan(cliënt());
    return actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(
        AuditregelsOver(gemeente, behandelaar, aanvraag),
        contain({ melding: aanvraag, handeling: 'aanvraag registreren', doel: 'besluit voorbereiden' }),
      ),
    );
  },
);

const aanvraagGeweigerdOmdat = (reden: string) =>
  actorCalled(wieProbeerde()).attemptsTo(Ensure.that(RedenVanDeGeweigerdeAanvraag(), equals(reden)));

Then('wordt de aanvraag geweigerd omdat het onderzoek nog loopt', () =>
  aanvraagGeweigerdOmdat('aanvragen nog niet mogelijk'),
);
Then('wordt de aanvraag geweigerd omdat er al een aanvraag is', () => aanvraagGeweigerdOmdat('al aangevraagd'));
Then('wordt de aanvraag geweigerd omdat de dag van ontvangst in de toekomst ligt', () =>
  aanvraagGeweigerdOmdat('dag van ontvangst in de toekomst'),
);
Then('krijgt zij/hij te horen dat de melding niet gevonden is', () => aanvraagGeweigerdOmdat('niet gevonden'));

Then('blijft de eerste aanvraag ongewijzigd, met dezelfde aanvraagdatum', () => {
  const inwoner = cliënt();
  return actorCalled(inwoner).attemptsTo(
    Ensure.that(
      DeEigenAanvraag(),
      equals({
        aanvraagdatum: aanvraagdatumVan(inwoner),
        voorziening: voorzieningVan(inwoner),
        besluitVerstuurdOp: null,
        ingetrokkenOp: null,
        uitersteDatum: uitersteDatumVan(inwoner),
      }),
    ),
  );
});

// --- De beslistermijn in de werkvoorraad (R-027) ---

Then(
  'staat de melding van {string} erin met de termijn {string} en de uiterste datum van de beslissing',
  (inwoner: string, termijn: string) =>
    actorCalled(wieProbeerde()).attemptsTo(
      Ensure.that(TermijnVan(meldingVan(inwoner)), equals(termijn)),
      Ensure.that(EinddatumVan(meldingVan(inwoner)), equals(uitersteDatumVan(inwoner))),
    ),
);

// De meldingen uit het portaal liggen bij het standaardteam; de teamleider wordt daar voor dit scenario teamleider
// van (testgegeven; ruimOp haalt het weer weg).
Then(
  'ziet teamleider {string} in de teamwerkvoorraad dezelfde termijn en datum, zonder de gevraagde voorziening',
  async (teamleider: string) => {
    const inwoner = cliënt();
    await actorCalled(TESTBEHEER).attemptsTo(MaakLidVanHetPortaalteam(teamleider, 'teamleider'));
    return actorCalled(teamleider).attemptsTo(
      BekijkDeTeamwerkvoorraad(),
      Ensure.that(TermijnVan(meldingVan(inwoner)), equals('beslistermijn')),
      Ensure.that(EinddatumVan(meldingVan(inwoner)), equals(uitersteDatumVan(inwoner))),
      Ensure.that(TekstVanDeRegel(meldingVan(inwoner)), not(includes(voorzieningVan(inwoner)))),
    );
  },
);

Then(
  'staat de melding van {string} nog in de werkvoorraad met de termijn {string}',
  (inwoner: string, termijn: string) =>
    actorCalled(consulent()).attemptsTo(
      BekijkDeWerkvoorraad(),
      Ensure.that(TermijnVan(meldingVan(inwoner)), equals(termijn)),
    ),
);

// --- Voorbereiden en toetsen (R-028, R-029) ---

When('{string} de conceptbeschikking aanbiedt', (behandelaar: string) =>
  actorCalled(behandelaar).attemptsTo(BiedDeConceptbeschikkingAan(cliënt())),
);

// GC-254: dezelfde uitkomst voor de consulent en de teamleider. De teamleider is daar net als hierboven een testgegeven.
Then(
  'wacht de melding van {string} op de {string}, in de lijst van {string} en in die van teamleider {string}',
  async (inwoner: string, wie: string, behandelaar: string, teamleider: string) => {
    await actorCalled(TESTBEHEER).attemptsTo(MaakLidVanHetPortaalteam(teamleider, 'teamleider'));
    await actorCalled(behandelaar).attemptsTo(
      BekijkDeWerkvoorraad(),
      Ensure.that(WieAanZetIsBij(meldingVan(inwoner)), equals(wie)),
    );
    return actorCalled(teamleider).attemptsTo(
      BekijkDeTeamwerkvoorraad(),
      Ensure.that(WieAanZetIsBij(meldingVan(inwoner)), equals(wie)),
    );
  },
);

When('{string} probeert de conceptbeschikking aan te bieden', (behandelaar: string) => {
  laatste.consulent = behandelaar;
  return actorCalled(behandelaar).attemptsTo(ProbeerDeConceptbeschikkingAanTeBieden(cliënt()));
});

Then('wacht de conceptbeschikking op de toets', () =>
  actorCalled(consulent()).attemptsTo(
    Ensure.that(StandVanDeConceptbeschikking(cliënt()), equals({ stand: 'wacht op toets', teruggestuurdMet: null })),
  ),
);

Then(
  'ziet {string} de zaak van {string} in de lijst Besluiten met de uiterste datum van de beslissing',
  (toetser: string, inwoner: string) =>
    actorCalled(toetser).attemptsTo(
      BekijkDeLijstBesluiten(),
      Ensure.that(
        InDeLijstBesluiten(inwoner),
        equals({ uitersteDatum: uitersteDatumVan(inwoner), stand: 'wacht op toets' }),
      ),
    ),
);

/** Een auditregel van een medewerker op de beschikking; ze heet bij het ID van de aanvraag (ADR-0037). */
const opDeBeschikking = (gemeente: string, medewerker: string, handeling: string, doel: string) => {
  const aanvraag = aanvraagVan(cliënt());
  return actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(AuditregelsOver(gemeente, medewerker, aanvraag), contain({ melding: aanvraag, handeling, doel })),
  );
};

Then(
  'staat in de audittrail van gemeente {string} dat {string} de beschikking heeft voorbereid, met doel {string}',
  (gemeente: string, behandelaar: string, doel: string) =>
    opDeBeschikking(gemeente, behandelaar, 'beschikking voorbereiden', doel),
);

Then('wordt dat geweigerd omdat de motivering ontbreekt', () =>
  actorCalled(wieProbeerde()).attemptsTo(
    Ensure.that(RedenVanDeGeweigerdeHandeling(), equals('onvolledig')),
    Ensure.that(WatErOntbreekt(), equals(['motivering'])),
  ),
);

When('{string} de conceptbeschikking bekijkt om te toetsen', (toetser: string) => {
  laatste.consulent = toetser;
  return actorCalled(toetser).attemptsTo(BekijkDeConceptbeschikkingVan(cliënt()));
});

// Versie 1: in dit scenario is het verslag één keer verstrekt.
Then('ziet zij/hij de aanvraag, de laatst verstrekte versie van het verslag en het concept met de motivering', () => {
  const inwoner = cliënt();
  const besluit = HetBekekenBesluit();
  return actorCalled(wieProbeerde()).attemptsTo(
    Ensure.that(besluit.voorziening, equals(voorzieningVan(inwoner))),
    Ensure.that(besluit.aanvraagdatum, equals(aanvraagdatumVan(inwoner))),
    Ensure.that(besluit.verslagversie, equals(1)),
    Ensure.that(besluit.motivering, equals(MOTIVERING)),
  );
});

// R-029, besluit 5: alleen wat nodig is. Het antwoord of het scherm noemt geen document.
Then('ziet zij/hij geen documenten bij de melding', () =>
  actorCalled(wieProbeerde()).attemptsTo(Ensure.that(HetBekekenBesluit().tekst, not(matches(/document/i)))),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} de beschikking heeft geraadpleegd, met doel {string}',
  (gemeente: string, toetser: string, doel: string) => opDeBeschikking(gemeente, toetser, 'raadplegen', doel),
);

let redenVanHetTerugsturen: string | undefined;

When('{string} de conceptbeschikking terugstuurt met de reden {string}', (toetser: string, reden: string) => {
  redenVanHetTerugsturen = reden;
  return actorCalled(toetser).attemptsTo(StuurDeConceptbeschikkingTerug(cliënt(), reden));
});

Then('ligt de conceptbeschikking weer bij {string}, met die reden', (behandelaar: string) =>
  actorCalled(behandelaar).attemptsTo(
    Ensure.that(
      StandVanDeConceptbeschikking(cliënt()),
      equals({ stand: 'teruggestuurd', teruggestuurdMet: bekend(redenVanHetTerugsturen, 'reden van het terugsturen') }),
    ),
  ),
);

/** Een poging van een medewerker op de beschikking, voor "wordt dat geweigerd omdat" en de audittrail. */
const probeer = (wie: string, poging: 'toetsen' | 'vaststellen') => {
  laatste.consulent = wie;
  laatste.poging = poging;
};

When('{string} probeert de conceptbeschikking terug te sturen zonder reden', (toetser: string) => {
  laatste.consulent = toetser;
  return actorCalled(toetser).attemptsTo(ProbeerTerugTeSturenZonderReden(cliënt()));
});

When('{string} probeert de conceptbeschikking goed te keuren', (toetser: string) => {
  probeer(toetser, 'toetsen');
  return actorCalled(toetser).attemptsTo(ProbeerDeConceptbeschikkingGoedTeKeuren(cliënt()));
});

const handelingGeweigerdOmdat = (reden: string) =>
  actorCalled(wieProbeerde()).attemptsTo(Ensure.that(RedenVanDeGeweigerdeHandeling(), equals(reden)));

Then('wordt dat geweigerd omdat de reden ontbreekt', () => handelingGeweigerdOmdat('reden ontbreekt'));
Then('wordt dat geweigerd omdat zij/hij de beschikking mee voorbereidde', () => handelingGeweigerdOmdat('eigen zaak'));

// --- Alsnog instemmen met het portaal (R-025; ADR-0037, aanvulling "later alsnog instemmen"; GC-201) ---

Given('{string} heeft nog nooit ingestemd met berichten via het portaal', (inwoner: string) =>
  actorCalled(TESTBEHEER).attemptsTo(HeeftNooitIngestemd(inwoner)),
);

When('{string} bij haar/zijn aanvraag alsnog kiest voor berichten in het portaal', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(KiesAlsnogVoorHetPortaal()),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} alsnog instemde met het portaal, met doel {string}',
  (gemeente: string, inwoner: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(
        AuditOverDeAanvraagVan(gemeente, inwoner),
        contain({ handeling: 'instemmen met het portaal', doel, door: 'de cliënt' }),
      ),
    ),
);

// --- Vaststellen en bekendmaken (R-030) ---

When('{string} de beschikking vaststelt en bekendmaakt', (besluitvormer: string) =>
  actorCalled(besluitvormer).attemptsTo(StelVastEnMaakBekend(cliënt())),
);

// Een beschikking per post, voor wie niet instemde met het portaal (ADR-0037, aanvulling 2026-12-23; GC-152 en GC-199).
When('{string} de beschikking vaststelt voor verzending per post', (besluitvormer: string) =>
  actorCalled(besluitvormer).attemptsTo(StelVastVoorDePost(cliënt())),
);

Given('{string} heeft de beschikking vastgesteld voor verzending per post', (besluitvormer: string) =>
  actorCalled(besluitvormer).attemptsTo(StelVastVoorDePost(cliënt())),
);

When('{string} de brief met de beschikking opent en vastlegt dat hij vandaag is verstuurd', (wie: string) =>
  actorCalled(wie).attemptsTo(VerstuurDeBeschikkingPerPost(cliënt())),
);

Then(
  'heeft {string} bij de melding van {string} een open taak {string}',
  (wie: string, inwoner: string, taak: string) =>
    actorCalled(wie).attemptsTo(Ensure.that(TakenBijDeMeldingVan(inwoner), contain(taak))),
);

Then('ziet {string} bij haar/zijn melding dat het besluit vandaag per post is verstuurd', (inwoner: string) => {
  const { dag, brief } = deVerstuurdeBeschikking(inwoner);
  return actorCalled(inwoner).attemptsTo(
    Ensure.that(brief, includes(MOTIVERING)),
    Ensure.that(
      DeEigenAanvraag().as((a) => a?.besluitVerstuurdOp),
      equals(dag),
    ),
  );
});

Then(
  'staat in de audittrail van gemeente {string} dat {string} de beschikking heeft vastgesteld, met doel {string}',
  (gemeente: string, besluitvormer: string, doel: string) =>
    opDeBeschikking(gemeente, besluitvormer, 'vaststellen', doel),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} de verzending heeft vastgelegd, met doel {string}',
  (gemeente: string, behandelaar: string, doel: string) =>
    opDeBeschikking(gemeente, behandelaar, 'verzending vastleggen', doel),
);

// --- Een aanvraag intrekken (R-048; ADR-0045) ---

When('{string} vastlegt dat {string} de aanvraag vandaag per telefoon introk', (wie: string, inwoner: string) =>
  actorCalled(wie).attemptsTo(LegVastDatDeAanvraagIsIngetrokken(inwoner)),
);

Then('ziet {string} bij haar/zijn melding dat de aanvraag vandaag is ingetrokken', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(
    Ensure.that(
      DeEigenAanvraag().as((a) => a?.ingetrokkenOp),
      equals(vandaag()),
    ),
  ),
);

Then('heeft {string} een bericht "aanvraag ingetrokken" met vandaag als dag', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(Ensure.that(IngetrokkenVolgensHetBericht(), equals(vandaag()))),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} het intrekken heeft vastgelegd, met doel {string}',
  (gemeente: string, behandelaar: string, doel: string) =>
    opDeBeschikking(gemeente, behandelaar, 'aanvraag intrekken', doel),
);

// --- Afwijzen, eerst laten reageren en uitstel (R-088 en R-089; ADR-0055) ---

// Wie het zelf oplost, is altijd de inwoner van het scenario; de tweede naam staat er voor de lezer.
Given(
  '{string} heeft een afwijzing voorbereid omdat {string} het zelf of met anderen kan oplossen',
  (behandelaar: string, inwoner: string) => actorCalled(behandelaar).attemptsTo(BereidEenAfwijzingVoor(inwoner)),
);

Given('{string} heeft een afwijzing voorbereid zonder grond', (behandelaar: string) =>
  actorCalled(behandelaar).attemptsTo(BereidEenAfwijzingVoor(cliënt(), { metGrond: false })),
);

Given(
  '{string} heeft een afwijzing voorbereid die steunt op gegevens die afwijken van wat {string} gaf',
  (behandelaar: string, inwoner: string) =>
    actorCalled(behandelaar).attemptsTo(BereidEenAfwijzingVoor(inwoner, { steuntOpAfwijkendeGegevens: true })),
);

Then('wordt dat geweigerd omdat de grond van de afwijzing ontbreekt', () =>
  actorCalled(wieProbeerde()).attemptsTo(
    Ensure.that(RedenVanDeGeweigerdeHandeling(), equals('onvolledig')),
    Ensure.that(WatErOntbreekt(), equals(['gronden'])),
  ),
);

Then(/^wordt dat geweigerd omdat "[^"]+" eerst mag reageren$/, () =>
  handelingGeweigerdOmdat('reactie nog niet gevraagd'),
);
Then(/^wordt dat geweigerd omdat "[^"]+" nog kan reageren$/, () => handelingGeweigerdOmdat('reactie afwachten'));

When('{string} {string} vraagt om uiterlijk morgen te reageren', (behandelaar: string, inwoner: string) =>
  actorCalled(behandelaar).attemptsTo(VraagOmEenReactie(inwoner)),
);

Then('leest {string} in een bericht wat er afwijkt en dat reageren kan tot en met morgen', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(
    Ensure.that(DeReactievraagBijDeBerichten(), equals({ afwijking: AFWIJKING, uiterlijk: dagErna(vandaag(), 1) })),
  ),
);

When('{string} vastlegt wat {string} vandaag per telefoon zei', (behandelaar: string, inwoner: string) =>
  actorCalled(behandelaar).attemptsTo(LegDeReactieVast(inwoner)),
);

Then('ziet {string} bij de conceptbeschikking wat {string} zei', (toetser: string, inwoner: string) =>
  actorCalled(toetser).attemptsTo(
    BekijkDeConceptbeschikkingVan(inwoner),
    Ensure.that(HetBekekenBesluit().tekst, includes(REACTIE)),
  ),
);

Then(
  'leest {string} in het bericht "beschikking" dat de aanvraag is afgewezen, met de grond, het artikel en de motivering',
  (inwoner: string) => {
    const beschikking = deBeschikkingVan(inwoner);
    return actorCalled(inwoner).attemptsTo(
      Ensure.that(beschikking.dagtekening, equals(vandaag())),
      Ensure.that(beschikking.besluit, matches(/^Wij wijzen uw aanvraag van .+ af\.$/)),
      Ensure.that(beschikking.besluit, includes(voorzieningVan(inwoner))),
      Ensure.that(beschikking.tekst, includes('U kunt dit oplossen zonder deze ondersteuning')),
      Ensure.that(beschikking.tekst, includes('art. 2.3.5 lid 3')),
      Ensure.that(beschikking.tekst, includes(MOTIVERING_AFWIJZING)),
    );
  },
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} de reactie heeft vastgelegd, met doel {string}',
  (gemeente: string, behandelaar: string, doel: string) =>
    opDeBeschikking(gemeente, behandelaar, 'reactie vastleggen', doel),
);

When(
  '{string} vastlegt dat {string} vandaag per e-mail instemde met een week uitstel',
  (behandelaar: string, inwoner: string) => actorCalled(behandelaar).attemptsTo(LegEenWeekUitstelVast(inwoner)),
);

Then('schuift de uiterste datum van de beslissing een week op', () =>
  actorCalled(consulent()).attemptsTo(Ensure.that(UitersteDatumIsEenWeekLater(cliënt()), isTrue())),
);

Then('leest {string} bij haar/zijn melding dezelfde uiterste datum', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(
    Ensure.that(
      DeEigenAanvraag().as((a) => a?.uitersteDatum),
      equals(uitersteDatumVan(inwoner)),
    ),
  ),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} het uitstel heeft vastgelegd, met doel {string}',
  (gemeente: string, behandelaar: string, doel: string) =>
    opDeBeschikking(gemeente, behandelaar, 'uitstel vastleggen', doel),
);

// --- Om een aanvulling vragen en niet behandelen (R-090; ADR-0055) ---

When('{string} {string} vraagt om de aanvraag binnen een week aan te vullen', (behandelaar: string, inwoner: string) =>
  actorCalled(behandelaar).attemptsTo(VraagOmEenAanvulling(inwoner)),
);

Given(
  '{string} heeft {string} om een aanvulling gevraagd, en de tijd daarvoor is voorbij',
  async (behandelaar: string, inwoner: string) => {
    await actorCalled(behandelaar).attemptsTo(VraagOmEenAanvulling(inwoner));
    await actorCalled(TESTBEHEER).attemptsTo(LaatDeAanvultermijnVerstrijken(inwoner));
  },
);

Given('{string} heeft {string} om een aanvulling gevraagd', (behandelaar: string, inwoner: string) =>
  actorCalled(behandelaar).attemptsTo(VraagOmEenAanvulling(inwoner)),
);

Then('leest {string} in een bericht wat er ontbreekt en dat aanvullen een week kan', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(Ensure.that(DeAanvulvraagBijDeBerichten(), equals(aanvulvraag()))),
);

Then('leest {string} bij haar/zijn melding nog geen uiterste datum', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(
    Ensure.that(
      DeEigenAanvraag().as((a) => a !== null && a.uitersteDatum === null),
      isTrue(),
    ),
  ),
);

Then('staat de beslistermijn bij de melding van {string} stil', (inwoner: string) =>
  actorCalled(wieProbeerde()).attemptsTo(
    Ensure.that(TermijnVan(meldingVan(inwoner)), equals('beslistermijn')),
    Ensure.that(TermijnstatusVan(meldingVan(inwoner)), equals('staat stil')),
    Ensure.that(WieAanZetIsBij(meldingVan(inwoner)), equals('inwoner')),
  ),
);

When(
  '{string} vastlegt dat de aanvulling van {string} vandaag per e-mail binnenkwam',
  (behandelaar: string, inwoner: string) => actorCalled(behandelaar).attemptsTo(LegDeAanvullingVast(inwoner)),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} de aanvulling heeft vastgelegd, met doel {string}',
  (gemeente: string, behandelaar: string, doel: string) =>
    opDeBeschikking(gemeente, behandelaar, 'aanvulling vastleggen', doel),
);

Given(
  '{string} heeft voorbereid om de aanvraag van {string} niet te behandelen',
  (behandelaar: string, inwoner: string) => actorCalled(behandelaar).attemptsTo(BereidNietBehandelenVoor(inwoner)),
);

When('{string} probeert voor te bereiden om de aanvraag niet te behandelen', (behandelaar: string) => {
  laatste.consulent = behandelaar;
  return actorCalled(behandelaar).attemptsTo(ProbeerNietBehandelenVoorTeBereiden(cliënt()));
});

Then('wordt dat geweigerd omdat de tijd om aan te vullen nog loopt', () =>
  handelingGeweigerdOmdat('niet behandelen past niet'),
);

Then(
  'leest {string} in het bericht "beschikking" dat de aanvraag niet wordt behandeld, met wat er ontbreekt en dat opnieuw aanvragen kan',
  (inwoner: string) => {
    const beschikking = deBeschikkingVan(inwoner);
    return actorCalled(inwoner).attemptsTo(
      Ensure.that(beschikking.dagtekening, equals(vandaag())),
      Ensure.that(beschikking.besluit, matches(/^Wij behandelen uw aanvraag van .+ niet, omdat /)),
      Ensure.that(beschikking.besluit, includes(voorzieningVan(inwoner))),
      Ensure.that(beschikking.tekst, includes(STUK)),
      Ensure.that(beschikking.tekst, includes('art. 4:5')),
      Ensure.that(beschikking.tekst, includes('U kunt opnieuw een aanvraag doen.')),
      Ensure.that(beschikking.tekst, includes(MOTIVERING_NIET_BEHANDELEN)),
    );
  },
);

When('{string} probeert de beschikking vast te stellen en bekend te maken', (wie: string) => {
  probeer(wie, 'vaststellen');
  return actorCalled(wie).attemptsTo(ProbeerVastTeStellen(cliënt()));
});

// Een nieuwe versie van het verslag na het aanbieden (ADR-0037, aanvulling 2026-12-23; GC-192). Het scherm staat al
// open als de versie verandert; de API-driver onthoudt daarvoor wat het scherm toonde.
Given('{string} heeft de beschikking open om haar vast te stellen', (besluitvormer: string) =>
  actorCalled(besluitvormer).attemptsTo(OpenDeBeschikkingOmVastTeStellen(cliënt())),
);

When('{string} vanaf dat scherm probeert de beschikking vast te stellen en bekend te maken', (wie: string) => {
  probeer(wie, 'vaststellen');
  return actorCalled(wie).attemptsTo(ProbeerVastTeStellenVanafHetOpenScherm(cliënt()));
});

Then('wordt dat geweigerd omdat het verslag is veranderd', () => handelingGeweigerdOmdat('verslag veranderd'));

// De gemeente wijzigt haar aanbod terwijl het besluit wacht (ADR-0052, aanvulling 2026-12-28; GC-260). Na het scenario staat het terug.
Given('gemeente {string} heeft een andere aanbieder gekozen voor {string}', (gemeente: string, voorziening: string) =>
  actorCalled(TESTBEHEER).attemptsTo(KiesEenAndereAanbieder(gemeente, voorziening)),
);

Then('wordt dat geweigerd omdat de gemeente een andere aanbieder koos', () =>
  handelingGeweigerdOmdat('aanbod veranderd'),
);

Then('is de aanbieding van de conceptbeschikking vervallen', () =>
  actorCalled(consulent()).attemptsTo(
    Ensure.that(
      StandVanDeConceptbeschikking(cliënt()),
      equals({ stand: 'aanbieding vervallen', teruggestuurdMet: null }),
    ),
  ),
);

Then('ziet {string} de zaak van {string} niet in de lijst Besluiten', (wie: string, inwoner: string) =>
  actorCalled(wie).attemptsTo(BekijkDeLijstBesluiten(), Ensure.that(InDeLijstBesluiten(inwoner), equals(null))),
);

Then('kan {string} haar goedkeuren, vaststellen en bekendmaken', VOORGESCHIEDENIS, (wie: string) =>
  actorCalled(wie).attemptsTo(KeurDeConceptbeschikkingGoed(cliënt()), StelVastEnMaakBekend(cliënt())),
);

Then('noemt de beschikking voor {string} versie {int} van het verslag', (inwoner: string, versie: number) =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(VerslagversieInDeBeschikkingVan(gemeenteVan(inwoner), inwoner), equals(versie)),
  ),
);

Then('wordt dat geweigerd omdat de toets ontbreekt', () => handelingGeweigerdOmdat('toets ontbreekt'));
Then('wordt dat geweigerd omdat zij/hij de rol niet heeft', () => handelingGeweigerdOmdat('geen rol'));

Then('is de melding van {string} nog niet afgerond', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(Ensure.that(StatusVanDeEigenZaak(inwoner), not(equals('afgerond')))),
);

Then(
  'heeft {string} een bericht "beschikking" met vandaag als dagtekening, het besluit en de motivering',
  (inwoner: string) => {
    const beschikking = DeBeschikkingBijDeBerichten().as((b) => {
      if (b === null) throw new Error(`${inwoner} heeft geen bericht met de beschikking`);
      return b;
    });
    return actorCalled(inwoner).attemptsTo(
      Ensure.that(beschikking.dagtekening, equals(vandaag())),
      Ensure.that(beschikking.besluit, includes(voorzieningVan(inwoner))),
      Ensure.that(beschikking.motivering, equals(MOTIVERING)),
    );
  },
);

const deBeschikkingVan = (inwoner: string) =>
  DeBeschikkingBijDeBerichten().as((b) => {
    if (b === null) throw new Error(`${inwoner} heeft geen bericht met de beschikking`);
    return b;
  });

// B-007 art. 3:45 en 6:7: dat bezwaar kan, binnen zes weken, bij het college.
Then('noemt de beschikking dat bezwaar kan, binnen welke termijn en bij wie', () => {
  const rechtsmiddelen = deBeschikkingVan(cliënt()).rechtsmiddelen;
  return actorCalled(cliënt()).attemptsTo(
    Ensure.that(rechtsmiddelen, includes('bezwaar')),
    Ensure.that(rechtsmiddelen, includes('zes weken')),
    Ensure.that(rechtsmiddelen, includes('college van burgemeester en wethouders')),
  );
});

// Besluit 6 van briefing E, GC-156: namens het college, met de functie; geen naam van een medewerker uit het scenario.
Then('is de beschikking ondertekend met de functie, zonder de naam van een medewerker', () => {
  const inwoner = cliënt();
  const beschikking = deBeschikkingVan(inwoner);
  const medewerkers = [...achtergrond.consulenten, ...toetsers.values(), ...besluitvormers.values()];
  return actorCalled(inwoner).attemptsTo(
    Ensure.that(beschikking.ondertekening, includes('namens het college')),
    ...medewerkers.map((naam) => Ensure.that(beschikking.tekst, not(includes(naam)))),
  );
});

Then(
  'is de melding van {string} afgerond en staat ze niet meer in de werkvoorraad van {string}',
  async (inwoner: string, behandelaar: string) => {
    await actorCalled(inwoner).attemptsTo(Ensure.that(StatusVanDeEigenZaak(inwoner), equals('afgerond')));
    return actorCalled(behandelaar).attemptsTo(
      BekijkDeWerkvoorraad(),
      Ensure.that(MeldingenInDeWerkvoorraad(), not(contain(meldingVan(inwoner)))),
    );
  },
);

Then(
  'staat de melding van {string} in de lijst Afgerond van {string}, met vandaag en {string}',
  (inwoner: string, behandelaar: string, wijze: string) =>
    actorCalled(behandelaar).attemptsTo(
      Ensure.that(AfgerondVolgensDeLijst(meldingVan(inwoner)), equals({ afgerondOp: vandaag(), wijze })),
    ),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} de beschikking heeft vastgesteld en bekendgemaakt, met doel {string}',
  (gemeente: string, besluitvormer: string, doel: string) =>
    opDeBeschikking(gemeente, besluitvormer, 'vaststellen en bekendmaken', doel),
);

Then('heeft {string} een bericht "beschikking"', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(Ensure.that(DeBeschikkingBijDeBerichten(), not(equals(null)))),
);

Then('heeft {string} geen bericht "beschikking"', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(Ensure.that(DeBeschikkingBijDeBerichten(), equals(null))),
);

// De instelling van de gemeente op het moment van vaststellen staat bij de beschikking (ADR-0037, 4A).
Then('legt de beschikking vast dat er geen toets gold', () => {
  const inwoner = cliënt();
  return actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(ToetsBijDeBeschikkingVan(gemeenteVan(inwoner), inwoner), equals('nooit')),
  );
});

// --- De e-mail (R-021, R-030; dreigingsmodel `besluit.md` BS-I4) ---

// De kennisgever draait naast de API-run; de stap wacht op zijn ronde. Vóór 2027-01-01 noemt de e-mail alleen dat er
// een bericht klaarstaat (Awb 2:10 lid 2, ADR-0031); in elk geval nooit de voorziening of de uitkomst.
Then(
  'krijgt {string} een e-mail dat de beschikking klaarstaat, zonder de voorziening of de uitkomst',
  async (inwoner: string) => {
    const gemeente = gemeenteVan(inwoner);
    const geschreven = await actorCalled(TESTBEHEER).answer(
      KennisgeverOverDeBeschikking(gemeente, inwoner, WACHT_OP_DE_KENNISGEVER_MS),
    );
    const mails = await actorCalled(TESTBEHEER).answer(MailsAanHetEigenAdres(inwoner));
    const tekst = mails.map((m) => `${m.onderwerp}\n${m.tekst}`).join('\n');
    return actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(
        geschreven.map((r) => r.handeling),
        contain('kennisgeving sturen'),
      ),
      Ensure.that(mails.length, isGreaterThan(0)),
      Ensure.that(tekst, not(includes(voorzieningVan(inwoner)))),
      Ensure.that(tekst, not(matches(/toegekend|toekenning|in natura/i))),
    );
  },
);

// --- Alleen de cliënt leest de beschikking (R-021, GC-105) ---

// Het bericht van een ander bij zijn ID; de weigering staat op dat bericht, zoals bij een document van een ander.
When(
  '{string} probeert het bericht met de beschikking van {string} te openen',
  async (wie: string, eigenaar: string) => {
    const bericht = await actorCalled(TESTBEHEER).answer(BerichtMetDeBeschikkingVan(gemeenteVan(eigenaar), eigenaar));
    laatste.consulent = wie;
    laatste.inwoner = eigenaar;
    laatste.melding = bericht;
    laatste.poging = 'bericht';
    return actorCalled(wie).attemptsTo(ProbeerHetBerichtTeOpenen(bericht));
  },
);

Then('krijgt zij/hij te horen dat het bericht niet gevonden is', () =>
  actorCalled(wieProbeerde()).attemptsTo(Ensure.that(UitkomstVanDePoging(), equals('geweigerd'))),
);

// --- Wie zag mijn gegevens (R-024) ---

Then(
  'ziet hij/zij bij zijn/haar melding van vandaag een regel voor het toetsen van het besluit en een regel voor het nemen van het besluit',
  () => {
    const kijker = bekend(laatste.kijker, 'inwoner die keek');
    const bijDeMelding = { datum: vandaag(), meldingsdatum: meldingsdatumVan(cliënt()) };
    // Het doel zoals de inwoner het leest (DOEL_TEKST in raadpleging.ts), niet de code uit de audittrail.
    return actorCalled(kijker).attemptsTo(
      Ensure.that(
        ErBijGekomen({ ...bijDeMelding, rol: 'toetser', doel: 'het besluit op uw aanvraag controleren' }),
        isGreaterThan(0),
      ),
      Ensure.that(
        ErBijGekomen({ ...bijDeMelding, rol: 'besluitvormer', doel: 'het besluit op uw aanvraag nemen' }),
        isGreaterThan(0),
      ),
    );
  },
);

// --- De geweigerde poging in de audittrail (de stap zelf staat in raadplegingen.stappen.ts) ---

/**
 * De weigering van een poging uit dit bestand: aanvragen staat op de melding, door de cliënt of door een ander;
 * toetsen en vaststellen staan op de beschikking, van de medewerker die het probeerde.
 */
export function aanvraagpogingGeweigerdInDeAudit(gemeente: string, wie: string) {
  if (laatste.poging === 'aanvragen') {
    const inwoner = cliënt();
    return actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(
        AuditOverDeMeldingVan(gemeente, inwoner),
        contain({
          handeling: 'aanvragen geweigerd',
          doel: 'aanvraag doen',
          door: wie === inwoner ? 'de cliënt' : 'een ander',
        }),
      ),
    );
  }
  return laatste.poging === 'toetsen'
    ? opDeBeschikking(gemeente, wie, 'toetsen geweigerd', 'besluit toetsen')
    : opDeBeschikking(gemeente, wie, 'vaststellen en bekendmaken geweigerd', 'besluit nemen');
}
