import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, contain, equals, includes, isTrue, not } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import {
  AuditregelsOver,
  AuditregelsVanDeEigenGemeente,
  BekijkDeWerkvoorraad,
  ControleerGemeenten,
  HeeftEenTijdstip,
  LegVast,
  MeldingenInDeWerkvoorraad,
  PakMeldingOp,
  ProbeerMeldingTeBekijken,
  StaatBoven,
  StatusVan,
  TermijnstatusVan,
  UitkomstVanDePoging,
  UitkomstVanHetOppakken,
  UitlegBij,
  WijsMeldingToe,
  scenario,
} from '../dsl/werkvoorraad.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor tests/specificaties/werkvoorraad.feature. Alleen de DSL; geen HTTP of database.

const laatste: { consulent?: string; melding?: string } = {};
const bekend = (waarde: string | undefined, wat: string): string => {
  if (!waarde) throw new Error(`Geen ${wat} uit een eerdere stap`);
  return waarde;
};

Given('gemeente {string} en gemeente {string}', (eerste: string, tweede: string) =>
  actorCalled(TESTBEHEER).attemptsTo(ControleerGemeenten([eerste, tweede])),
);

Given('consulent {string} werkt voor gemeente {string}', (consulent: string, gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(LegVast(consulent, gemeente)),
);

Given(
  'melding {string} bij gemeente {string} is toegewezen aan {string}',
  (melding: string, gemeente: string, consulent: string) =>
    actorCalled(TESTBEHEER).attemptsTo(WijsMeldingToe(melding, consulent, { gemeente })),
);

Given(/^de peildatum is (\d{4}-\d{2}-\d{2})$/, (peildatum: string) => {
  scenario.peildatum = peildatum;
});

Given(
  /^melding "([^"]+)" van (\d{4}-\d{2}-\d{2}) is toegewezen aan "([^"]+)"$/,
  (melding: string, meldingsdatum: string, consulent: string) =>
    actorCalled(TESTBEHEER).attemptsTo(WijsMeldingToe(melding, consulent, { meldingsdatum })),
);

When('{string} haar werkvoorraad bekijkt', (consulent: string) => {
  laatste.consulent = consulent;
  return actorCalled(consulent).attemptsTo(BekijkDeWerkvoorraad());
});

When('{string} probeert melding {string} te bekijken', (consulent: string, melding: string) => {
  laatste.consulent = consulent;
  laatste.melding = melding;
  return actorCalled(consulent).attemptsTo(ProbeerMeldingTeBekijken(melding));
});

When('{string} melding {string} oppakt', (consulent: string, melding: string) => {
  laatste.consulent = consulent;
  laatste.melding = melding;
  return actorCalled(consulent).attemptsTo(PakMeldingOp(melding));
});

Then('ziet zij melding {string}', (melding: string) =>
  actorCalled(bekend(laatste.consulent, 'consulent')).attemptsTo(
    Ensure.that(MeldingenInDeWerkvoorraad(), contain(melding)),
  ),
);

Then('ziet zij melding {string} niet', (melding: string) =>
  actorCalled(bekend(laatste.consulent, 'consulent')).attemptsTo(
    Ensure.that(MeldingenInDeWerkvoorraad(), not(contain(melding))),
  ),
);

Then('staat melding {string} boven melding {string}', (eerste: string, tweede: string) =>
  actorCalled(bekend(laatste.consulent, 'consulent')).attemptsTo(Ensure.that(StaatBoven(eerste, tweede), isTrue())),
);

Then('heeft melding {string} de termijnstatus {string}', (melding: string, status: string) => {
  laatste.melding = melding;
  return actorCalled(bekend(laatste.consulent, 'consulent')).attemptsTo(
    Ensure.that(TermijnstatusVan(melding), equals(status)),
  );
});

Then('ziet zij waarom: de wettelijke onderzoekstermijn van zes weken', () => {
  const melding = bekend(laatste.melding, 'melding');
  return actorCalled(bekend(laatste.consulent, 'consulent')).attemptsTo(
    Ensure.that(UitlegBij(melding), includes('zes weken')),
    Ensure.that(UitlegBij(melding), includes('Wmo 2015, art. 2.3.2')),
  );
});

Then('wordt dat geweigerd', () =>
  actorCalled(bekend(laatste.consulent, 'consulent')).attemptsTo(
    Ensure.that(UitkomstVanDePoging(), equals('geweigerd')),
  ),
);

Then('staat de geweigerde poging in de audittrail van gemeente {string}', (gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(
      AuditregelsOver(gemeente, bekend(laatste.consulent, 'consulent'), bekend(laatste.melding, 'melding')),
      contain({
        melding: bekend(laatste.melding, 'melding'),
        handeling: 'raadplegen geweigerd',
        doel: 'melding inzien',
      }),
    ),
  ),
);

Then('staat er niets over in de audittrail van gemeente {string}', (gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(
      AuditregelsOver(gemeente, bekend(laatste.consulent, 'consulent'), bekend(laatste.melding, 'melding')),
      equals([]),
    ),
  ),
);

Then('staat melding {string} op {string}', (melding: string, status: string) =>
  actorCalled(bekend(laatste.consulent, 'consulent')).attemptsTo(
    Ensure.that(UitkomstVanHetOppakken(), equals('opgepakt')),
    Ensure.that(StatusVan(melding), equals(status)),
  ),
);

Then(
  'staat in de audittrail dat {string} melding {string} heeft opgepakt, met doel en tijdstip',
  (consulent: string, melding: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(
        AuditregelsVanDeEigenGemeente(consulent, melding),
        contain({ melding, handeling: 'oppakken', doel: 'melding behandelen' }),
      ),
      Ensure.that(HeeftEenTijdstip(consulent, melding, 'oppakken'), isTrue()),
    ),
);
