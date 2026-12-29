import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, contain, equals, includes, isFalse, isTrue, not } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import {
  AuditOverDeMeldingHeeftEenTijdstip,
  AuditOverDeMeldingVan,
  BekijkDeEigenZaken,
  CliëntondersteuningInDeBevestiging,
  GeefDeMinsteOpenstaandeMeldingen,
  HandelingenDoorEenAnderOverDeMeldingVan,
  IsDeMeldingToegewezen,
  KreegEenBevestiging,
  MaakLidVanHetPortaalteam,
  MeldZichVoorZichzelf,
  MeldingenBijDeEigenZaken,
  MeldingsdatumIsVandaag,
  OnderzoekUiterlijkHoortBijDeMeldingsdatum,
  OnderzoekUiterlijkInDeBevestiging,
  PlanHoortBijDeMeldingsdatum,
  ProbeerDeMeldingTeBekijkenVan,
  OnderzoekUiterlijkBijDeEigenZaak,
  ProbeerTeMelden,
  StaatDeBevestigingBijDeBerichten,
  StatusVanDeEigenZaak,
  LegWijkBijTeam,
  VerdeelPortaalmeldingen,
  meldingVan,
} from '../dsl/portaal.ts';
import {
  BekijkDeTeamwerkvoorraad,
  BekijkDeWerkvoorraad,
  LegVast,
  MeldingenInDeWerkvoorraad,
} from '../dsl/werkvoorraad.ts';
import { LigtZonderConsulentBij } from '../dsl/herverdelen.ts';
import { LigtDoorDeWijkBijHetTeam } from '../dsl/inrichting.ts';
import { achtergrond, bekend, laatste } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor melden-in-het-portaal.feature (R-007, R-008, R-009, R-021; ADR-0026, ADR-0027). Alleen de DSL; geen
// HTTP of database.

const inwoner = (): string => bekend(laatste.inwoner, 'inwoner');

Given('inwoner {string} woont in gemeente {string}', (naam: string, gemeente: string) => {
  achtergrond.inwoners.push({ naam, gemeente });
  return actorCalled(TESTBEHEER).attemptsTo(LegVast(naam, gemeente));
});

// --- Melden ---

const meld = (naam: string, instemming: boolean) => {
  laatste.inwoner = naam;
  return actorCalled(naam).attemptsTo(MeldZichVoorZichzelf(instemming));
};

// Zonder keuze stemt de inwoner niet in: dat is de standaard (Awb art. 2:8; R-021).
When('{string} zich meldt voor zichzelf', (naam: string) => meld(naam, false));
Given('{string} heeft zich gemeld', (naam: string) => meld(naam, false));
When('{string} zich meldt voor zichzelf en instemt met berichten via het portaal', (naam: string) => meld(naam, true));
When('{string} zich meldt voor zichzelf zonder in te stemmen met berichten via het portaal', (naam: string) =>
  meld(naam, false),
);

When('{string} probeert zich te melden in het portaal', (naam: string) => {
  laatste.consulent = naam;
  return actorCalled(naam).attemptsTo(ProbeerTeMelden());
});

// --- De ontvangstbevestiging (R-008) ---

Then('noemt de ontvangstbevestiging vandaag als meldingsdatum', () =>
  actorCalled(TESTBEHEER).attemptsTo(Ensure.that(MeldingsdatumIsVandaag(inwoner()), isTrue())),
);

Then('noemt de bevestiging de uiterste datum van het onderzoek bij die meldingsdatum', () =>
  actorCalled(TESTBEHEER).attemptsTo(Ensure.that(OnderzoekUiterlijkHoortBijDeMeldingsdatum(inwoner()), isTrue())),
);

Then('noemt de bevestiging tot wanneer een persoonlijk plan in elk geval kan', () =>
  actorCalled(TESTBEHEER).attemptsTo(Ensure.that(PlanHoortBijDeMeldingsdatum(inwoner()), isTrue())),
);

// Wmo 2015, art. 2.3.2 lid 3: gratis, ook voor de mantelzorger.
Then('noemt de bevestiging de gratis cliëntondersteuning, ook voor de mantelzorger', () =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(CliëntondersteuningInDeBevestiging(inwoner()), includes('gratis')),
    Ensure.that(CliëntondersteuningInDeBevestiging(inwoner()), includes('mantelzorger')),
    Ensure.that(CliëntondersteuningInDeBevestiging(inwoner()), includes('cliëntondersteuner')),
  ),
);

Then('ziet {string} de ontvangstbevestiging na het melden', (naam: string) =>
  actorCalled(TESTBEHEER).attemptsTo(Ensure.that(KreegEenBevestiging(naam), isTrue())),
);

// --- Berichten (R-021, Awb art. 2:8) ---

Then('staat de ontvangstbevestiging bij de berichten van {string}', (naam: string) =>
  actorCalled(naam).attemptsTo(Ensure.that(StaatDeBevestigingBijDeBerichten(naam), isTrue())),
);

// Over deze melding, niet "helemaal niets": testgebruikers zijn gedeeld (LES-0011).
Then('staat er geen bericht bij de berichten van {string}', (naam: string) =>
  actorCalled(naam).attemptsTo(Ensure.that(StaatDeBevestigingBijDeBerichten(naam), isFalse())),
);

// --- De eigen zaken (R-007) ---

Then('staat de melding bij de zaken van {string} met de status {string}', (naam: string, status: string) =>
  actorCalled(naam).attemptsTo(Ensure.that(StatusVanDeEigenZaak(naam), equals(status))),
);

Then('met de uiterste datum van het onderzoek uit de bevestiging', () =>
  actorCalled(inwoner()).attemptsTo(
    Ensure.that(OnderzoekUiterlijkBijDeEigenZaak(inwoner()), equals(OnderzoekUiterlijkInDeBevestiging(inwoner()))),
  ),
);

When('{string} de eigen zaken bekijkt', (naam: string) => actorCalled(naam).attemptsTo(BekijkDeEigenZaken()));

Then('ziet {string} de eigen melding', (naam: string) =>
  actorCalled(naam).attemptsTo(Ensure.that(MeldingenBijDeEigenZaken(), contain(meldingVan(naam)))),
);

Then('ziet {string} de melding van {string} niet', (naam: string, ander: string) =>
  actorCalled(naam).attemptsTo(Ensure.that(MeldingenBijDeEigenZaken(), not(contain(meldingVan(ander))))),
);

// --- De audittrail (R-005, R-007) ---

Then(
  'staat in de audittrail van gemeente {string} dat {string} een melding heeft ingediend, met doel {string} en tijdstip',
  (gemeente: string, naam: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(
        AuditOverDeMeldingVan(gemeente, naam),
        contain({ handeling: 'melding indienen', doel, door: 'de cliënt' }),
      ),
      Ensure.that(AuditOverDeMeldingHeeftEenTijdstip(gemeente, naam, 'melding indienen'), isTrue()),
    ),
);

// --- Verdelen (R-009, ADR-0027) ---

Given('meldingen uit het portaal in gemeente {string} worden verdeeld op caseload', (gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(VerdeelPortaalmeldingen(gemeente, 'caseload')),
);

Given('meldingen uit het portaal in gemeente {string} worden niet automatisch verdeeld', (gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(VerdeelPortaalmeldingen(gemeente, 'geen')),
);

Given('de wijk waar {string} woont hoort bij {string}', (inwoner: string, team: string) =>
  actorCalled(TESTBEHEER).attemptsTo(LegWijkBijTeam(inwoner, team)),
);

Given('de wijk waar {string} woont hoort bij geen team', (inwoner: string) =>
  actorCalled(TESTBEHEER).attemptsTo(LegWijkBijTeam(inwoner, null)),
);

Given('{string} heeft in dat team de minste openstaande meldingen', (consulent: string) =>
  actorCalled(TESTBEHEER).attemptsTo(GeefDeMinsteOpenstaandeMeldingen(consulent)),
);

Given('{string} is teamleider van het team dat die meldingen krijgt', (teamleider: string) =>
  actorCalled(TESTBEHEER).attemptsTo(MaakLidVanHetPortaalteam(teamleider, 'teamleider')),
);

Then('staat de melding in de werkvoorraad van {string}', (consulent: string) =>
  actorCalled(consulent).attemptsTo(
    BekijkDeWerkvoorraad(),
    Ensure.that(MeldingenInDeWerkvoorraad(), contain(meldingVan(inwoner()))),
  ),
);

Then(
  'staat in de audittrail van gemeente {string} dat het systeem de melding heeft toegewezen, met doel {string}',
  (gemeente: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(
        AuditOverDeMeldingVan(gemeente, inwoner()),
        contain({ handeling: 'toewijzen', doel, door: 'het systeem' }),
      ),
    ),
);

Then('ligt de melding zonder consulent bij {string}', (team: string) =>
  actorCalled(TESTBEHEER).attemptsTo(Ensure.that(LigtZonderConsulentBij(meldingVan(inwoner()), team), isTrue())),
);

Then('is de melding aan niemand toegewezen', () =>
  actorCalled(TESTBEHEER).attemptsTo(Ensure.that(IsDeMeldingToegewezen(inwoner()), isFalse())),
);

Then('ziet {string} de melding in de teamwerkvoorraad', (teamleider: string) =>
  actorCalled(teamleider).attemptsTo(
    BekijkDeTeamwerkvoorraad(),
    Ensure.that(MeldingenInDeWerkvoorraad(), contain(meldingVan(inwoner()))),
  ),
);

Then('ziet {string} dat de melding door de wijk bij het team ligt', (teamleider: string) =>
  actorCalled(teamleider).attemptsTo(Ensure.that(LigtDoorDeWijkBijHetTeam(meldingVan(inwoner())), isTrue())),
);

// --- Weigeren (ADR-0003, ADR-0012, ADR-0026) ---

When('{string} probeert de melding van {string} te bekijken', (naam: string, eigenaar: string) => {
  laatste.consulent = naam;
  laatste.inwoner = eigenaar;
  laatste.poging = 'portaal';
  return actorCalled(naam).attemptsTo(ProbeerDeMeldingTeBekijkenVan(eigenaar));
});

/** Een inwoner die een melding bekijkt die niet de zijne is: 404 met een auditregel (P3, P6). */
export const geweigerdInHetPortaal = (gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(
      AuditOverDeMeldingVan(gemeente, inwoner()),
      contain({ handeling: 'raadplegen geweigerd', doel: 'eigen zaak volgen', door: 'een ander' }),
    ),
  );

/** In de gemeente van de melding schreef alleen de cliënt of het systeem erover, niet degene die het probeerde. */
export const nietsInHetPortaal = (gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(HandelingenDoorEenAnderOverDeMeldingVan(gemeente, inwoner()), equals([])),
  );
