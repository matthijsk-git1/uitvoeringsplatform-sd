import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, contain, equals, isGreaterThan } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import { meldingVan } from '../dsl/portaal.ts';
import { AuditOverHetVerslag } from '../dsl/reactie.ts';
import { VulHetVerslagIn, VerwerkDeCorrectie, ZEVEN_ONDERWERPEN } from '../dsl/verslag.ts';
import {
  BekijkWatVeranderde,
  ONDERWERP_VAN_DE_CORRECTIE,
  OngewijzigdeOnderwerpen,
  OpenHetVerslag,
  ProbeerDeCorrectieTeVerwerkenZoalsGeopend,
  ProbeerTeBekijkenWatVeranderde,
  ProbeerTeVerstrekkenZoalsGeopend,
  RaadplegingenVanHetVerslagErbij,
  RedenVanDeLaatsteWeigering,
  TelDeRaadplegingenVanHetVerslag,
  VeranderdeOnderwerpen,
  VerstrekZoalsGeopend,
} from '../dsl/versies.ts';
import { UitkomstVanDePoging } from '../dsl/werkvoorraad.ts';
import { achtergrond, bekend, laatste } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor verslag-versies.feature (R-014, R-017; besluit B5, #273). De achtergrond, het verslag invullen en
// verstrekken, een correctie vragen en de vragen aan het portaal staan in verslag.stappen.ts, "wordt dat geweigerd" en
// "staat de geweigerde poging" in werkvoorraad.stappen.ts. Alleen de DSL; geen HTTP of database. "Het verslag" zonder
// naam is dat bij de melding van de cliënt uit de achtergrond.

const cliënt = (): string => bekend(laatste.inwoner, 'cliënt van het verslag');
const gemeenteVanDeCliënt = (): string => {
  const inwoner = achtergrond.inwoners.find((i) => i.naam === cliënt());
  if (!inwoner) throw new Error(`De achtergrond noemt de gemeente van ${cliënt()} niet`);
  return inwoner.gemeente;
};

Given('{string} heeft de correctie verwerkt in een onderwerp', (consulent: string) =>
  actorCalled(consulent).attemptsTo(VerwerkDeCorrectie(cliënt())),
);

// --- Wat er veranderde (R-017, #273) ---

When(
  '{string} bekijkt wat er veranderde in versie {int} van het verslag',
  async (consulent: string, versie: number) => {
    laatste.consulent = consulent;
    await actorCalled(TESTBEHEER).attemptsTo(TelDeRaadplegingenVanHetVerslag(gemeenteVanDeCliënt(), cliënt()));
    return actorCalled(consulent).attemptsTo(BekijkWatVeranderde(cliënt(), versie));
  },
);

Then('ziet zij/hij welk onderwerp veranderde, met wat er in versie 1 stond en wat er in versie 2 staat', () =>
  actorCalled(bekend(laatste.consulent, 'consulent')).attemptsTo(
    Ensure.that(VeranderdeOnderwerpen(), equals([{ letter: ONDERWERP_VAN_DE_CORRECTIE, beideVersies: true }])),
  ),
);

Then('ziet zij/hij dat de andere zes onderwerpen gelijk bleven', () =>
  actorCalled(bekend(laatste.consulent, 'consulent')).attemptsTo(
    Ensure.that(OngewijzigdeOnderwerpen(), equals(ZEVEN_ONDERWERPEN.filter((l) => l !== ONDERWERP_VAN_DE_CORRECTIE))),
  ),
);

// Elke opvraging is een auditregel `raadplegen` op het verslag. Via de API is het er precies één; via de browser komt
// ook het openen van het verslagscherm erbij (een raadpleging van het concept, ook op het verslag).
Then(
  'staat in de audittrail van gemeente {string} dat {string} het verslag heeft geraadpleegd, met doel {string} en tijdstip',
  (gemeente: string, _consulent: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(RaadplegingenVanHetVerslagErbij(gemeente, cliënt(), doel), isGreaterThan(0)),
    ),
);

When(
  '{string} probeert te bekijken wat er veranderde in versie {int} van het verslag',
  (consulent: string, versie: number) => {
    laatste.consulent = consulent;
    // De consulent van de melding vraagt een versie zonder vorige: geweigerd op het verslag. Een ander heeft geen
    // toegang tot de melding: geweigerd op de melding, zoals bij inzien (ADR-0020).
    if (consulent === laatste.toegewezenAan) {
      laatste.poging = 'verschillen';
    } else {
      laatste.poging = 'inzien';
      laatste.melding = meldingVan(cliënt());
    }
    return actorCalled(consulent).attemptsTo(ProbeerTeBekijkenWatVeranderde(cliënt(), versie));
  },
);

// --- Het concept veranderde intussen (R-014, R-017; besluit B5) ---

Given('{string} heeft het verslag geopend', (consulent: string) =>
  actorCalled(consulent).attemptsTo(OpenHetVerslag(cliënt())),
);

// Elders: een tweede scherm of tabblad. Het opslaan zelf ziet het eerste scherm niet.
Given('{string} heeft het concept daarna elders opnieuw opgeslagen', (consulent: string) =>
  actorCalled(consulent).attemptsTo(VulHetVerslagIn(cliënt(), ZEVEN_ONDERWERPEN)),
);

When('{string} probeert het verslag te verstrekken zoals zij/hij het geopend had', (consulent: string) => {
  laatste.consulent = consulent;
  laatste.poging = 'verstrekken';
  return actorCalled(consulent).attemptsTo(ProbeerTeVerstrekkenZoalsGeopend(cliënt()));
});

Given(
  '{string} heeft tevergeefs geprobeerd het verslag te verstrekken zoals zij/hij het geopend had',
  (consulent: string) =>
    actorCalled(consulent).attemptsTo(
      ProbeerTeVerstrekkenZoalsGeopend(cliënt()),
      Ensure.that(RedenVanDeLaatsteWeigering(cliënt()), equals('concept veranderd')),
    ),
);

When('{string} het verslag opnieuw opent en verstrekt', (consulent: string) =>
  actorCalled(consulent).attemptsTo(OpenHetVerslag(cliënt()), VerstrekZoalsGeopend(cliënt())),
);

When('{string} probeert de correctie te verwerken zoals zij/hij het verslag geopend had', (consulent: string) => {
  laatste.consulent = consulent;
  laatste.poging = 'corrigeren op het verslag';
  return actorCalled(consulent).attemptsTo(ProbeerDeCorrectieTeVerwerkenZoalsGeopend(cliënt()));
});

Then('wordt dat geweigerd, omdat het concept intussen is veranderd', () =>
  actorCalled(bekend(laatste.consulent, 'consulent')).attemptsTo(
    Ensure.that(UitkomstVanDePoging(), equals('geweigerd')),
    Ensure.that(RedenVanDeLaatsteWeigering(cliënt()), equals('concept veranderd')),
  ),
);

/** De geweigerde poging staat op het verslag (de kop van verslag-versies.feature): handeling en doel per soort. */
const OP_HET_VERSLAG = {
  verschillen: 'raadplegen geweigerd',
  verstrekken: 'verstrekken geweigerd',
  'corrigeren op het verslag': 'corrigeren geweigerd',
} as const;

export const geweigerdOpHetVerslag = (gemeente: string, poging: keyof typeof OP_HET_VERSLAG) =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(
      AuditOverHetVerslag(gemeente, cliënt()),
      contain({ handeling: OP_HET_VERSLAG[poging], doel: 'onderzoek', door: 'een ander' }),
    ),
  );
