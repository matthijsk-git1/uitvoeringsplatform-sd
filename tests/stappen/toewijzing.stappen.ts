import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, contain, equals, includes, isGreaterThan, isTrue, matches, not } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import { BiedDeConceptbeschikkingAan, KeurDeConceptbeschikkingGoed, MOTIVERING, aanvraagVan } from '../dsl/aanvraag.ts';
import { HerverdeelMelding } from '../dsl/herverdelen.ts';
import type { Ketengedrag } from '../dsl/poorten.ts';
import { MaakLidVanHetPortaalteam, meldingVan, meldingsdatumVan } from '../dsl/portaal.ts';
import {
  ErBijGekomen,
  HeeftElkeRegelAlleenDeVasteVelden,
  TekstDieDeInwonerKreeg,
  vandaag,
} from '../dsl/raadplegingen.ts';
import {
  AuditOverDeToewijzingVan,
  BereidEenToekenningVoorBuitenHetBerichtenverkeer,
  BerichtenVoorDeAanbieder,
  BsnVan,
  DeToewijzingVan,
  HetLaatsteBericht,
  InhoudVanHetBericht,
  LaatDeAanbieder,
  OnthoudDeToewijzingVan,
  ProbeerDeToewijzingOpnieuwTeVersturen,
  ProbeerNietViaHetBerichtenverkeerZonderReden,
  RedenVanDeGeweigerdeVoorbereiding,
  RetourtaakBijDeMeldingVan,
  RetourtakenBijDeMeldingVan,
  TOEGEKEND,
  ToewijzingsnummerVan,
  UitkomstVanOpnieuwVersturen,
  VerstrekkingenAanDeAanbieder,
  VerstuurDeToewijzingOpnieuw,
  WachtOpDeVerzender,
  ZetDeVerzendingTweeWekenTerug,
  onthoudenToewijzingVan,
} from '../dsl/toewijzing.ts';
import { AuditregelsOver } from '../dsl/werkvoorraad.ts';
import { TIJD_VOOR_BEKENDMAKEN, gemeenteVan, maakDeBeschikkingBekend } from './aanvraag.stappen.ts';
import { bekend, laatste } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor toewijzing-naar-aanbieder.feature (R-031 tot en met R-033; ADR-0038). De achtergrond, aanvragen,
// voorbereiden, toetsen, vaststellen en "de beschikking is bekendgemaakt" staan in aanvraag.stappen.ts; "bekijkt wie
// zijn gegevens zag" en "staat de geweigerde poging van ... in de audittrail" in raadplegingen.stappen.ts. Alleen de
// DSL; geen HTTP, browser of database. "De beschikking", "de toewijzing", "het bericht" en "de taak" zonder naam horen
// bij de melding van de inwoner van het scenario.
//
// De ketenverzender draait naast de specificaties. "De beschikking is bekendgemaakt" houdt het bericht in deze
// specificatie vast met een transportfout; de stappen hier zeggen daarna wat de aanbieder doet en wachten op de
// verzender (LES-0016: de wachttijd past binnen de time-out van een stap).

const cliënt = (): string => bekend(laatste.inwoner, 'inwoner van de aanvraag');
const consulent = (): string => bekend(laatste.toegewezenAan, 'consulent van de melding');
const gemeente = (): string => gemeenteVan(cliënt());
const testbeheer = () => actorCalled(TESTBEHEER);

/** Zegt wat de aanbieder doet, en wacht tot de verzender zover is. */
const laatDeAanbieder = (inwoner: string, gedrag: Ketengedrag, tot: Parameters<typeof WachtOpDeVerzender>[2]) =>
  testbeheer().attemptsTo(
    LaatDeAanbieder(gemeenteVan(inwoner), inwoner, gedrag),
    WachtOpDeVerzender(gemeenteVan(inwoner), inwoner, tot),
  );

// --- De achtergrond ---

// De aanbieder per gemeente en het product per voorziening staan in de database (migratie 0032): de testgemeenten
// krijgen ze bij het migreren. De stap zet niets; de scenario's toetsen het gedrag.
Given('gemeente {string} heeft één aanbieder voor {string}', (naam: string, voorziening: string) => {
  if (naam === '' || voorziening === '') throw new Error('De stap noemt een gemeente en een voorziening');
});

// --- De toewijzing (R-031) ---

Then('is er één toewijzing bij de beschikking, met één toewijzingsnummer', () =>
  testbeheer().attemptsTo(Ensure.that(ToewijzingsnummerVan(gemeente(), cliënt()), isGreaterThan(0))),
);

Then('gaat er één bericht {string} naar de aanbieder van gemeente {string}', (soort: string, naam: string) =>
  testbeheer().attemptsTo(
    WachtOpDeVerzender(naam, cliënt(), 'verzonden'),
    Ensure.that(
      BerichtenVoorDeAanbieder(naam, cliënt())
        .describedAs('de berichten')
        .as((b) => b.map((x) => x.soort)),
      equals([soort]),
    ),
    Ensure.that(VerstrekkingenAanDeAanbieder(naam, cliënt()), equals(1)),
  ),
);

Then(
  'staat in de audittrail van gemeente {string} dat het systeem de toewijzing heeft gemaakt, met doel {string}',
  (naam: string, doel: string) =>
    testbeheer().attemptsTo(
      Ensure.that(
        AuditOverDeToewijzingVan(naam, cliënt()),
        contain({ handeling: 'toewijzen', doel, door: 'het systeem' }),
      ),
    ),
);

Then(
  'staat in de audittrail van gemeente {string} dat het systeem gegevens van {string} aan de aanbieder heeft verstrekt, met doel {string}',
  (naam: string, inwoner: string, doel: string) =>
    testbeheer().attemptsTo(
      Ensure.that(
        AuditOverDeToewijzingVan(naam, inwoner),
        contain({ handeling: 'verstrekken aan aanbieder', doel, door: 'het systeem' }),
      ),
    ),
);

Then('is er geen toewijzing bij de beschikking', () =>
  testbeheer().attemptsTo(Ensure.that(DeToewijzingVan(gemeente(), cliënt()), equals(null))),
);

Then('is er geen bericht voor de aanbieder', () =>
  testbeheer().attemptsTo(Ensure.that(BerichtenVoorDeAanbieder(gemeente(), cliënt()), equals([]))),
);

Then('is er een toewijzing bij de beschikking zonder bericht voor de aanbieder', () =>
  testbeheer().attemptsTo(
    Ensure.that(ToewijzingsnummerVan(gemeente(), cliënt()), isGreaterThan(0)),
    Ensure.that(BerichtenVoorDeAanbieder(gemeente(), cliënt()), equals([])),
  ),
);

// Na "de beschikking is bekendgemaakt": de keten neemt het bericht nu aan. Als Gegeven en als Als.
Given('het bericht {string} voor {string} is verzonden', (_soort: string, inwoner: string) =>
  laatDeAanbieder(inwoner, 'goedkeuren', 'verzonden'),
);

const element = (naam: string, waarde = '[^<]+'): RegExp => new RegExp(`<(?:\\w+:)?${naam}>${waarde}</`);

Then(
  'bevat het bericht het BSN, de naam, de geboortedatum, het geslacht en het adres van {string}',
  async (inwoner: string) => {
    const bsn = await testbeheer().answer(BsnVan(inwoner));
    const inhoud = InhoudVanHetBericht(gemeenteVan(inwoner), inwoner);
    return testbeheer().attemptsTo(
      Ensure.that(inhoud, matches(element('Bsn', bsn))),
      Ensure.that(inhoud, matches(element('Achternaam'))),
      Ensure.that(inhoud, matches(/<(?:\w+:)?Geboortedatum>\s*<(?:\w+:)?Datum>\d{4}-\d{2}-\d{2}</)),
      Ensure.that(inhoud, matches(element('Geslacht'))),
      Ensure.that(inhoud, matches(element('Postcode'))),
      Ensure.that(inhoud, matches(element('Huisnummer'))),
    );
  },
);

Then('bevat het bericht het product, de ingangsdatum, de einddatum en de omvang uit de beschikking', () => {
  const inhoud = InhoudVanHetBericht(gemeente(), cliënt());
  return testbeheer().attemptsTo(
    Ensure.that(inhoud, matches(element('Code'))),
    Ensure.that(inhoud, matches(element('Ingangsdatum', TOEGEKEND.ingangsdatum))),
    Ensure.that(inhoud, matches(element('Einddatum', TOEGEKEND.einddatum))),
    Ensure.that(inhoud, matches(element('Volume', String(TOEGEKEND.volume)))),
  );
});

Then('bevat het bericht geen motivering, geen tekst uit het verslag en geen commentaar', () => {
  const inhoud = InhoudVanHetBericht(gemeente(), cliënt());
  return testbeheer().attemptsTo(
    Ensure.that(inhoud, not(includes(MOTIVERING))),
    Ensure.that(inhoud, not(includes('de uitkomst van het onderzoek'))),
    Ensure.that(inhoud, not(includes('Commentaar'))),
  );
});

// --- Niet via het berichtenverkeer (R-031, GC-160) ---

Given('{string} heeft een toekenning voorbereid met "niet via het berichtenverkeer" en een reden', (wie: string) =>
  actorCalled(wie).attemptsTo(BereidEenToekenningVoorBuitenHetBerichtenverkeer(cliënt())),
);

Given('de conceptbeschikking is aangeboden en goedgekeurd door {string}', async (toetser: string) => {
  await actorCalled(consulent()).attemptsTo(BiedDeConceptbeschikkingAan(cliënt()));
  await actorCalled(toetser).attemptsTo(KeurDeConceptbeschikkingGoed(cliënt()));
});

When(
  '{string} probeert een toekenning voor te bereiden met "niet via het berichtenverkeer" zonder reden',
  (wie: string) => {
    laatste.consulent = wie;
    return actorCalled(wie).attemptsTo(ProbeerNietViaHetBerichtenverkeerZonderReden(cliënt()));
  },
);

Then('wordt dat geweigerd omdat de reden voor "niet via het berichtenverkeer" ontbreekt', () =>
  actorCalled(bekend(laatste.consulent, 'wie het probeerde')).attemptsTo(
    Ensure.that(RedenVanDeGeweigerdeVoorbereiding(), equals('reden niet via het berichtenverkeer ontbreekt')),
  ),
);

// --- Wie zag mijn gegevens (R-024, GC-170) ---

Then(
  'ziet hij/zij bij zijn/haar melding van vandaag dat zijn/haar gegevens automatisch zijn verstrekt aan de aanbieder, met de naam van de aanbieder',
  async () => {
    const kijker = bekend(laatste.kijker, 'inwoner die keek');
    const toewijzing = await testbeheer().answer(DeToewijzingVan(gemeenteVan(kijker), kijker));
    if (toewijzing === null) throw new Error(`Geen toewijzing bij de beschikking voor ${kijker}`);
    return actorCalled(kijker).attemptsTo(
      Ensure.that(
        ErBijGekomen({
          datum: vandaag(),
          meldingsdatum: meldingsdatumVan(kijker),
          rol: 'automatisch',
          wat: 'verstrekt',
          aanbieder: toewijzing.aanbieder,
        }),
        equals(1),
      ),
    );
  },
);

// Het kenmerk van het bericht is een kort nummer uit een reeks, dat ook in een datum kan staan: de toets is daarom dat
// elke regel alleen de vaste velden heeft, en bij de verstrekking de aanbieder (R-024; ADR-0036).
Then('staat er geen medewerker, geen tijdstip en geen kenmerk van het bericht bij', () => {
  const kijker = bekend(laatste.kijker, 'inwoner die keek');
  return actorCalled(kijker).attemptsTo(
    ...['Fatima', 'Daan', 'Tara'].map((naam) => Ensure.that(TekstDieDeInwonerKreeg(), not(includes(naam)))),
    Ensure.that(TekstDieDeInwonerKreeg(), not(matches(/\b\d{1,2}:\d{2}\b/))),
    Ensure.that(TekstDieDeInwonerKreeg(), not(includes(aanvraagVan(kijker)))),
    Ensure.that(HeeftElkeRegelAlleenDeVasteVelden(), isTrue()),
  );
});

// --- Het retourbericht (R-032) ---

Given('de aanbieder keurt het bericht goed', () =>
  testbeheer().attemptsTo(
    OnthoudDeToewijzingVan(gemeente(), cliënt()),
    LaatDeAanbieder(gemeente(), cliënt(), 'goedkeuren'),
  ),
);

Given('de aanbieder keurt het bericht af', () =>
  testbeheer().attemptsTo(
    OnthoudDeToewijzingVan(gemeente(), cliënt()),
    LaatDeAanbieder(gemeente(), cliënt(), 'afkeuren'),
  ),
);

When('het retourbericht is verwerkt', () =>
  testbeheer().attemptsTo(WachtOpDeVerzender(gemeente(), cliënt(), 'retour verwerkt')),
);

Then('is het bericht {string} voor {string} goedgekeurd', (soort: string, inwoner: string) =>
  testbeheer().attemptsTo(
    Ensure.that(
      HetLaatsteBericht(gemeenteVan(inwoner), inwoner).as((b) => `${b.soort} ${b.retour ?? 'zonder retourbericht'}`),
      equals(`${soort} goedgekeurd`),
    ),
  ),
);

Then('heeft {string} geen taak "retourbericht" bij de melding van {string}', (wie: string, inwoner: string) =>
  actorCalled(wie).attemptsTo(Ensure.that(RetourtakenBijDeMeldingVan(inwoner), equals([]))),
);

const aanleidingen = (inwoner: string) =>
  RetourtakenBijDeMeldingVan(inwoner).as((taken) => taken.map((t) => t.aanleiding));

Then(
  'heeft {string} een open taak "retourbericht" bij de melding van {string}, met de aanleiding {string} en de retourcode',
  (wie: string, inwoner: string, aanleiding: string) =>
    actorCalled(wie).attemptsTo(
      Ensure.that(aanleidingen(inwoner), equals([aanleiding])),
      Ensure.that(
        RetourtakenBijDeMeldingVan(inwoner).as((taken) => taken.flatMap((t) => t.retourcodes).length),
        isGreaterThan(0),
      ),
    ),
);

Then(
  'heeft {string} een open taak "retourbericht" bij de melding van {string}, met de aanleiding {string}',
  (wie: string, inwoner: string, aanleiding: string) =>
    actorCalled(wie).attemptsTo(Ensure.that(aanleidingen(inwoner), equals([aanleiding]))),
);

// De taak noemt het BSN en de geslachtsnaam uit het bericht niet (R-032: niets van de cliënt).
Then('noemt de taak geen gegevens van {string}', async (inwoner: string) => {
  const bsn = await testbeheer().answer(BsnVan(inwoner));
  const inhoud = await testbeheer().answer(InhoudVanHetBericht(gemeenteVan(inwoner), inwoner));
  const geslachtsnaam = /<(?:\w+:)?Achternaam>([^<]+)</.exec(inhoud)?.[1];
  if (!geslachtsnaam) throw new Error('Het bericht noemt geen geslachtsnaam');
  const tekst = RetourtakenBijDeMeldingVan(inwoner).as((taken) => taken.map((t) => t.tekst).join('\n'));
  return actorCalled(consulent()).attemptsTo(
    Ensure.that(tekst, not(includes(bsn))),
    Ensure.that(tekst, not(includes(geslachtsnaam))),
  );
});

Then('houdt de toewijzing haar toewijzingsnummer', () =>
  testbeheer().attemptsTo(
    Ensure.that(ToewijzingsnummerVan(gemeente(), cliënt()), equals(onthoudenToewijzingVan(cliënt()).toewijzingsnummer)),
  ),
);

// De keten neemt het bericht aan en antwoordt niet; daarna is de verzending twee weken teruggezet (testgegeven).
Given(
  'het bericht {string} voor {string} is twee weken geleden verzonden en er kwam geen retourbericht',
  async (_soort: string, inwoner: string) => {
    await laatDeAanbieder(inwoner, 'geen antwoord', 'verzonden');
    await testbeheer().attemptsTo(ZetDeVerzendingTweeWekenTerug(gemeenteVan(inwoner), inwoner));
  },
);

When('de ketenverzender zijn ronde doet', () =>
  testbeheer().attemptsTo(WachtOpDeVerzender(gemeente(), cliënt(), 'een taak')),
);

// De hele weg tot en met de taak: de aanbieder keurt af, en de verzender maakt de taak (R-032).
Given(
  '{string} heeft een open taak "retourbericht" bij de melding van {string}, met de aanleiding "afgekeurd"',
  TIJD_VOOR_BEKENDMAKEN,
  async (wie: string, inwoner: string) => {
    await maakDeBeschikkingBekend(inwoner, 'afkeuren');
    if (consulent() !== wie) throw new Error(`De melding van ${inwoner} ligt bij ${consulent()}, niet bij ${wie}`);
    await testbeheer().attemptsTo(
      WachtOpDeVerzender(gemeenteVan(inwoner), inwoner, 'een taak'),
      OnthoudDeToewijzingVan(gemeenteVan(inwoner), inwoner),
    );
  },
);

// --- De taak volgt de consulent (R-010, GC-166) ---

// De teamleider en de nieuwe consulent horen bij het team van de portaalmeldingen (testgegeven; ruimOp haalt het weg).
When(
  'teamleider {string} de melding van {string} herverdeelt naar {string} met reden {string}',
  async (teamleider: string, inwoner: string, naar: string, reden: string) => {
    await testbeheer().attemptsTo(
      MaakLidVanHetPortaalteam(teamleider, 'teamleider'),
      MaakLidVanHetPortaalteam(naar, 'consulent'),
    );
    await actorCalled(teamleider).attemptsTo(HerverdeelMelding(meldingVan(inwoner), naar, reden));
    laatste.toegewezenAan = naar;
  },
);

Then('staat de taak "retourbericht" bij de taken van {string}', (wie: string) =>
  actorCalled(wie).attemptsTo(Ensure.that(aanleidingen(cliënt()), equals(['afgekeurd']))),
);

Then('staat ze niet meer bij de taken van {string}', (wie: string) =>
  actorCalled(wie).attemptsTo(Ensure.that(RetourtakenBijDeMeldingVan(cliënt()), equals([]))),
);

// --- Opnieuw versturen (R-033) ---

/** De taak bij de melding, van Testbeheer: wie de melding niet heeft, ziet de taak niet. */
async function retourtaak(inwoner: string): Promise<string> {
  const taak = await testbeheer().answer(RetourtaakBijDeMeldingVan(gemeenteVan(inwoner), inwoner));
  if (taak === null) throw new Error(`Geen taak retourbericht bij de melding van ${inwoner}`);
  return taak.id;
}

// Het nieuwe bericht blijft staan tot de verzender het aanbiedt; de keten houdt het vast, zodat de stappen erna het
// bericht zien zoals het klaarstaat en niet afhangen van wat de aanbieder er daarna mee doet.
When('{string} de toewijzing opnieuw verstuurt', async (wie: string) => {
  const inwoner = cliënt();
  await testbeheer().attemptsTo(LaatDeAanbieder(gemeenteVan(inwoner), inwoner, 'geen antwoord'));
  return actorCalled(wie).attemptsTo(VerstuurDeToewijzingOpnieuw(inwoner, await retourtaak(inwoner)));
});

Then(
  'staat er een nieuw bericht {string} voor de aanbieder klaar, met een ander kenmerk en hetzelfde toewijzingsnummer',
  (soort: string) => {
    const eerder = onthoudenToewijzingVan(cliënt());
    const eersteKenmerk = eerder.berichten.at(-1)?.kenmerk;
    return testbeheer().attemptsTo(
      Ensure.that(ToewijzingsnummerVan(gemeente(), cliënt()), equals(eerder.toewijzingsnummer)),
      Ensure.that(
        BerichtenVoorDeAanbieder(gemeente(), cliënt()).as((b) => b.map((x) => x.aanleiding)),
        equals(['bekendmaking', 'opnieuw versturen']),
      ),
      Ensure.that(
        HetLaatsteBericht(gemeente(), cliënt()).as((b) => b.soort),
        equals(soort),
      ),
      Ensure.that(
        HetLaatsteBericht(gemeente(), cliënt()).as((b) => b.kenmerk),
        not(equals(eersteKenmerk ?? '')),
      ),
    );
  },
);

Then('is de taak "retourbericht" afgehandeld', () =>
  testbeheer().attemptsTo(
    Ensure.that(
      RetourtaakBijDeMeldingVan(gemeente(), cliënt()).as((taak) => taak?.status ?? 'geen taak'),
      equals('afgehandeld'),
    ),
  ),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} de toewijzing opnieuw heeft verstuurd',
  (naam: string, wie: string) =>
    testbeheer().attemptsTo(
      Ensure.that(
        AuditOverDeToewijzingVan(naam, cliënt()),
        contain({ handeling: 'opnieuw versturen', doel: 'besluit voorbereiden', door: wie }),
      ),
    ),
);

// Na "de beschikking is bekendgemaakt" houdt de keten het bericht vast met een transportfout.
Given('de eerste poging om het bericht te versturen mislukte door een transportfout', () =>
  testbeheer().attemptsTo(
    WachtOpDeVerzender(gemeente(), cliënt(), 'een transportfout'),
    OnthoudDeToewijzingVan(gemeente(), cliënt()),
  ),
);

When('de ketenverzender zijn volgende ronde doet', () => laatDeAanbieder(cliënt(), 'goedkeuren', 'verzonden'));

Then('is hetzelfde bericht verzonden, met hetzelfde kenmerk', () =>
  testbeheer().attemptsTo(
    Ensure.that(
      BerichtenVoorDeAanbieder(gemeente(), cliënt()).as((b) => b.map((x) => x.kenmerk)),
      equals(onthoudenToewijzingVan(cliënt()).berichten.map((x) => x.kenmerk)),
    ),
    Ensure.that(
      HetLaatsteBericht(gemeente(), cliënt()).as((b) => b.pogingen.filter((p) => p === 'aangenomen').length),
      equals(1),
    ),
  ),
);

Then('is er één verstrekking aan de aanbieder in de audittrail van gemeente {string}, niet twee', (naam: string) =>
  testbeheer().attemptsTo(Ensure.that(VerstrekkingenAanDeAanbieder(naam, cliënt()), equals(1))),
);

When('{string} probeert de toewijzing opnieuw te versturen', async (wie: string) => {
  const inwoner = cliënt();
  laatste.consulent = wie;
  laatste.poging = 'opnieuw versturen';
  return actorCalled(wie).attemptsTo(ProbeerDeToewijzingOpnieuwTeVersturen(inwoner, await retourtaak(inwoner)));
});

Then('wordt dat geweigerd alsof de melding niet bestaat', () =>
  actorCalled(bekend(laatste.consulent, 'wie het probeerde')).attemptsTo(
    Ensure.that(UitkomstVanOpnieuwVersturen(), equals('geweigerd')),
  ),
);

/** De weigering van opnieuw versturen staat op de melding, van wie het probeerde (R-033; raadplegingen.stappen.ts). */
export function opnieuwVersturenGeweigerdInDeAudit(naam: string, wie: string) {
  const melding = meldingVan(cliënt());
  return testbeheer().attemptsTo(
    Ensure.that(
      AuditregelsOver(naam, wie, melding),
      contain({ melding, handeling: 'opnieuw versturen geweigerd', doel: 'besluit voorbereiden' }),
    ),
  );
}
