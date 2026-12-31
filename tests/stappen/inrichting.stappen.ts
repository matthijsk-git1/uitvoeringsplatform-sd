import { Given, Then, When } from '@cucumber/cucumber';
import { contain, Ensure, equals, property } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import { MerkDeAudittrail, NieuweAuditregelsVan } from '../dsl/contactmoment.ts';
import { RedenVanDeWeigering } from '../dsl/beheer.ts';
import {
  BeginAanEenContactmoment,
  BekijkDeInrichting,
  DeInrichtingDieDeBeheerderZag,
  DeOndertekenaarVanDeWmo,
  DeProductcodeVan,
  DeSignaalgrensVanHetOnderzoek,
  DeVerdelingVan,
  DeVerdelingVanHetEigenTeam,
  DieAanbiederInHetAanbod,
  HetGebruikVanHetContactmoment,
  KoppelDeWijkAanEenTeam,
  LaatDeGemeenteNietTellen,
  LaatOpAantalZakenVerdelen,
  LegDeOndertekeningVast,
  LegDeProductcodeVast,
  LegDeSignaalgrensVast,
  OfDeControleAanStaat,
  ProbeerDeControleAanTeZetten,
  ProbeerDeOndertekeningVastTeLeggen,
  ProbeerDeProductcodeVastTeLeggen,
  ProbeerDeSignaalgrensVastTeLeggen,
  ProbeerDeWijkAanEenTeamTeKoppelen,
  ProbeerOpAantalZakenTeLatenVerdelen,
  TrekDeGeplandeOndertekeningIn,
  TrekDeNieuweSignaalgrensIn,
  TrekDeNieuweVerdeelregelIn,
  TrekDeProductwijzigingIn,
  VoegEenAanbiederToe,
  ZetDeControleAan,
  ZetHetTellenVanHetGebruik,
  ZorgVoorGenoegConsulenten,
} from '../dsl/inrichting.ts';
import type { Controlewoord, Formuliergebruik, Verdeelwoord } from '../dsl/poorten.ts';
import { bekend, laatste } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor inrichting.feature (R-050, R-074 t/m R-078, R-082 en R-087; AUD-014). Alleen de DSL; geen HTTP of database.

When('{string} de inrichting van de gemeente bekijkt', async (beheerder: string) => {
  laatste.consulent = beheerder;
  // Alleen wat de beheerder hierna in de audittrail zet, telt: in een gedeelde omgeving staan er al regels (LES-0011).
  await actorCalled(TESTBEHEER).attemptsTo(MerkDeAudittrail((beheer) => beheer.gemeenteVan(beheerder)));
  await actorCalled(beheerder).attemptsTo(BekijkDeInrichting());
});

Then('ziet {string} dat een collega {string} een besluit van de Wmo toetst', (beheerder: string, toets: string) =>
  actorCalled(beheerder).attemptsTo(
    Ensure.that(DeInrichtingDieDeBeheerderZag(), property('toets', equals(toets as 'altijd' | 'nooit'))),
  ),
);

Then('ziet {string} dat {string} een besluit van de Wmo ondertekent', (beheerder: string, functie: string) =>
  actorCalled(beheerder).attemptsTo(
    Ensure.that(DeInrichtingDieDeBeheerderZag(), property('ondertekenaarWmo', equals(functie))),
  ),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} de inrichting heeft geraadpleegd, met doel {string}',
  (gemeente: string, beheerder: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(NieuweAuditregelsVan(gemeente, beheerder), contain({ handeling: 'raadplegen', doel })),
    ),
);

// --- Wie een besluit ondertekent (R-074) ---

/** Alleen wat de beheerder hierna in de audittrail zet, telt. */
const merkDeAudittrail = (beheerder: string) => {
  laatste.consulent = beheerder;
  return actorCalled(TESTBEHEER).attemptsTo(MerkDeAudittrail((beheer) => beheer.gemeenteVan(beheerder)));
};

async function legVast(beheerder: string, functie: string, dagen: number): Promise<void> {
  await merkDeAudittrail(beheerder);
  await actorCalled(beheerder).attemptsTo(LegDeOndertekeningVast(functie, dagen));
}
Given('{string} heeft vastgelegd dat {string} over {int} dagen een besluit van de Wmo ondertekent', legVast);
When('{string} vastlegt dat {string} over {int} dagen een besluit van de Wmo ondertekent', legVast);

When('{string} de wijziging van over {int} dagen intrekt', (beheerder: string, dagen: number) =>
  actorCalled(beheerder).attemptsTo(TrekDeGeplandeOndertekeningIn(dagen)),
);

When(
  '{string} probeert vast te leggen dat {string} vanaf gisteren een besluit van de Wmo ondertekent',
  async (beheerder: string, functie: string) => {
    await merkDeAudittrail(beheerder);
    laatste.poging = 'beheer';
    laatste.beheerhandeling = 'ondertekening wijzigen';
    laatste.beheerdoel = 'inrichting beheren';
    await actorCalled(beheerder).attemptsTo(ProbeerDeOndertekeningVastTeLeggen(functie, -1));
  },
);

Then('ziet {string} dat {string} nu nog een besluit van de Wmo ondertekent', (beheerder: string, functie: string) =>
  actorCalled(beheerder).attemptsTo(Ensure.that(DeOndertekenaarVanDeWmo(0), equals<string | null>(functie))),
);

Then('ziet {string} dat {string} dat over {int} dagen doet', (beheerder: string, functie: string, dagen: number) =>
  actorCalled(beheerder).attemptsTo(Ensure.that(DeOndertekenaarVanDeWmo(dagen), equals<string | null>(functie))),
);

Then(
  'ziet {string} dat over {int} dagen niemand anders een besluit van de Wmo ondertekent',
  (beheerder: string, dagen: number) =>
    actorCalled(beheerder).attemptsTo(Ensure.that(DeOndertekenaarVanDeWmo(dagen), equals<string | null>(null))),
);

Then('wordt dat geweigerd, omdat een wijziging op zijn vroegst vandaag ingaat', () =>
  actorCalled(bekend(laatste.consulent, 'beheerder')).attemptsTo(
    Ensure.that(RedenVanDeWeigering(), equals('dag in het verleden')),
  ),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} de ondertekening heeft vastgelegd, met doel {string}',
  (gemeente: string, beheerder: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(NieuweAuditregelsVan(gemeente, beheerder), contain({ handeling: 'toevoegen', doel })),
    ),
);

// --- Welke aanbieder welke hulp levert (R-075) ---

When('{string} een nieuwe aanbieder toevoegt', async (beheerder: string) => {
  await merkDeAudittrail(beheerder);
  await actorCalled(beheerder).attemptsTo(VoegEenAanbiederToe());
});

Then('ziet {string} die aanbieder in het aanbod van de gemeente', (beheerder: string) =>
  actorCalled(beheerder).attemptsTo(Ensure.that(DieAanbiederInHetAanbod(), equals(true))),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} het aanbod heeft gewijzigd, met doel {string}',
  (gemeente: string, beheerder: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(NieuweAuditregelsVan(gemeente, beheerder), contain({ handeling: 'toevoegen', doel })),
    ),
);

const geefProductcode = (beheerder: string, voorziening: string, dagen: number, code: string) =>
  actorCalled(beheerder).attemptsTo(LegDeProductcodeVast(voorziening, code, dagen));
Given('{string} heeft vastgelegd dat {string} over {int} dagen productcode {string} krijgt', geefProductcode);
When('{string} vastlegt dat {string} over {int} dagen productcode {string} krijgt', geefProductcode);

When(
  '{string} de wijziging van {string} van over {int} dagen intrekt',
  (beheerder: string, voorziening: string, dagen: number) =>
    actorCalled(beheerder).attemptsTo(TrekDeProductwijzigingIn(voorziening, dagen)),
);

When(
  '{string} probeert vast te leggen dat {string} vanaf gisteren productcode {string} krijgt',
  async (beheerder: string, voorziening: string, code: string) => {
    await merkDeAudittrail(beheerder);
    laatste.poging = 'beheer';
    laatste.beheerhandeling = 'product wijzigen';
    laatste.beheerdoel = 'inrichting beheren';
    await actorCalled(beheerder).attemptsTo(ProbeerDeProductcodeVastTeLeggen(voorziening, code, -1));
  },
);

const zietProductcode = (beheerder: string, voorziening: string, dagen: number, code: string | null) =>
  actorCalled(beheerder).attemptsTo(Ensure.that(DeProductcodeVan(voorziening, dagen), equals<string | null>(code)));
Then('ziet {string} dat {string} nu nog productcode {string} heeft', (wie: string, voorziening: string, code: string) =>
  zietProductcode(wie, voorziening, 0, code),
);
Then('ziet {string} dat {string} over {int} dagen productcode {string} krijgt', zietProductcode);
Then(
  'ziet {string} dat er over {int} dagen niets verandert aan {string}',
  (wie: string, dagen: number, voorziening: string) => zietProductcode(wie, voorziening, dagen, null),
);

// --- Hoe een team nieuwe meldingen verdeelt (R-076) ---

async function laatVerdelen(beheerder: string, team: string | null, dagen: number): Promise<void> {
  await merkDeAudittrail(beheerder);
  await actorCalled(beheerder).attemptsTo(LaatOpAantalZakenVerdelen(team, dagen));
}
Given('{string} heeft vastgelegd dat {string} over {int} dagen op aantal zaken verdeelt', laatVerdelen);
When('{string} vastlegt dat {string} over {int} dagen op aantal zaken verdeelt', laatVerdelen);
When('{string} vastlegt dat {string} vanaf vandaag op aantal zaken verdeelt', (beheerder: string, team: string) =>
  laatVerdelen(beheerder, team, 0),
);
// "Dat team" is het team dat de meldingen uit het portaal krijgt.
When('{string} vastlegt dat dat team vanaf vandaag op aantal zaken verdeelt', (beheerder: string) =>
  laatVerdelen(beheerder, null, 0),
);

When(
  '{string} de nieuwe verdeelregel van {string} van over {int} dagen intrekt',
  (beheerder: string, team: string, dagen: number) =>
    actorCalled(beheerder).attemptsTo(TrekDeNieuweVerdeelregelIn(team, dagen)),
);

When(
  '{string} probeert vast te leggen dat {string} vanaf gisteren op aantal zaken verdeelt',
  async (beheerder: string, team: string) => {
    await merkDeAudittrail(beheerder);
    laatste.poging = 'beheer';
    laatste.beheerhandeling = 'verdeelregel wijzigen';
    laatste.beheerdoel = 'inrichting beheren';
    await actorCalled(beheerder).attemptsTo(ProbeerOpAantalZakenTeLatenVerdelen(team, -1));
  },
);

const zietVerdeling = (beheerder: string, team: string, dagen: number, verdeling: Verdeelwoord | null) =>
  actorCalled(beheerder).attemptsTo(Ensure.that(DeVerdelingVan(team, dagen), equals<Verdeelwoord | null>(verdeling)));
Then('ziet {string} dat {string} nu nog niet automatisch verdeelt', (beheerder: string, team: string) =>
  zietVerdeling(beheerder, team, 0, 'niet automatisch'),
);
Then(
  'ziet {string} dat {string} over {int} dagen op aantal zaken verdeelt',
  (beheerder: string, team: string, dagen: number) => zietVerdeling(beheerder, team, dagen, 'op aantal zaken'),
);
Then(
  'ziet {string} dat er over {int} dagen niets verandert aan het verdelen door {string}',
  (beheerder: string, dagen: number, team: string) => zietVerdeling(beheerder, team, dagen, null),
);

Then('ziet teamleider {string} dat {string} op aantal zaken verdeelt', (teamleider: string, team: string) =>
  actorCalled(teamleider).attemptsTo(
    Ensure.that(DeVerdelingVanHetEigenTeam(team), equals<Verdeelwoord>('op aantal zaken')),
  ),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} de verdeelregel heeft vastgelegd, met doel {string}',
  (gemeente: string, beheerder: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(NieuweAuditregelsVan(gemeente, beheerder), contain({ handeling: 'toevoegen', doel })),
    ),
);

// --- Welk team een wijk heeft (R-082) ---

When(
  '{string} de wijk waar {string} woont vanaf vandaag aan {string} koppelt',
  async (beheerder: string, inwoner: string, team: string) => {
    await merkDeAudittrail(beheerder);
    await actorCalled(beheerder).attemptsTo(KoppelDeWijkAanEenTeam(inwoner, team, 0));
  },
);

When(
  '{string} probeert de wijk waar {string} woont vanaf gisteren aan {string} te koppelen',
  async (beheerder: string, inwoner: string, team: string) => {
    await merkDeAudittrail(beheerder);
    laatste.poging = 'beheer';
    laatste.beheerhandeling = 'wijk aan team koppelen';
    laatste.beheerdoel = 'inrichting beheren';
    await actorCalled(beheerder).attemptsTo(ProbeerDeWijkAanEenTeamTeKoppelen(inwoner, team, -1));
  },
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} het team van de wijk heeft vastgelegd, met doel {string}',
  (gemeente: string, beheerder: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(NieuweAuditregelsVan(gemeente, beheerder), contain({ handeling: 'toevoegen', doel })),
    ),
);

// --- Of er geteld wordt welke schermen gebruikt worden (R-087) ---

Given('in gemeente {string} zijn genoeg consulenten om te tellen', (gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(ZorgVoorGenoegConsulenten(gemeente)),
);

Given('in gemeente {string} staat het tellen van het gebruik uit', (gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(LaatDeGemeenteNietTellen(gemeente)),
);

async function zetHetTellen(beheerder: string, aan: boolean): Promise<void> {
  await merkDeAudittrail(beheerder);
  await actorCalled(beheerder).attemptsTo(ZetHetTellenVanHetGebruik(aan));
}
Given('{string} heeft het tellen van het gebruik aangezet', (beheerder: string) => zetHetTellen(beheerder, true));
When('{string} het tellen van het gebruik aanzet', (beheerder: string) => zetHetTellen(beheerder, true));
When('{string} het tellen van het gebruik uitzet', (beheerder: string) => zetHetTellen(beheerder, false));

const beginAanEenContactmoment = (consulent: string) => actorCalled(consulent).attemptsTo(BeginAanEenContactmoment());
Given('{string} is aan een contactmoment begonnen, koos het kanaal en legde het niet vast', beginAanEenContactmoment);
When('{string} aan een contactmoment begint, het kanaal kiest en het niet vastlegt', beginAanEenContactmoment);

Then(
  'ziet {string} dat het contactmoment {int} keer is begonnen, {int} keer niet is opgeslagen en stopte bij {string}',
  (beheerder: string, begonnen: number, nietOpgeslagen: number, stoptBij: string) => {
    const verwacht: Formuliergebruik = { begonnen, nietOpgeslagen, stoptBij };
    return actorCalled(beheerder).attemptsTo(
      Ensure.that(HetGebruikVanHetContactmoment(verwacht), equals<Formuliergebruik | null>(verwacht)),
    );
  },
);

Then('ziet {string} geen aantallen meer', (beheerder: string) =>
  actorCalled(beheerder).attemptsTo(
    Ensure.that(HetGebruikVanHetContactmoment(null), equals<Formuliergebruik | null>(null)),
  ),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} het tellen van het gebruik heeft gewijzigd, met doel {string}',
  (gemeente: string, beheerder: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(NieuweAuditregelsVan(gemeente, beheerder), contain({ handeling: 'wijzigen', doel })),
    ),
);

// --- Vanaf hoeveel dagen het onderzoek op "let op" staat (R-077) ---

async function legSignaalgrensVast(beheerder: string, overDagen: number, dagen: number): Promise<void> {
  await merkDeAudittrail(beheerder);
  await actorCalled(beheerder).attemptsTo(LegDeSignaalgrensVast(dagen, overDagen));
}
Given(
  '{string} heeft vastgelegd dat het onderzoek over {int} dagen bij {int} dagen op "let op" staat',
  legSignaalgrensVast,
);
When('{string} vastlegt dat het onderzoek over {int} dagen bij {int} dagen op "let op" staat', legSignaalgrensVast);
When(
  '{string} vastlegt dat het onderzoek vanaf vandaag bij {int} dagen op "let op" staat',
  (beheerder: string, dagen: number) => legSignaalgrensVast(beheerder, 0, dagen),
);

When('{string} de nieuwe signaalgrens van over {int} dagen intrekt', (beheerder: string, overDagen: number) =>
  actorCalled(beheerder).attemptsTo(TrekDeNieuweSignaalgrensIn(overDagen)),
);

When(
  '{string} probeert vast te leggen dat het onderzoek vanaf gisteren bij {int} dagen op "let op" staat',
  async (beheerder: string, dagen: number) => {
    await merkDeAudittrail(beheerder);
    laatste.poging = 'beheer';
    laatste.beheerhandeling = 'signaalgrens wijzigen';
    laatste.beheerdoel = 'inrichting beheren';
    await actorCalled(beheerder).attemptsTo(ProbeerDeSignaalgrensVastTeLeggen(dagen, -1));
  },
);

const zietSignaalgrens = (beheerder: string, overDagen: number, dagen: number | null) =>
  actorCalled(beheerder).attemptsTo(
    Ensure.that(DeSignaalgrensVanHetOnderzoek(overDagen), equals<number | null>(dagen)),
  );
Then('ziet {string} dat het onderzoek nu nog bij {int} dagen op "let op" staat', (wie: string, dagen: number) =>
  zietSignaalgrens(wie, 0, dagen),
);
Then('ziet {string} dat het onderzoek over {int} dagen bij {int} dagen op "let op" staat', zietSignaalgrens);
Then(
  'ziet {string} dat er over {int} dagen niets verandert aan de signaalgrens van het onderzoek',
  (wie: string, overDagen: number) => zietSignaalgrens(wie, overDagen, null),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} de signaalgrens heeft vastgelegd, met doel {string}',
  (gemeente: string, beheerder: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(NieuweAuditregelsVan(gemeente, beheerder), contain({ handeling: 'toevoegen', doel })),
    ),
);

// --- Welke controles er aan staan (R-078) ---

async function zetControleAan(beheerder: string, controle: Controlewoord, overDagen: number): Promise<void> {
  await merkDeAudittrail(beheerder);
  await actorCalled(beheerder).attemptsTo(ZetDeControleAan(controle, overDagen));
}
When(
  '{string} vastlegt dat een collega over {int} dagen elk besluit van de Wmo toetst',
  (beheerder: string, overDagen: number) => zetControleAan(beheerder, 'toets', overDagen),
);
When('{string} vastlegt dat een inwoner vanaf vandaag alleen voor zichzelf mag melden', (beheerder: string) =>
  zetControleAan(beheerder, 'alleen-voor-jezelf', 0),
);

When(
  '{string} probeert vast te leggen dat een collega vanaf gisteren elk besluit van de Wmo toetst',
  async (beheerder: string) => {
    await merkDeAudittrail(beheerder);
    laatste.poging = 'beheer';
    laatste.beheerhandeling = 'controle aanzetten';
    laatste.beheerdoel = 'inrichting beheren';
    await actorCalled(beheerder).attemptsTo(ProbeerDeControleAanTeZetten('toets', -1));
  },
);

const zietDeToets = (beheerder: string, overDagen: number, aan: boolean) =>
  actorCalled(beheerder).attemptsTo(Ensure.that(OfDeControleAanStaat('toets', overDagen), equals<boolean | null>(aan)));
Then('ziet {string} dat een collega nu nog geen besluit van de Wmo toetst', (beheerder: string) =>
  zietDeToets(beheerder, 0, false),
);
Then('ziet {string} dat een collega over {int} dagen elk besluit van de Wmo toetst', (wie: string, overDagen: number) =>
  zietDeToets(wie, overDagen, true),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} de controle heeft aangezet, met doel {string}',
  (gemeente: string, beheerder: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(NieuweAuditregelsVan(gemeente, beheerder), contain({ handeling: 'toevoegen', doel })),
    ),
);
