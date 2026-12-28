import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, equals, isFalse, not } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import { meldingVan } from '../dsl/portaal.ts';
import { dagVanVerstrekken } from '../dsl/verslag.ts';
import {
  BekijkDeZaak,
  CliëntInDeZaak,
  CliëntVolgensDeGemeente,
  HulpvraagInDeZaak,
  HulpvraagVolgensDeGemeente,
  KenmerkenVan,
  LaatDeCliëntOpEenBekendeLijken,
  LegMeldingVanInwonerVast,
  LegVastDatHetIemandAndersIs,
  MogelijkeDubbelen,
  NoemtDeZaak,
  OnderzoekInDeZaak,
  UitersteDatumInDeZaak,
  VerstrekHetVerslagOp,
  WatVergelekenIs,
} from '../dsl/zaak.ts';
import { bekend, laatste, raadpleegdoel } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor zaak-voorbereiden.feature (R-011, R-013). De achtergrond, de peildatum, een melding "van" een datum,
// "probeert melding … te bekijken" en de audittrail staan in werkvoorraad.stappen.ts; het verslag en de correctie in
// verslag.stappen.ts en versies.stappen.ts. Alleen de DSL; geen HTTP of database.

const consulent = (): string => bekend(laatste.consulent, 'consulent');

// --- Testgegevens (besluit van Matthijs, 2026-12-08: via de database waar de API het niet kan) ---

Given(
  'melding {string} van {string} met een hulpvraag is toegewezen aan {string}',
  (melding: string, inwoner: string, aan: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      LegMeldingVanInwonerVast(melding, inwoner, aan, { hulpvraag: true, afgerond: false }),
    ),
);

// Met een eigen hulpvraag: zo is te toetsen dat de zaak van de andere melding er niets van noemt (GC-052).
Given(
  'melding {string} van {string} is toegewezen aan {string} en afgerond',
  (melding: string, inwoner: string, aan: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      LegMeldingVanInwonerVast(melding, inwoner, aan, { hulpvraag: true, afgerond: true }),
    ),
);

Given(/^het verslag van melding "([^"]+)" is verstrekt op (\d{4}-\d{2}-\d{2})$/, (melding: string, dag: string) =>
  actorCalled(TESTBEHEER).attemptsTo(VerstrekHetVerslagOp(melding, dag)),
);

// --- Bekijken (R-011, R-005: doel onderzoek) ---

const bekijk = (naam: string, melding: string) => {
  laatste.consulent = naam;
  laatste.melding = melding;
  raadpleegdoel.set(naam, 'onderzoek');
  return actorCalled(naam).attemptsTo(BekijkDeZaak(melding));
};

When('{string} melding {string} bekijkt', bekijk);
When('{string} de melding van {string} bekijkt', (naam: string, inwoner: string) => bekijk(naam, meldingVan(inwoner)));

Then('ziet zij/hij de hulpvraag bij melding {string}', async (melding: string) => {
  const hulpvraag = await actorCalled(TESTBEHEER).answer(HulpvraagVolgensDeGemeente(melding));
  return actorCalled(consulent()).attemptsTo(
    Ensure.that(hulpvraag, not(equals<string | null>(null))),
    Ensure.that(HulpvraagInDeZaak(melding), equals(hulpvraag)),
  );
});

// R-052: wat de gemeente van de cliënt weet, moet er zijn; anders zou "onbekend" hier ook slagen.
Then('ziet zij/hij op de zaak de naam en de geboortedatum van {string}', async (inwoner: string) => {
  const melding = meldingVan(inwoner);
  const cliënt = await actorCalled(TESTBEHEER).answer(CliëntVolgensDeGemeente(melding));
  if (cliënt.naam === null || cliënt.geboortedatum === null)
    throw new Error(`De gemeente kent de naam of de geboortedatum van ${inwoner} niet`);
  return actorCalled(consulent()).attemptsTo(Ensure.that(CliëntInDeZaak(melding), equals(cliënt)));
});

Then('ziet zij/hij niets van melding {string}', async (melding: string) => {
  const kenmerken = await actorCalled(TESTBEHEER).answer(KenmerkenVan(melding));
  return actorCalled(consulent()).attemptsTo(Ensure.that(NoemtDeZaak(kenmerken), isFalse()));
});

// --- Is het onderzoek uitgevoerd (R-013) ---

Then(
  /^ziet (?:zij|hij) dat het onderzoek is uitgevoerd op (\d{4}-\d{2}-\d{2}), (binnen|na) de termijn$/,
  (dag: string, wanneer: string) =>
    actorCalled(consulent()).attemptsTo(
      Ensure.that(OnderzoekInDeZaak(), equals({ dag, binnenTermijn: wanneer === 'binnen' ? 'ja' : 'nee' })),
    ),
);

Then(
  /^is de uiterste datum van het onderzoek van melding "([^"]+)" (\d{4}-\d{2}-\d{2})$/,
  (melding: string, einddatum: string) =>
    actorCalled(consulent()).attemptsTo(Ensure.that(UitersteDatumInDeZaak(melding), equals(einddatum))),
);

Then('ziet zij/hij dat het onderzoek nog niet is uitgevoerd', () =>
  actorCalled(consulent()).attemptsTo(Ensure.that(OnderzoekInDeZaak(), equals({ dag: null, binnenTermijn: null }))),
);

// R-013, R-017: de dag van de eerste verstrekking, ook na een nieuwe versie. Binnen de termijn, want de melding is
// van vandaag (keuze B in README.md van de concept-specificaties).
Then('ziet zij/hij dat het onderzoek is uitgevoerd op de dag van het eerste verstrekken', () => {
  const dag = dagVanVerstrekken(bekend(laatste.inwoner, 'cliënt'));
  return actorCalled(consulent()).attemptsTo(
    Ensure.that(OnderzoekInDeZaak(), equals({ dag, binnenTermijn: 'ja' as const })),
  );
});

// --- Een mogelijke dubbele persoon (R-006, AUD-076) ---

Given('de cliënt van melding {string} lijkt op iemand die de gemeente al kent, op een ander adres', (melding: string) =>
  actorCalled(TESTBEHEER).attemptsTo(LaatDeCliëntOpEenBekendeLijken(melding)),
);

When(
  '{string} vastlegt dat de cliënt van melding {string} iemand anders is, omdat de gegevens verschillen',
  (naam: string, melding: string) => {
    laatste.consulent = naam;
    laatste.melding = melding;
    return actorCalled(naam).attemptsTo(LegVastDatHetIemandAndersIs(melding, 'gegevens verschillen'));
  },
);

Then('zag zij/hij van de ander alleen dat de voornamen gelijk zijn en dat het adres verschilt', () =>
  actorCalled(consulent()).attemptsTo(
    Ensure.that(WatVergelekenIs(), equals({ voornamen: 'gelijk', postcode: 'verschilt', huisnummer: 'verschilt' })),
  ),
);

Then(
  'heeft {string} geen open taak meer over een mogelijke dubbele persoon bij melding {string}',
  (naam: string, melding: string) => actorCalled(naam).attemptsTo(Ensure.that(MogelijkeDubbelen(melding), equals(0))),
);
