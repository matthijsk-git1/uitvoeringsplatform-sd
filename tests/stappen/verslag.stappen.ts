import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, contain, equals, isTrue } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import { IsCliëntVan, MeldZichVoorZichzelf, heeftGemeld, meldingVan } from '../dsl/portaal.ts';
import {
  AfhandelingVanDeCorrectie,
  DagVanVerstrekkenKlopt,
  HetVerslagInHetPortaal,
  IngevuldeOnderwerpen,
  NeemDeCorrectieNietOver,
  ProbeerDeCorrectieTeVerwerken,
  ProbeerHetVerslagTeLezen,
  ProbeerHetVerslagTeVerstrekken,
  RedenVanDeWeigering,
  TaakVoorDeCorrectie,
  UITLEG,
  VerstrekHetVerslag,
  VersieVanHetVerslag,
  VerwerkDeCorrectie,
  VraagOmEenCorrectie,
  VulHetVerslagIn,
  WijsDeMeldingToe,
  ZES_ONDERWERPEN,
  ZEVEN_ONDERWERPEN,
  verslagVan,
} from '../dsl/verslag.ts';
import { AuditregelsOver, HeeftEenTijdstip } from '../dsl/werkvoorraad.ts';
import { achtergrond, bekend, laatste } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor verslag-en-correctie.feature (R-012, R-014, R-017; ADR-0028, ADR-0029). Alleen de DSL; geen HTTP of
// database. "Het verslag" zonder naam is dat bij de melding die in dit scenario aan de consulent is toegewezen.

const cliënt = (): string => bekend(laatste.inwoner, 'cliënt van het verslag');
const gemeenteVan = (inwoner: string): string => {
  const gevonden = achtergrond.inwoners.find((i) => i.naam === inwoner);
  if (!gevonden) throw new Error(`De achtergrond noemt de gemeente van ${inwoner} niet`);
  return gevonden.gemeente;
};

// --- Achtergrond en voorbereiding ---

Given('{string} heeft zich gemeld en ingestemd met berichten via het portaal', (naam: string) => {
  laatste.inwoner = naam;
  return actorCalled(naam).attemptsTo(MeldZichVoorZichzelf(true));
});

Given('{string} heeft zich gemeld zonder in te stemmen met berichten via het portaal', (naam: string) =>
  actorCalled(naam).attemptsTo(MeldZichVoorZichzelf(false)),
);

Given('de melding van {string} is toegewezen aan {string}', (inwoner: string, consulent: string) => {
  laatste.inwoner = inwoner;
  laatste.toegewezenAan = consulent;
  return actorCalled(TESTBEHEER).attemptsTo(WijsDeMeldingToe(inwoner, consulent));
});

Given('{string} heeft alle zeven onderwerpen van het verslag ingevuld', (consulent: string) =>
  actorCalled(consulent).attemptsTo(VulHetVerslagIn(cliënt(), ZEVEN_ONDERWERPEN)),
);

Given('{string} heeft zes van de zeven onderwerpen van het verslag ingevuld', (consulent: string) =>
  actorCalled(consulent).attemptsTo(VulHetVerslagIn(cliënt(), ZES_ONDERWERPEN)),
);

Given(
  '{string} heeft alle zeven onderwerpen van het verslag bij de melding van {string} ingevuld',
  (consulent: string, inwoner: string) =>
    actorCalled(consulent).attemptsTo(VulHetVerslagIn(inwoner, ZEVEN_ONDERWERPEN)),
);

Given('{string} heeft het verslag verstrekt', (consulent: string) =>
  actorCalled(consulent).attemptsTo(VulHetVerslagIn(cliënt(), ZEVEN_ONDERWERPEN), VerstrekHetVerslag(cliënt())),
);

// --- Verstrekken (R-014) ---

When('{string} het verslag verstrekt', (consulent: string) =>
  actorCalled(consulent).attemptsTo(VerstrekHetVerslag(cliënt())),
);

When('{string} probeert het verslag te verstrekken', (consulent: string) => {
  laatste.consulent = consulent;
  return actorCalled(consulent).attemptsTo(ProbeerHetVerslagTeVerstrekken(cliënt()));
});

When(
  '{string} probeert het verslag bij de melding van {string} te verstrekken',
  (consulent: string, inwoner: string) => {
    laatste.consulent = consulent;
    return actorCalled(consulent).attemptsTo(ProbeerHetVerslagTeVerstrekken(inwoner));
  },
);

Then('leest {string} het verslag in het portaal, met de zeven onderwerpen en de dag van verstrekken', (naam: string) =>
  actorCalled(naam).attemptsTo(
    Ensure.that(IngevuldeOnderwerpen(naam), equals([...ZEVEN_ONDERWERPEN])),
    Ensure.that(DagVanVerstrekkenKlopt(naam), isTrue()),
  ),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} het verslag heeft verstrekt, met doel {string} en tijdstip',
  (gemeente: string, consulent: string, doel: string) => {
    const verslag = verslagVan(cliënt());
    return actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(
        AuditregelsOver(gemeente, consulent, verslag),
        contain({ melding: verslag, handeling: 'verstrekken', doel }),
      ),
      Ensure.that(HeeftEenTijdstip(consulent, verslag, 'verstrekken'), isTrue()),
    );
  },
);

Then('wordt dat geweigerd, met de letter van het lege onderwerp', () =>
  actorCalled(TESTBEHEER).attemptsTo(Ensure.that(RedenVanDeWeigering(cliënt()), equals('leeg onderwerp g'))),
);

// R-014: de instemming van de cliënt telt. De genoemde inwoner is de cliënt van de melding; bij een melding namens een
// ander is dat niet de melder (melden-namens-een-ander.feature).
Then('wordt dat geweigerd, omdat {string} niet heeft ingestemd met berichten via het portaal', (inwoner: string) =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(RedenVanDeWeigering(cliënt()), equals('geen instemming')),
    Ensure.that(IsCliëntVan(gemeenteVan(inwoner), meldingVan(cliënt()), inwoner), isTrue()),
  ),
);

// De melding van de inwoner zelf; meldde hij in dit scenario niet, dan die van het scenario, die een ander namens hem
// deed (melden-namens-een-ander.feature).
Then('kan {string} geen verslag lezen in het portaal', (naam: string) =>
  actorCalled(naam).attemptsTo(
    Ensure.that(HetVerslagInHetPortaal(heeftGemeld(naam) ? naam : cliënt()), equals('geweigerd')),
  ),
);

When('{string} probeert het verslag bij de melding van {string} te lezen', (naam: string, inwoner: string) => {
  laatste.consulent = naam;
  return actorCalled(naam).attemptsTo(ProbeerHetVerslagTeLezen(inwoner));
});

// --- Een correctie (R-017) ---

When('{string} om een correctie vraagt', (naam: string) => actorCalled(naam).attemptsTo(VraagOmEenCorrectie()));
Given('{string} heeft om een correctie gevraagd', (naam: string) =>
  actorCalled(naam).attemptsTo(VraagOmEenCorrectie()),
);

Then('heeft {string} een open taak voor het correctieverzoek', (consulent: string) =>
  actorCalled(consulent).attemptsTo(
    Ensure.that(TaakVoorDeCorrectie(cliënt()), equals({ soort: 'correctieverzoek', status: 'open', vanMij: true })),
  ),
);

// Een correctieverzoek verandert het verslag niet; dat blijft de eerste verstrekte versie (R-017).
Then('is het verslag niet veranderd', () =>
  actorCalled(cliënt()).attemptsTo(Ensure.that(VersieVanHetVerslag(cliënt()), equals(1))),
);

When('{string} de correctie verwerkt in een onderwerp', (consulent: string) =>
  actorCalled(consulent).attemptsTo(VerwerkDeCorrectie(cliënt())),
);

When('{string} de correctie niet overneemt, met een uitleg', (consulent: string) =>
  actorCalled(consulent).attemptsTo(NeemDeCorrectieNietOver(cliënt())),
);
Given('{string} heeft de correctie niet overgenomen, met een uitleg', (consulent: string) =>
  actorCalled(consulent).attemptsTo(NeemDeCorrectieNietOver(cliënt())),
);

Then('leest {string} de nieuwe versie van het verslag', (naam: string) =>
  actorCalled(naam).attemptsTo(Ensure.that(VersieVanHetVerslag(naam), equals(2))),
);

Then('leest {string} nog steeds dezelfde versie van het verslag', (naam: string) =>
  actorCalled(naam).attemptsTo(Ensure.that(VersieVanHetVerslag(naam), equals(1))),
);

Then('ziet {string} dat het correctieverzoek is verwerkt', (naam: string) =>
  actorCalled(naam).attemptsTo(Ensure.that(AfhandelingVanDeCorrectie(), equals({ status: 'verwerkt', uitleg: null }))),
);

Then('ziet {string} dat het correctieverzoek niet is overgenomen, met de uitleg', (naam: string) =>
  actorCalled(naam).attemptsTo(
    Ensure.that(AfhandelingVanDeCorrectie(), equals({ status: 'niet overgenomen', uitleg: UITLEG })),
  ),
);

// Een afgehandelde taak hoort bij wie haar afhandelde (ADR-0029).
Then('is de taak van {string} afgehandeld', (consulent: string) =>
  actorCalled(consulent).attemptsTo(
    Ensure.that(
      TaakVoorDeCorrectie(cliënt()),
      equals({ soort: 'correctieverzoek', status: 'afgehandeld', vanMij: true }),
    ),
  ),
);

const probeerTeVerwerken = (consulent: string) => {
  laatste.consulent = consulent;
  laatste.melding = meldingVan(cliënt());
  laatste.poging = 'corrigeren';
  return actorCalled(consulent).attemptsTo(ProbeerDeCorrectieTeVerwerken(cliënt()));
};
When('{string} probeert de correctie alsnog te verwerken', probeerTeVerwerken);
When('{string} probeert de correctie te verwerken', probeerTeVerwerken);
