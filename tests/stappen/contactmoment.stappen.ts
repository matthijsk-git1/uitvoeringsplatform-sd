import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, contain, equals, isFalse, isTrue, not } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import {
  AuditOverHetContactmoment,
  DagVanHetContactmoment,
  DeGeregistreerdeMelding,
  HangtHetContactmomentAan,
  HetVastgelegdeContactmoment,
  HetVerwachteContactmoment,
  IsCliëntVanDeGeregistreerdeMelding,
  KentDeGemeenteDeOnbekende,
  LegEenContactmomentVast,
  MeldingenBijHetContactmoment,
  MeldingsdatumNaHetRegistreren,
  MeldingsdatumVolgensDeGemeente,
  MerkDeAudittrail,
  NieuweAuditregelsVan,
  NoemtEenNieuweAuditregelHetBsn,
  NoemtHetContactmomentWie,
  ProbeerEenContactmomentVastTeLeggen,
  ProbeerHetContactmomentAlsMeldingTeRegistreren,
  RegistreerHetContactmomentAlsMelding,
  contactmomentId,
  geregistreerdeMelding,
} from '../dsl/contactmoment.ts';
import type { Contactkanaal } from '../dsl/poorten.ts';
import {
  AuditregelsOver,
  BekijkDeWerkvoorraad,
  HeeftEenTijdstip,
  MeldingenInDeWerkvoorraad,
} from '../dsl/werkvoorraad.ts';
import { bekend, laatste } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor contactmoment.feature (R-005, R-019, R-VB2; ADR-0032). Alleen de DSL; geen HTTP of database, en geen
// BSN. "Het contactmoment" is het contactmoment dat in het scenario is vastgelegd.

/** Hoe de vraag binnenkwam, zoals de specificatie het zegt. */
const KANAAL: Readonly<Record<string, Contactkanaal>> = {
  'per telefoon': 'telefoon',
  'aan de balie': 'balie',
  'per e-mail': 'e-mail',
};
const BINNENGEKOMEN = `(${Object.keys(KANAAL).join('|')})`;
const kanaal = (hoe: string): Contactkanaal => {
  const gevonden = KANAAL[hoe];
  if (!gevonden) throw new Error(`De specificatie noemt een onbekend kanaal: ${hoe}`);
  return gevonden;
};

/** Waar de specificatie geen kanaal noemt (data-builder). */
const STANDAARDKANAAL: Contactkanaal = 'telefoon';

// --- Vastleggen ---

When(
  new RegExp(
    `^"([^"]+)" een anoniem contactmoment vastlegt over een algemene voorziening, binnengekomen ${BINNENGEKOMEN}$`,
  ),
  (consulent: string, hoe: string) => {
    laatste.consulent = consulent;
    return actorCalled(consulent).attemptsTo(LegEenContactmomentVast(kanaal(hoe), 'niemand'));
  },
);

When(
  new RegExp(
    `^"([^"]+)" een contactmoment vastlegt over een algemene voorziening bij "([^"]+)", binnengekomen ${BINNENGEKOMEN}$`,
  ),
  (consulent: string, inwoner: string, hoe: string) => {
    laatste.consulent = consulent;
    return actorCalled(consulent).attemptsTo(LegEenContactmomentVast(kanaal(hoe), { inwoner }));
  },
);

Given('{string} heeft een contactmoment vastgelegd bij {string}', (consulent: string, inwoner: string) =>
  actorCalled(consulent).attemptsTo(LegEenContactmomentVast(STANDAARDKANAAL, { inwoner })),
);

Given('{string} heeft een anoniem contactmoment vastgelegd', (consulent: string) =>
  actorCalled(consulent).attemptsTo(LegEenContactmomentVast(STANDAARDKANAAL, 'niemand')),
);

// GC-033: wat de consulent terugkrijgt, en wat er in de database van de gemeente staat.
Then('is het contactmoment vastgelegd, aan geen inwoner', () =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(HetVastgelegdeContactmoment(), equals(HetVerwachteContactmoment(false))),
    Ensure.that(HangtHetContactmomentAan(null), isTrue()),
  ),
);

// ADR-0032 (CM1, CM5): het antwoord zegt alleen dat het aan een inwoner hangt. Dat het de inwoner uit het scenario is,
// leest Testbeheer in de database.
Then('is het contactmoment vastgelegd aan een inwoner, zonder te noemen wie', () =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(HetVastgelegdeContactmoment(), equals(HetVerwachteContactmoment(true))),
    Ensure.that(NoemtHetContactmomentWie(), isFalse()),
    Ensure.that(HangtHetContactmomentAan(bekend(laatste.inwoner, 'inwoner')), isTrue()),
  ),
);

Then('is er geen melding voor het contactmoment', () =>
  actorCalled(TESTBEHEER).attemptsTo(Ensure.that(MeldingenBijHetContactmoment(), equals([]))),
);

// Een contactmoment is geen melding (R-019): er staat niets met dit ID in de werkvoorraad. Dat er ook geen melding bij
// hoort, toetst de stap hierboven.
Then('staat het contactmoment niet in de werkvoorraad van {string}', (consulent: string) =>
  actorCalled(consulent).attemptsTo(
    BekijkDeWerkvoorraad(),
    Ensure.that(MeldingenInDeWerkvoorraad(), not(contain(contactmomentId()))),
  ),
);

// R-005, B1.2: anoniem zijn er geen persoonsgegevens, dus geen regel, van niemand.
Then('staat er niets over het contactmoment in de audittrail van gemeente {string}', (gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(Ensure.that(AuditOverHetContactmoment(gemeente), equals([]))),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} het contactmoment heeft vastgelegd, met doel {string} en tijdstip',
  (gemeente: string, consulent: string, doel: string) => {
    const contactmoment = contactmomentId();
    return actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(
        AuditregelsOver(gemeente, consulent, contactmoment),
        contain({ melding: contactmoment, handeling: 'contactmoment vastleggen', doel }),
      ),
      Ensure.that(HeeftEenTijdstip(consulent, contactmoment, 'contactmoment vastleggen'), isTrue()),
    );
  },
);

// --- Een BSN dat de gemeente niet kent (het orakel, CM1) ---

// De weigering geeft geen ID terug. Testbeheer merkt daarom de audittrail vlak voor de poging: de regel van de
// weigering is wat er daarna van deze consulent bij komt (LES-0011). Vooraf: de gemeente kent de persoon echt niet.
When(
  '{string} probeert een contactmoment vast te leggen bij een BSN dat gemeente {string} niet kent',
  async (consulent: string, gemeente: string) => {
    laatste.consulent = consulent;
    await actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(KentDeGemeenteDeOnbekende(gemeente), isFalse()),
      MerkDeAudittrail(gemeente),
    );
    await actorCalled(consulent).attemptsTo(ProbeerEenContactmomentVastTeLeggen(STANDAARDKANAAL, 'een onbekende'));
  },
);

// R-019: bij een onbekend BSN komt er geen nieuwe persoon.
Then('kent gemeente {string} die persoon daarna nog steeds niet', (gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(Ensure.that(KentDeGemeenteDeOnbekende(gemeente), isFalse())),
);

Then('staat de geweigerde poging in de audittrail van gemeente {string}, zonder het BSN', (gemeente: string) => {
  const consulent = bekend(laatste.consulent, 'consulent');
  return actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(
      NieuweAuditregelsVan(gemeente, consulent),
      contain({ handeling: 'contactmoment vastleggen geweigerd', doel: 'contact vastleggen' }),
    ),
    Ensure.that(NoemtEenNieuweAuditregelHetBsn(gemeente, consulent), isFalse()),
  );
});

// --- Registreren als melding (GC-034) ---

When('{string} het contactmoment als melding registreert', (consulent: string) => {
  laatste.consulent = consulent;
  return actorCalled(consulent).attemptsTo(RegistreerHetContactmomentAlsMelding());
});

Given('{string} heeft het contactmoment als melding geregistreerd', (consulent: string) =>
  actorCalled(consulent).attemptsTo(RegistreerHetContactmomentAlsMelding()),
);

// "Nog eens" na een registratie, of bij een anoniem contactmoment: de weigering staat op het contactmoment.
When(/^"([^"]+)" probeert het contactmoment (?:nog eens )?als melding te registreren$/, (consulent: string) => {
  laatste.consulent = consulent;
  laatste.melding = contactmomentId();
  laatste.poging = 'registreren';
  return actorCalled(consulent).attemptsTo(ProbeerHetContactmomentAlsMeldingTeRegistreren());
});

// De melding die de consulent terugkreeg, is de melding bij het contactmoment, en de inwoner is haar cliënt (R-006).
Then('is er een melding met {string} als cliënt', (inwoner: string) =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(MeldingenBijHetContactmoment(), equals(DeGeregistreerdeMelding())),
    Ensure.that(IsCliëntVanDeGeregistreerdeMelding(inwoner), isTrue()),
  ),
);

// Besluit B4: in de database van de gemeente, en zoals de consulent het terugkrijgt.
Then('is de meldingsdatum van die melding de dag van het contactmoment', () =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(MeldingsdatumVolgensDeGemeente(), equals(DagVanHetContactmoment())),
    Ensure.that(MeldingsdatumNaHetRegistreren(), equals(DagVanHetContactmoment())),
  ),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} de melding heeft geregistreerd, met doel {string} en tijdstip',
  (gemeente: string, consulent: string, doel: string) => {
    const melding = geregistreerdeMelding();
    return actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(
        AuditregelsOver(gemeente, consulent, melding),
        contain({ melding, handeling: 'registreren als melding', doel }),
      ),
      Ensure.that(HeeftEenTijdstip(consulent, melding, 'registreren als melding'), isTrue()),
    );
  },
);

// CM7: de melding van de eerste registratie, en geen tweede.
Then('is er nog steeds één melding voor het contactmoment', () =>
  actorCalled(TESTBEHEER).attemptsTo(Ensure.that(MeldingenBijHetContactmoment(), equals(DeGeregistreerdeMelding()))),
);

// --- Wie ---

When('{string} probeert een anoniem contactmoment vast te leggen', (medewerker: string) => {
  laatste.consulent = medewerker;
  return actorCalled(medewerker).attemptsTo(ProbeerEenContactmomentVastTeLeggen(STANDAARDKANAAL, 'niemand'));
});
