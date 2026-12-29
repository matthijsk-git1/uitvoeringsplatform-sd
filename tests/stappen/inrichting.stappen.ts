import { Given, Then, When } from '@cucumber/cucumber';
import { contain, Ensure, equals, property } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import { MerkDeAudittrail, NieuweAuditregelsVan } from '../dsl/contactmoment.ts';
import { RedenVanDeWeigering } from '../dsl/beheer.ts';
import {
  BekijkDeInrichting,
  DeInrichtingDieDeBeheerderZag,
  DeOndertekenaarVanDeWmo,
  DeProductcodeVan,
  DieAanbiederInHetAanbod,
  LegDeOndertekeningVast,
  LegDeProductcodeVast,
  ProbeerDeOndertekeningVastTeLeggen,
  ProbeerDeProductcodeVastTeLeggen,
  TrekDeGeplandeOndertekeningIn,
  TrekDeProductwijzigingIn,
  VoegEenAanbiederToe,
} from '../dsl/inrichting.ts';
import { bekend, laatste } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor inrichting.feature (R-050, R-074, R-075; AUD-014). Alleen de DSL; geen HTTP of database.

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
