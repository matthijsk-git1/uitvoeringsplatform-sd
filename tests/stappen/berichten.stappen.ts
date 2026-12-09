import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, contain, equals, includes, isFalse, isGreaterThan, isTrue, not } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import {
  AFGEMELD_MET_EIGEN_ADRES,
  AuditNoemtHetAdres,
  AuditOverDeKeuze,
  HetGeopendeBericht,
  HulpvraagVanDeMelding,
  KennisgeverOverDeOntvangstbevestiging,
  KeuzeVoorDeKennisgevingInHetPortaal,
  KiesVoorDeKennisgeving,
  MailsAanHetEigenAdres,
  MerkDeAudittrailVoorDeKeuze,
  OP_EIGEN_ADRES,
  OntvangstbevestigingVan,
  OpenDeOntvangstbevestiging,
  ProbeerHetBerichtTeOpenen,
  ProbeerVoorDeKennisgevingTeKiezen,
  TekstVanHetBericht,
  UitersteDatumInHetBericht,
  ZONDER_ADRES,
} from '../dsl/berichten.ts';
import { AuditOverHetDocument } from '../dsl/documenten.ts';
import { meldingVan, onderzoekUiterlijkVan } from '../dsl/portaal.ts';
import { achtergrond, bekend, laatste } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor berichten-en-kennisgeving.feature (R-005, R-008, R-021; ADR-0031). De achtergrond, melden en "staat de
// ontvangstbevestiging bij de berichten" staan in melden.stappen.ts en verslag.stappen.ts, "wordt dat geweigerd" en
// "staat de geweigerde poging" in werkvoorraad.stappen.ts. Alleen de DSL; geen HTTP, browser of mail.

const DOEL = 'eigen zaak volgen';
const gemeenteVan = (inwoner: string): string => {
  const gevonden = achtergrond.inwoners.find((i) => i.naam === inwoner);
  if (!gevonden) throw new Error(`De achtergrond noemt de gemeente van ${inwoner} niet`);
  return gevonden.gemeente;
};

// --- De berichten (R-021) ---

When(/^"([^"]+)" de ontvangstbevestiging bij (?:zijn|haar) berichten opent$/, (naam: string) => {
  laatste.inwoner = naam;
  return actorCalled(naam).attemptsTo(OpenDeOntvangstbevestiging());
});

Then('noemt het bericht dezelfde uiterste datum van het onderzoek als de ontvangstbevestiging na het melden', () => {
  const naam = bekend(laatste.inwoner, 'inwoner');
  return actorCalled(naam).attemptsTo(Ensure.that(UitersteDatumInHetBericht(), equals(onderzoekUiterlijkVan(naam))));
});

// Een momentopname zonder de hulpvraag (R-021).
Then('staat de hulpvraag niet in het bericht', async () => {
  const naam = bekend(laatste.inwoner, 'inwoner');
  const hulpvraag = await actorCalled(TESTBEHEER).answer(HulpvraagVanDeMelding(gemeenteVan(naam), naam));
  if (!hulpvraag) throw new Error(`De melding van ${naam} heeft geen hulpvraag om naar te zoeken`);
  return actorCalled(naam).attemptsTo(Ensure.that(TekstVanHetBericht(), not(includes(hulpvraag))));
});

Then(
  'staat in de audittrail van gemeente {string} dat {string} het bericht heeft geraadpleegd, met doel {string} en tijdstip',
  async (gemeente: string, naam: string, doel: string) => {
    const bericht = await actorCalled(naam).answer(HetGeopendeBericht());
    return actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(
        AuditOverHetDocument(gemeente, naam, bericht),
        contain({ handeling: 'raadplegen', doel, door: 'de cliënt' }),
      ),
    );
  },
);

// Het bericht van een ander bij zijn ID; de weigering staat op dat bericht, zoals bij een document van een ander.
When('{string} probeert de ontvangstbevestiging van {string} te openen', async (naam: string, eigenaar: string) => {
  const bericht = await actorCalled(TESTBEHEER).answer(OntvangstbevestigingVan(gemeenteVan(eigenaar), eigenaar));
  laatste.consulent = naam;
  laatste.inwoner = eigenaar;
  laatste.melding = bericht;
  laatste.poging = 'bericht';
  return actorCalled(naam).attemptsTo(ProbeerHetBerichtTeOpenen(bericht));
});

// --- De keuze voor de e-mail (R-021, Awb 2:10 lid 1) ---

const kies = (naam: string, keuze: typeof OP_EIGEN_ADRES) => {
  laatste.inwoner = naam;
  return actorCalled(TESTBEHEER)
    .attemptsTo(MerkDeAudittrailVoorDeKeuze(gemeenteVan(naam)))
    .then(() => actorCalled(naam).attemptsTo(KiesVoorDeKennisgeving(keuze)));
};

When('{string} een e-mail wil als er een bericht klaarstaat, op een eigen adres', (naam: string) =>
  kies(naam, OP_EIGEN_ADRES),
);
Given('{string} krijgt een e-mail op een eigen adres als er een bericht klaarstaat', (naam: string) =>
  kies(naam, OP_EIGEN_ADRES),
);
Given('{string} heeft zich afgemeld voor de e-mail, met een eigen adres', (naam: string) =>
  kies(naam, AFGEMELD_MET_EIGEN_ADRES),
);

When('{string} probeert een e-mail te vragen als er een bericht klaarstaat, zonder adres', async (naam: string) => {
  laatste.consulent = naam;
  laatste.inwoner = naam;
  laatste.poging = 'kennisgeving';
  await actorCalled(TESTBEHEER).attemptsTo(MerkDeAudittrailVoorDeKeuze(gemeenteVan(naam)));
  return actorCalled(naam).attemptsTo(ProbeerVoorDeKennisgevingTeKiezen(ZONDER_ADRES));
});

Then(
  /^ziet "([^"]+)" dat (?:hij|zij) (?:op dat adres|nog steeds op (?:zijn|haar) eigen adres) een e-mail krijgt als er een bericht klaarstaat$/,
  (naam: string) =>
    actorCalled(naam).attemptsTo(Ensure.that(KeuzeVoorDeKennisgevingInHetPortaal(), equals(OP_EIGEN_ADRES))),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} de kennisgeving heeft ingesteld, met doel {string} en tijdstip',
  (_gemeente: string, naam: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(AuditOverDeKeuze(naam), contain({ handeling: 'kennisgeving instellen', doel, metTijdstip: true })),
    ),
);

// Het adres komt nooit in de audit (R-021): niet in een regel van na het merkteken, van wie dan ook. De gemeente is die
// van het merkteken (de gemeente van de inwoner).
Then('staat dat adres niet in de audittrail van gemeente {string}', (_gemeente: string) =>
  actorCalled(TESTBEHEER).attemptsTo(Ensure.that(AuditNoemtHetAdres(bekend(laatste.inwoner, 'inwoner')), isFalse())),
);

/** De geweigerde keuze staat als `kennisgeving instellen geweigerd` op de keuze van de inwoner (R-021). */
export const kennisgevingGeweigerdInDeAudit = () =>
  actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(
      AuditOverDeKeuze(bekend(laatste.inwoner, 'inwoner')),
      contain({ handeling: 'kennisgeving instellen geweigerd', doel: DOEL, metTijdstip: true }),
    ),
  );

// --- De kennisgeving (R-021, R-VB1; ADR-0031): de kennisgever draait naast de API-run (scripts/ci/test-omgeving.sh) ---

Then(
  /^staat in de audittrail van gemeente "([^"]+)" dat het systeem (?:een|de) kennisgeving van de ontvangstbevestiging (heeft gestuurd|niet heeft gestuurd), met doel "([^"]+)"$/,
  (gemeente: string, wat: string, doel: string) => {
    const naam = bekend(laatste.inwoner, 'inwoner');
    const handeling = wat === 'heeft gestuurd' ? 'kennisgeving sturen' : 'kennisgeving niet sturen';
    return actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(KennisgeverOverDeOntvangstbevestiging(gemeente, naam), contain({ handeling, doel })),
    );
  },
);

Then(
  'krijgt {string} op dat adres een e-mail dat er een bericht klaarstaat bij gemeente {string}',
  async (naam: string, gemeente: string) => {
    const mails = await actorCalled(TESTBEHEER).answer(MailsAanHetEigenAdres(naam));
    return actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(mails.length, isGreaterThan(0)),
      Ensure.that(
        mails.every((m) => `${m.onderwerp}\n${m.tekst}`.includes(gemeente)),
        isTrue(),
      ),
    );
  },
);

// Niets over de zaak (R-021): niet de melding en niet de hulpvraag.
Then('staat in die e-mail niets over de melding', async () => {
  const naam = bekend(laatste.inwoner, 'inwoner');
  const mails = await actorCalled(TESTBEHEER).answer(MailsAanHetEigenAdres(naam));
  const hulpvraag = await actorCalled(TESTBEHEER).answer(HulpvraagVanDeMelding(gemeenteVan(naam), naam));
  const kenmerken = [meldingVan(naam), ...(hulpvraag ? [hulpvraag] : [])];
  return actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(mails.length, isGreaterThan(0)),
    Ensure.that(
      mails.some((m) => kenmerken.some((k) => `${m.onderwerp}\n${m.tekst}`.includes(k))),
      isFalse(),
    ),
  );
});

Then('krijgt {string} op dat adres geen e-mail', (naam: string) =>
  actorCalled(TESTBEHEER).attemptsTo(Ensure.that(MailsAanHetEigenAdres(naam), equals([]))),
);
