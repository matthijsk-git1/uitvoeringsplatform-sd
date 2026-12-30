import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, contain, equals, includes, isFalse, isTrue, not } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import {
  AuditOverDeZaak,
  DeUitzonderingVan,
  GeefAkkoordOpHetVernietigenVan,
  GelezenBewaartermijn,
  HetVernietigen,
  IdVanMedewerker,
  KiesEenAndereEinddatum,
  LeesDeBewaartermijnBijDeZaakVan,
  LegEenZaakUitHetVerledenVast,
  OpDeVernietigingslijst,
  ProbeerDeVernietigingslijstTeBekijken,
  ProbeerUitTeZonderenZonderReden,
  RestVanDeZaak,
  StaatOpDeVernietigingslijst,
  VerklaringVanVernietiging,
  VoegEenOfferteToeAanDeZaak,
  VoerHetVernietigenUit,
  ZonderUitTotEnMet,
  ZonderUitVanVernietigen,
  jarenLater,
  laatsteWijzigingVan,
  nummerVan,
} from '../dsl/archief.ts';
import { BewaringVanHetDocument } from '../dsl/documenten.ts';
import { vandaag } from '../dsl/raadplegingen.ts';
import { BekijkDeZaak, BewaringInDeZaak } from '../dsl/zaak.ts';
import { bekend, laatste } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor bewaren-en-vernietigen.feature (R-034 tot en met R-036; ADR-0040, ADR-0041). De achtergrond met
// gemeenten, inwoners, consulenten, teams en teamleiders staat in werkvoorraad-, melden-, teamwerkvoorraad- en
// aanvraag.stappen.ts; "de beschikking voor ... is bekendgemaakt" in aanvraag.stappen.ts; een melding bekijken in
// zaak.stappen.ts; de documenten in documenten.stappen.ts; "wordt dat geweigerd" in werkvoorraad.stappen.ts. Alleen
// de DSL; geen HTTP, browser of database.
//
// Een zaak uit het verleden heet zoals in de specificatie ("Z-1") en is een testgegeven via de database, met een
// synthetische cliënt zonder BSN. "Zij" of "hij" is wie het laatst een zaak of de documenten bekeek.

const TERMIJN_JAREN = 15;
const JAREN: Readonly<Record<string, number>> = { een: 1, veertien: 14, zestien: 16 };
const testbeheer = () => actorCalled(TESTBEHEER);
const kijker = () => actorCalled(bekend(laatste.consulent, 'wie de zaak bekeek'));

/** De bewaring van de bekeken zaak; een zaak zonder categorie is hier een fout van het scenario. */
const bewaring = () =>
  BewaringInDeZaak().as((b) => {
    if (b === null) throw new Error('De bekeken zaak heeft geen categorie');
    return b;
  });

// --- De achtergrond en de testgegevens ---

// De categorie staat in de database (migratie 0037): de testgemeenten krijgen haar bij het migreren. De stap zet
// niets; de scenario's toetsen het gedrag.
Given(
  'gemeente {string} bewaart een verstrekte Wmo-voorziening vijftien jaar, op grond van {string}',
  (gemeente: string, grondslag: string) => {
    if (gemeente === '' || grondslag === '') throw new Error('De stap noemt een gemeente en een grondslag');
  },
);

Given(
  /^een afgeronde zaak "([^"]+)" bij "([^"]+)" in "([^"]+)" met de laatste wijziging (een|veertien|zestien) jaar geleden$/,
  (zaak: string, consulent: string, team: string, jaren: string) =>
    testbeheer().attemptsTo(LegEenZaakUitHetVerledenVast(zaak, consulent, team, JAREN[jaren] ?? 0)),
);

Given(
  /^een afgeronde zaak "([^"]+)" van dezelfde persoon als "([^"]+)" bij "([^"]+)" in "([^"]+)" met de laatste wijziging (een|veertien|zestien) jaar geleden$/,
  (zaak: string, eerdere: string, consulent: string, team: string, jaren: string) =>
    testbeheer().attemptsTo(LegEenZaakUitHetVerledenVast(zaak, consulent, team, JAREN[jaren] ?? 0, eerdere)),
);

// --- Bewaren (R-034) ---

const bekijkZaak = (naam: string, zaak: string) => {
  laatste.consulent = naam;
  laatste.melding = zaak;
  return actorCalled(naam).attemptsTo(BekijkDeZaak(zaak));
};

When('{string} zaak {string} bekijkt', bekijkZaak);
Given('{string} heeft zaak {string} bekeken', bekijkZaak);

When('{string} een offerte toevoegt aan zaak {string}', (consulent: string, zaak: string) =>
  actorCalled(consulent).attemptsTo(VoegEenOfferteToeAanDeZaak(zaak)),
);

Then('ziet zij/hij de categorie {string} en de grondslag {string}', (categorie: string, grondslag: string) =>
  kijker().attemptsTo(
    Ensure.that(
      bewaring().as((b) => ({ categorie: b.categorie, grondslag: b.grondslag })),
      equals({ categorie, grondslag }),
    ),
  ),
);

Then('ziet zij/hij als laatste wijziging vandaag', () =>
  kijker().attemptsTo(
    Ensure.that(
      bewaring().as((b) => b.laatsteWijziging),
      equals(vandaag()),
    ),
  ),
);

Then('ziet zij/hij als laatste wijziging de dag waarop zaak {string} is afgehandeld', (zaak: string) =>
  kijker().attemptsTo(
    Ensure.that(
      bewaring().as((b) => b.laatsteWijziging),
      equals(laatsteWijzigingVan(zaak)),
    ),
  ),
);

Then('is de vroegste dag van vernietigen vijftien jaar na de laatste wijziging', () =>
  kijker().attemptsTo(
    Ensure.that(
      bewaring().as((b) => b.vroegsteDagVanVernietigen === jarenLater(b.laatsteWijziging, TERMIJN_JAREN)),
      isTrue(),
    ),
  ),
);

Then('ziet zij/hij dat de zaak geen categorie en geen vroegste dag van vernietigen heeft', () =>
  kijker().attemptsTo(Ensure.that(BewaringInDeZaak(), equals(null))),
);

const cliënt = (): string => bekend(laatste.inwoner, 'cliënt van de melding');

Then('ziet zij/hij bij de offerte de categorie {string}', (categorie: string) =>
  kijker().attemptsTo(
    Ensure.that(
      BewaringVanHetDocument(cliënt(), 'offerte').as((b) => b?.categorie ?? null),
      equals(categorie),
    ),
  ),
);

Then('ziet zij/hij bij de offerte als vroegste dag van vernietigen vandaag over vijftien jaar', () =>
  kijker().attemptsTo(
    Ensure.that(
      BewaringVanHetDocument(cliënt(), 'offerte').as((b) => b?.vroegsteDagVanVernietigen ?? null),
      equals(jarenLater(vandaag(), TERMIJN_JAREN)),
    ),
  ),
);

When('{string} bij zijn/haar zaak leest hoe lang de gemeente bewaart', (inwoner: string) => {
  laatste.inwoner = inwoner;
  return actorCalled(inwoner).attemptsTo(LeesDeBewaartermijnBijDeZaakVan(inwoner));
});

Then('leest hij/zij dat de gemeente de gegevens vijftien jaar bewaart, op grond van {string}', (grondslag: string) =>
  actorCalled(cliënt()).attemptsTo(
    Ensure.that(
      GelezenBewaartermijn().as((b) => (b === null ? null : { jaren: b.jaren, grondslag: b.grondslag })),
      equals({ jaren: TERMIJN_JAREN, grondslag }),
    ),
  ),
);

Then('leest hij/zij geen datum van vernietigen', () =>
  actorCalled(cliënt()).attemptsTo(
    Ensure.that(
      GelezenBewaartermijn().as((b) => b?.noemtEenDatum ?? null),
      equals(false),
    ),
  ),
);

// --- De lijst en de controle (R-035) ---

When('{string} de vernietigingslijst probeert te bekijken', (naam: string) => {
  laatste.consulent = naam;
  return actorCalled(naam).attemptsTo(ProbeerDeVernietigingslijstTeBekijken());
});

Then(
  'staat zaak {string} op de vernietigingslijst van {string}, met de categorie {string}, de grondslag {string}, de laatste wijziging en de vroegste dag van vernietigen',
  (zaak: string, teamleider: string, categorie: string, grondslag: string) =>
    actorCalled(teamleider).attemptsTo(
      Ensure.that(
        OpDeVernietigingslijst(zaak).as((z) =>
          z === undefined
            ? null
            : {
                categorie: z.categorie,
                grondslag: z.grondslag,
                laatsteWijziging: z.laatsteWijziging,
                vroegsteDagVanVernietigen: z.vroegsteDagVanVernietigen,
              },
        ),
        equals({
          categorie,
          grondslag,
          laatsteWijziging: laatsteWijzigingVan(zaak),
          vroegsteDagVanVernietigen: jarenLater(laatsteWijzigingVan(zaak), TERMIJN_JAREN),
        }),
      ),
    ),
);

// De synthetische cliënt heet "Synthetisch" en de hulpvraag begint met "Synthetisch:"; verder staat dat woord nergens.
Then(
  'staat er bij zaak {string} op de vernietigingslijst van {string} geen hulpvraag en geen naam van de cliënt',
  (zaak: string, teamleider: string) =>
    actorCalled(teamleider).attemptsTo(
      Ensure.that(
        OpDeVernietigingslijst(zaak).as((z) => {
          if (z === undefined) throw new Error(`${zaak} staat niet op de vernietigingslijst`);
          return z.tekst;
        }),
        not(includes('Synthetisch')),
      ),
    ),
);

Then(
  'staat zaak {string} op de vernietigingslijst van {string} met de stand {string}',
  (zaak: string, teamleider: string, stand: string) =>
    actorCalled(teamleider).attemptsTo(
      Ensure.that(
        OpDeVernietigingslijst(zaak).as((z) => z?.stand ?? null),
        equals(stand),
      ),
    ),
);

Then('staat zaak {string} niet (meer )op de vernietigingslijst van {string}', (zaak: string, teamleider: string) =>
  actorCalled(teamleider).attemptsTo(Ensure.that(StaatOpDeVernietigingslijst(zaak), isFalse())),
);

const geefAkkoord = (teamleider: string, zaak: string) =>
  actorCalled(teamleider).attemptsTo(GeefAkkoordOpHetVernietigenVan(zaak));

When('{string} akkoord geeft op het vernietigen van zaak {string}', geefAkkoord);
Given('{string} heeft akkoord gegeven op het vernietigen van zaak {string}', geefAkkoord);

When('{string} probeert zaak {string} uit te zonderen zonder reden', (teamleider: string, zaak: string) => {
  laatste.consulent = teamleider;
  return actorCalled(teamleider).attemptsTo(ProbeerUitTeZonderenZonderReden(zaak));
});

When(
  '{string} zaak {string} uitzondert met een reden en een einddatum over een jaar',
  (teamleider: string, zaak: string) => actorCalled(teamleider).attemptsTo(ZonderUitVanVernietigen(zaak)),
);

When(
  '{string} zaak {string} uitzondert van vernietigen tot en met {string} met de reden {string}',
  (teamleider: string, zaak: string, totEnMet: string, reden: string) =>
    actorCalled(teamleider).attemptsTo(ZonderUitTotEnMet(zaak, { totEnMet, reden })),
);

When(
  '{string} voor de uitgezonderde zaak {string} {string} als einddatum kiest met de reden {string}',
  (teamleider: string, zaak: string, totEnMet: string, reden: string) =>
    actorCalled(teamleider).attemptsTo(KiesEenAndereEinddatum(zaak, { totEnMet, reden })),
);

Then(
  'staat zaak {string} bij {string} als uitgezonderd tot en met {string} met de reden {string}',
  (zaak: string, teamleider: string, totEnMet: string, reden: string) =>
    actorCalled(teamleider).attemptsTo(Ensure.that(DeUitzonderingVan(zaak), equals({ totEnMet, reden }))),
);

const auditBevat = (gemeente: string, zaak: string, regel: { handeling: string; doel: string; actortype: string }) =>
  testbeheer().attemptsTo(Ensure.that(AuditOverDeZaak(gemeente, zaak), contain(regel)));

Then(
  'staat in de audittrail van gemeente {string} dat een medewerker zaak {string} op de vernietigingslijst heeft geraadpleegd, met doel {string}',
  (gemeente: string, zaak: string, doel: string) =>
    auditBevat(gemeente, zaak, { handeling: 'raadplegen', doel, actortype: 'medewerker' }),
);

Then(
  'staat in de audittrail van gemeente {string} dat een medewerker akkoord heeft gegeven op het vernietigen van zaak {string}, met doel {string}',
  (gemeente: string, zaak: string, doel: string) =>
    auditBevat(gemeente, zaak, { handeling: 'akkoord op vernietigen', doel, actortype: 'medewerker' }),
);

// --- Vernietigen (R-036) ---

// Het commando krijgt de zaken uit het verleden van dit scenario mee (`--zaak`): zonder zou het elke zaak met akkoord
// in de gedeelde database vernietigen (LES-0011).
When('beheer het vernietigen uitvoert voor gemeente {string}', (gemeente: string) =>
  testbeheer().attemptsTo(
    VoerHetVernietigenUit(gemeente),
    Ensure.that(
      HetVernietigen().as((r) => r.status),
      equals(0),
    ),
  ),
);

Then('bestaat zaak {string} nog in gemeente {string}', (zaak: string, gemeente: string) =>
  testbeheer().attemptsTo(
    Ensure.that(
      RestVanDeZaak(gemeente, zaak),
      equals({ melding: true, aanvraag: true, beschikking: true, persoon: true }),
    ),
  ),
);

Then(
  'bestaan de melding, de aanvraag, de beschikking en de persoon van zaak {string} niet meer in gemeente {string}',
  (zaak: string, gemeente: string) =>
    testbeheer().attemptsTo(
      Ensure.that(
        RestVanDeZaak(gemeente, zaak),
        equals({ melding: false, aanvraag: false, beschikking: false, persoon: false }),
      ),
    ),
);

Then('bestaat de persoon van zaak {string} nog in gemeente {string}', (zaak: string, gemeente: string) =>
  testbeheer().attemptsTo(
    Ensure.that(
      RestVanDeZaak(gemeente, zaak).as((r) => ({ melding: r.melding, persoon: r.persoon })),
      equals({ melding: false, persoon: true }),
    ),
  ),
);

Then('noemt het commando bij zaak {string} de reden {string}', (zaak: string, reden: string) =>
  testbeheer().attemptsTo(
    Ensure.that(
      HetVernietigen().as((r) => r.uitvoer),
      includes(`geweigerd ${nummerVan(zaak)}: ${reden}`),
    ),
  ),
);

Then(
  'staat in de audittrail van gemeente {string} dat beheer het vernietigen van zaak {string} heeft geweigerd, met doel {string}',
  (gemeente: string, zaak: string, doel: string) =>
    auditBevat(gemeente, zaak, { handeling: 'vernietigen geweigerd', doel, actortype: 'beheer' }),
);

Then(
  'staat in de audittrail van gemeente {string} dat beheer zaak {string} heeft vernietigd, met doel {string}',
  (gemeente: string, zaak: string, doel: string) =>
    auditBevat(gemeente, zaak, { handeling: 'vernietigen', doel, actortype: 'beheer' }),
);

Then(
  'staan de auditregels van vóór het vernietigen van zaak {string} nog in de audittrail van gemeente {string}',
  (zaak: string, gemeente: string) =>
    testbeheer().attemptsTo(
      Ensure.that(
        AuditOverDeZaak(gemeente, zaak).as((regels) => regels.map((r) => r.handeling)),
        contain('melding indienen'),
      ),
      Ensure.that(
        AuditOverDeZaak(gemeente, zaak).as((regels) => regels.map((r) => r.handeling)),
        contain('vaststellen'),
      ),
      Ensure.that(
        AuditOverDeZaak(gemeente, zaak).as((regels) => regels.map((r) => r.handeling)),
        contain('akkoord op vernietigen'),
      ),
    ),
);

Then(
  'is er één verklaring van vernietiging voor zaak {string} in gemeente {string}, met de categorie {string} en het akkoord van {string}',
  async (zaak: string, gemeente: string, categorie: string, teamleider: string) => {
    const akkoordDoor = await testbeheer().answer(IdVanMedewerker(teamleider));
    await testbeheer().attemptsTo(
      Ensure.that(
        VerklaringVanVernietiging(gemeente, zaak).as((v) =>
          v === null ? null : { categorie: v.categorie, akkoordDoor: v.akkoordDoor },
        ),
        equals({ categorie, akkoordDoor }),
      ),
    );
  },
);

Then(
  'staat in de verklaring van zaak {string} in gemeente {string} geen hulpvraag en geen naam van de cliënt',
  (zaak: string, gemeente: string) =>
    testbeheer().attemptsTo(
      Ensure.that(
        VerklaringVanVernietiging(gemeente, zaak).as((v) => {
          if (v === null) throw new Error(`Er is geen verklaring van vernietiging voor ${zaak}`);
          return v.tekst;
        }),
        not(includes('Synthetisch')),
      ),
    ),
);
