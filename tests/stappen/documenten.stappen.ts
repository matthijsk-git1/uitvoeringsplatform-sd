import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, contain, equals, isFalse, isTrue } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import {
  AantalDocumentenBij,
  AantalVoorDePoging,
  AuditOverHetDocument,
  BekijkDeDocumenten,
  DienEenPersoonlijkPlanIn,
  DocumentenInDeLijst,
  GeefHetDocumentVrij,
  HaalHetDocumentOp,
  HetDocumentInDeLijst,
  OntvangenPersoonlijkePlannen,
  OpgehaaldIsWatToegevoegdWerd,
  ProbeerDeDocumentenTeBekijken,
  ProbeerEenTekstbestandToeTeVoegen,
  ProbeerHetDocumentOpTeHalen,
  ProbeerHetDocumentVrijTeGeven,
  RedenVanDeWeigeringBijToevoegen,
  StaatInHetPortaal,
  VoegEenDocumentToe,
  documentId,
} from '../dsl/documenten.ts';
import { meldingVan } from '../dsl/portaal.ts';
import { AuditregelsOver, HeeftEenTijdstip, UitkomstVanDePoging } from '../dsl/werkvoorraad.ts';
import { bekend, laatste } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor documenten.feature (R-005, R-018, R-020; ADR-0030). Alleen de DSL; geen HTTP of database. "De melding"
// zonder naam is de melding van de inwoner uit de achtergrond; "de offerte" is de offerte bij die melding.

const cliënt = (): string => bekend(laatste.inwoner, 'cliënt van de melding');

// --- Toevoegen en vrijgeven ---

When(
  '{string} een offerte van een externe partij toevoegt aan de melding van {string}',
  (consulent: string, inwoner: string) => {
    laatste.consulent = consulent;
    return actorCalled(consulent).attemptsTo(VoegEenDocumentToe(inwoner, 'offerte', 'externe partij'));
  },
);

Given('{string} heeft een offerte toegevoegd aan de melding van {string}', (consulent: string, inwoner: string) =>
  actorCalled(consulent).attemptsTo(VoegEenDocumentToe(inwoner, 'offerte', 'externe partij')),
);

Given(
  '{string} heeft een offerte toegevoegd aan de melding van {string} en vrijgegeven',
  (consulent: string, inwoner: string) =>
    actorCalled(consulent).attemptsTo(
      VoegEenDocumentToe(inwoner, 'offerte', 'externe partij'),
      GeefHetDocumentVrij(inwoner, 'offerte'),
    ),
);

Given(
  '{string} heeft een offerte en een medisch advies toegevoegd aan de melding van {string}',
  (consulent: string, inwoner: string) =>
    actorCalled(consulent).attemptsTo(
      VoegEenDocumentToe(inwoner, 'offerte', 'externe partij'),
      VoegEenDocumentToe(inwoner, 'medisch advies', 'externe partij'),
    ),
);

Then('staat de offerte bij de documenten van de melding, niet zichtbaar voor de inwoner', () =>
  actorCalled(bekend(laatste.consulent, 'consulent')).attemptsTo(
    Ensure.that(HetDocumentInDeLijst(cliënt(), 'offerte'), equals({ soort: 'offerte', zichtbaarVoorDeInwoner: false })),
  ),
);

// R-018, GC-067: één auditregel `toevoegen` op het document.
Then(
  'staat in de audittrail van gemeente {string} dat {string} de offerte heeft toegevoegd, met doel {string} en tijdstip',
  (gemeente: string, consulent: string, doel: string) => {
    const document = documentId(cliënt(), 'offerte');
    return actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(
        AuditregelsOver(gemeente, consulent, document),
        contain({ melding: document, handeling: 'toevoegen', doel }),
      ),
      Ensure.that(HeeftEenTijdstip(consulent, document, 'toevoegen'), isTrue()),
    );
  },
);

Then('ziet {string} de offerte niet bij zijn/haar melding in het portaal', (naam: string) =>
  actorCalled(naam).attemptsTo(Ensure.that(StaatInHetPortaal(naam, 'offerte'), isFalse())),
);

Then('ziet {string} de offerte bij zijn/haar melding in het portaal', (naam: string) =>
  actorCalled(naam).attemptsTo(Ensure.that(StaatInHetPortaal(naam, 'offerte'), isTrue())),
);

Then('kan {string} de offerte niet ophalen', (naam: string) =>
  actorCalled(naam).attemptsTo(
    ProbeerHetDocumentOpTeHalen(naam, 'offerte'),
    Ensure.that(UitkomstVanDePoging(), equals('geweigerd')),
  ),
);

When('{string} de offerte vrijgeeft', (consulent: string) =>
  actorCalled(consulent).attemptsTo(GeefHetDocumentVrij(cliënt(), 'offerte')),
);

Then('haalt {string} de offerte op, met de inhoud die {string} toevoegde', (naam: string, consulent: string) =>
  actorCalled(naam).attemptsTo(
    HaalHetDocumentOp(naam, 'offerte'),
    Ensure.that(OpgehaaldIsWatToegevoegdWerd(naam, 'offerte', consulent), isTrue()),
  ),
);

When('{string} probeert de offerte bij de melding van {string} op te halen', (naam: string, inwoner: string) => {
  laatste.consulent = naam;
  laatste.inwoner = inwoner;
  laatste.melding = documentId(inwoner, 'offerte');
  laatste.poging = 'document';
  return actorCalled(naam).attemptsTo(ProbeerHetDocumentOpTeHalen(inwoner, 'offerte'));
});

When('{string} probeert de offerte nog eens vrij te geven', (consulent: string) => {
  laatste.consulent = consulent;
  laatste.melding = documentId(cliënt(), 'offerte');
  laatste.poging = 'vrijgeven';
  return actorCalled(consulent).attemptsTo(ProbeerHetDocumentVrijTeGeven(cliënt(), 'offerte'));
});

When(
  '{string} probeert een tekstbestand toe te voegen aan de melding van {string}',
  (consulent: string, inwoner: string) => {
    laatste.consulent = consulent;
    laatste.melding = meldingVan(inwoner);
    laatste.poging = 'toevoegen';
    return actorCalled(consulent).attemptsTo(ProbeerEenTekstbestandToeTeVoegen(inwoner));
  },
);

Then('wordt dat geweigerd, omdat alleen PDF, JPEG of PNG kan', () =>
  actorCalled(bekend(laatste.consulent, 'consulent')).attemptsTo(
    Ensure.that(RedenVanDeWeigeringBijToevoegen(), equals('geen PDF, JPEG of PNG')),
  ),
);

Then('is er geen document bijgekomen bij de melding van {string}', (inwoner: string) => {
  const consulent = bekend(laatste.consulent, 'consulent');
  return actorCalled(consulent).attemptsTo(Ensure.that(AantalDocumentenBij(inwoner), equals(AantalVoorDePoging())));
});

// --- Toegang en audit ---

When(
  '{string} probeert de documenten bij de melding van {string} te bekijken',
  (consulent: string, inwoner: string) => {
    laatste.consulent = consulent;
    laatste.melding = meldingVan(inwoner);
    laatste.poging = 'inzien';
    return actorCalled(consulent).attemptsTo(ProbeerDeDocumentenTeBekijken(inwoner));
  },
);

When('{string} de documenten bij de melding van {string} bekijkt', (consulent: string, inwoner: string) => {
  laatste.consulent = consulent;
  laatste.inwoner = inwoner;
  return actorCalled(consulent).attemptsTo(BekijkDeDocumenten(inwoner));
});

Then('ziet zij/hij de offerte en het medisch advies', () =>
  actorCalled(bekend(laatste.consulent, 'consulent')).attemptsTo(
    Ensure.that(DocumentenInDeLijst(cliënt()), contain({ soort: 'offerte', herkomst: 'externe partij' })),
    Ensure.that(DocumentenInDeLijst(cliënt()), contain({ soort: 'medisch advies', herkomst: 'externe partij' })),
  ),
);

// R-018: de lijst schrijft per document een regel `raadplegen`.
Then(
  'staat in de audittrail van gemeente {string} voor beide documenten dat {string} het heeft geraadpleegd, met doel {string}',
  (gemeente: string, consulent: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      ...(['offerte', 'medisch advies'] as const).map((soort) => {
        const document = documentId(cliënt(), soort);
        return Ensure.that(
          AuditregelsOver(gemeente, consulent, document),
          contain({ melding: document, handeling: 'raadplegen', doel }),
        );
      }),
    ),
);

// --- Het persoonlijk plan (R-020) ---

When('{string} een persoonlijk plan indient bij zijn/haar melding', (naam: string) =>
  actorCalled(naam).attemptsTo(DienEenPersoonlijkPlanIn()),
);

// De melding is van dit scenario; elk persoonlijk plan erbij is dus dat van zojuist.
Then('staat bij de documenten van de melding een persoonlijk plan van de inwoner', () =>
  actorCalled(bekend(laatste.toegewezenAan, 'consulent van de melding')).attemptsTo(
    Ensure.that(DocumentenInDeLijst(cliënt()), contain({ soort: 'persoonlijk plan', herkomst: 'inwoner' })),
  ),
);

Then('ziet {string} dat zijn/haar persoonlijk plan is ontvangen', (naam: string) =>
  actorCalled(naam).attemptsTo(Ensure.that(OntvangenPersoonlijkePlannen(), equals(1))),
);

// --- De audit van een weigering in het portaal ---

/** R-018, GC-068: wie niet de cliënt is, krijgt een weigering met een regel op het document. */
export const documentGeweigerdInHetPortaal = (gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(
      AuditOverHetDocument(gemeente, cliënt(), bekend(laatste.melding, 'document')),
      contain({ handeling: 'raadplegen geweigerd', doel: 'eigen zaak volgen', door: 'een ander' }),
    ),
  );
