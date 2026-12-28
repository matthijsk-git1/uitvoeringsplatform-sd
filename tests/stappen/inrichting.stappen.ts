import { Then, When } from '@cucumber/cucumber';
import { contain, Ensure, equals, property } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import { MerkDeAudittrail, NieuweAuditregelsVan } from '../dsl/contactmoment.ts';
import { BekijkDeInrichting, DeInrichtingDieDeBeheerderZag } from '../dsl/inrichting.ts';
import { laatste } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor inrichting.feature (R-050; AUD-014). Alleen de DSL; geen HTTP of database.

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
