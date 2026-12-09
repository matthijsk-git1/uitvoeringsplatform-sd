import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, contain, equals, isFalse, isTrue } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import type { Reactieantwoorden, ReactieOpHetVerslag } from '../dsl/poorten.ts';
import {
  AuditOverHetVerslag,
  AanvragenIsMogelijk,
  BekijkDeEigenZaak,
  HeeftElkeRegelOverHetVerslagEenTijdstip,
  ProbeerOpHetVerslagTeReageren,
  OordeelOverHetVerslagBijDeConsulent,
  ReactieInHetPortaal,
  ReageerOpHetVerslag,
  ZaakVerwijstNaarHetVerslag,
  alleenOverHetVerslag,
} from '../dsl/reactie.ts';
import { bekend, laatste } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor reageren-op-het-verslag.feature (R-014, R-015, R-016; ADR-0028, ADR-0029). De achtergrond, het
// verslag invullen en verstrekken, een correctie en "kan ... geen verslag lezen" staan in verslag.stappen.ts, "wordt dat
// geweigerd" en "staat de geweigerde poging" in werkvoorraad.stappen.ts. Alleen de DSL; geen HTTP of database. "Het
// verslag" zonder naam is dat bij de melding van de cliënt uit de achtergrond.

const DOEL = 'reageren op eigen zaak';
const cliënt = (): string => bekend(laatste.inwoner, 'cliënt van het verslag');

const VERSLAG = ['klopt', 'klopt niet'] as const;
const OPLOSSING = ['eens', 'niet eens'] as const;
const AANVRAAG = ['wil aanvragen', 'ziet af'] as const;
/** Een antwoord uit de specificatie; "niet opgegeven" is een vraag die de inwoner openliet. */
const antwoord = <A extends string>(mogelijk: readonly A[], tekst: string): A | null => {
  if (tekst === 'niet opgegeven') return null;
  const gevonden = mogelijk.find((a) => a === tekst);
  if (gevonden === undefined) throw new Error(`Onbekend antwoord in de specificatie: ${tekst}`);
  return gevonden;
};
const antwoorden = (verslag: string, oplossing: string, aanvraag: string): Reactieantwoorden => ({
  verslag: antwoord(VERSLAG, verslag),
  oplossing: antwoord(OPLOSSING, oplossing),
  aanvraag: antwoord(AANVRAAG, aanvraag),
});
const alleenDatHet = (wat: string): Reactieantwoorden => alleenOverHetVerslag(wat === 'klopt' ? 'klopt' : 'klopt niet');

// --- Reageren (R-015) ---

When(/^"([^"]+)" op het verslag reageert dat het (klopt|niet klopt)$/, (naam: string, wat: string) =>
  actorCalled(naam).attemptsTo(ReageerOpHetVerslag(alleenDatHet(wat))),
);
Given(/^"([^"]+)" heeft op het verslag gereageerd dat het (klopt|niet klopt)$/, (naam: string, wat: string) =>
  actorCalled(naam).attemptsTo(ReageerOpHetVerslag(alleenDatHet(wat))),
);

When(
  '{string} op het verslag reageert: het verslag {string}, de oplossing {string} en de aanvraag {string}',
  (naam: string, verslag: string, oplossing: string, aanvraag: string) =>
    actorCalled(naam).attemptsTo(ReageerOpHetVerslag(antwoorden(verslag, oplossing, aanvraag))),
);

Then(
  'ziet {string} bij het verslag zijn/haar reactie: het verslag {string}, de oplossing {string} en de aanvraag {string}',
  (naam: string, verslag: string, oplossing: string, aanvraag: string) =>
    actorCalled(naam).attemptsTo(
      Ensure.that(ReactieInHetPortaal(naam), equals({ verslag, oplossing, aanvraag } as ReactieOpHetVerslag)),
    ),
);

// ADR-0029: de consulent ziet de laatste reactie op de nieuwste versie.
Then(
  'ziet {string} bij het verslag de reactie van {string}: het verslag {string}',
  (consulent: string, inwoner: string, verslag: string) =>
    actorCalled(consulent).attemptsTo(Ensure.that(OordeelOverHetVerslagBijDeConsulent(inwoner), equals(verslag))),
);

// R-015, R-017: een reactie hoort bij één versie.
Then('staat bij de nieuwe versie nog geen reactie van {string}', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(Ensure.that(ReactieInHetPortaal(inwoner), equals(null))),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} op het verslag heeft gereageerd, met doel {string} en tijdstip',
  (gemeente: string, inwoner: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(AuditOverHetVerslag(gemeente, inwoner), contain({ handeling: 'reageren', doel, door: 'de cliënt' })),
      Ensure.that(HeeftElkeRegelOverHetVerslagEenTijdstip(gemeente, inwoner, 'reageren'), isTrue()),
    ),
);

// --- Mijn zaak (R-014, R-016) ---

When('{string} zijn/haar zaak bekijkt', (naam: string) => {
  laatste.inwoner = naam;
  return actorCalled(naam).attemptsTo(BekijkDeEigenZaak());
});

Then('verwijst zijn/haar zaak nog niet naar een verslag', () =>
  actorCalled(cliënt()).attemptsTo(Ensure.that(ZaakVerwijstNaarHetVerslag(cliënt()), isFalse())),
);
Then('verwijst zijn/haar zaak naar het verslag', () =>
  actorCalled(cliënt()).attemptsTo(Ensure.that(ZaakVerwijstNaarHetVerslag(cliënt()), isTrue())),
);

// R-016: aanvragen pas na het onderzoek (B-001 art. 2.3.2 lid 9); instemming met de oplossing is geen voorwaarde.
Then(
  /^ziet "([^"]+)" bij (?:zijn|haar) zaak dat (?:hij|zij) (nu een|nog geen) aanvraag kan doen$/,
  (naam: string, wanneer: string) =>
    actorCalled(naam).attemptsTo(Ensure.that(AanvragenIsMogelijk(naam), wanneer === 'nu een' ? isTrue() : isFalse())),
);

// --- Weigeren (R-015) ---

const probeer = (naam: string, inwoner: string, met: Reactieantwoorden) => {
  laatste.consulent = naam;
  laatste.poging = 'reageren';
  return actorCalled(naam).attemptsTo(ProbeerOpHetVerslagTeReageren(inwoner, met));
};

When('{string} probeert op het verslag bij de melding van {string} te reageren', (naam: string, inwoner: string) =>
  probeer(naam, inwoner, alleenOverHetVerslag('klopt')),
);
When('{string} probeert op het verslag te reageren', (naam: string) =>
  probeer(naam, naam, alleenOverHetVerslag('klopt')),
);
// Wel een antwoord over de oplossing, maar niet over het verslag: dat is verplicht.
When('{string} probeert op het verslag te reageren zonder te zeggen of het klopt', (naam: string) =>
  probeer(naam, naam, { verslag: null, oplossing: 'eens', aanvraag: null }),
);

/** De geweigerde poging staat als `reageren geweigerd` op het verslag, ook als er alleen een concept is (R-015). */
export const reagerenGeweigerdInDeAudit = (gemeente: string) => {
  const wie = bekend(laatste.consulent, 'inwoner');
  return actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(
      AuditOverHetVerslag(gemeente, cliënt()),
      contain({ handeling: 'reageren geweigerd', doel: DOEL, door: wie === cliënt() ? 'de cliënt' : 'een ander' }),
    ),
  );
};
