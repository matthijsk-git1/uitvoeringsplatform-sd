import { BeforeStep, Given, Then, When } from '@cucumber/cucumber';
import { Ensure, contain, equals, includes, isGreaterThan, isTrue, matches, not } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import { OMSCHRIJVING, VoegEenDocumentToe } from '../dsl/documenten.ts';
import {
  BekijkDeEigenZaken,
  MeldtNamens,
  VerdeelPortaalmeldingen,
  meldingVan,
  meldingsdatumVan,
} from '../dsl/portaal.ts';
import {
  AuditOverDeEigenRaadplegingen,
  BekijkDeMeldingVan,
  BekijkWieMijnGegevensZag,
  ErBijGekomen,
  HeeftElkeRegelAlleenDeVasteVelden,
  MerkDeAudittrailVoorDeRaadplegingen,
  OnthoudWatAlBekendWas,
  OpentDeWerkplek,
  type Regelfilter,
  StaatInDeLijst,
  TekstDieDeInwonerKreeg,
  vandaag,
} from '../dsl/raadplegingen.ts';
import { datumVanDeBijstandsaanvraag } from '../dsl/inkomen.ts';
import { datumVanDeJeugdaanvraag } from '../dsl/jeugd.ts';
import { AuditregelsOver, ProbeerMeldingTeBekijken } from '../dsl/werkvoorraad.ts';
import { aanvraagpogingGeweigerdInDeAudit, gemeenteVan } from './aanvraag.stappen.ts';
import { opnieuwVersturenGeweigerdInDeAudit } from './toewijzing.stappen.ts';
import { documentGeweigerdInHetPortaal } from './documenten.stappen.ts';
import { achtergrond, bekend, laatste, scenario } from './gedeeld.ts';
import { TESTBEHEER, TIMEOUT_PER_INLOG_MS } from './serenity.ts';

// Stappen voor wie-zag-mijn-gegevens.feature (R-005, R-024; ADR-0036). Alleen de DSL; geen HTTP of database. Wat de
// inwoner ziet, telt vanaf het begin van het scenario (de basislijn in de achtergrond, zie melden.stappen.ts): de regels
// noemen geen melding, alleen haar meldingsdatum, en de testinwoners zijn gedeeld (LES-0011). "Zijn melding van
// vandaag" en "die melding" zijn de laatste melding in het scenario; "hij" en "zij" zijn wie het laatst keek.

const kijker = (): string => bekend(laatste.kijker, 'inwoner die keek');
const deMelding = (): string => meldingsdatumVan(bekend(laatste.inwoner, 'inwoner die meldde'));

/** De regels van vandaag bij de laatste melding van het scenario, met wat de stap er verder over zegt. */
const bijDeMelding = (filter: Regelfilter): Regelfilter => ({
  datum: vandaag(),
  meldingsdatum: deMelding(),
  ...filter,
});

/** De regels van vandaag bij de aanvraag bijzondere bijstand van het scenario (R-072 van inkomen); nooit bij een melding. */
const bijDeBijstandsaanvraag = (filter: Regelfilter): Regelfilter => ({
  datum: vandaag(),
  meldingsdatum: null,
  bijstandsaanvraagdatum: datumVanDeBijstandsaanvraag(),
  ...filter,
});

/** De regels van vandaag bij de aanvraag jeugdhulp van het scenario, voor dit kind (R-037 van jeugd); nooit bij een melding. */
const bijDeJeugdaanvraag = (kind: string, filter: Regelfilter): Regelfilter => ({
  datum: vandaag(),
  meldingsdatum: null,
  jeugdaanvraagdatum: datumVanDeJeugdaanvraag(),
  voornaam: kind,
  ...filter,
});

/** De medewerkers van het scenario; hun naam staat nooit in de lijst (R-024, WZ1). */
const MEDEWERKERS = ['Fatima', 'Daan', 'Imke', 'Ivo', 'Joost', 'Jasmijn', 'Jelle'];

// --- Voorbereiding ---

// Vlak vóór de eerste stap na de achtergrond, eenmaal per scenario:
// - Het team van de portaalmeldingen verdeelt op aantal zaken, zoals in de demo van pnpm lokaal: dan legt het systeem bij het
//   melden de verdeling vast (R-009), de regel "automatisch" uit GC-070. Een verse omgeving heeft geen verdeelregel, en
//   zonder regel schrijft het systeem niets (ADR-0027). ruimOp haalt de regel na het scenario weer weg.
// - De consulenten openen de werkplek. In de browser is de werkvoorraad het startscherm, en die raadpleegt elke
//   melding die aan hen is toegewezen, ook oudere meldingen van Kees (ADR-0015). Dat hoort niet bij dit scenario.
// - Dan onthoudt elke inwoner wat hij al zag (de basislijn), en merkt Testbeheer de audittrail.
let voorbereid = false;
// Een hook die meer dan één keer inlogt, krijgt per inlog de tijd van een stap (LES-0016): hoogstens twee consulenten
// en drie inwoners uit de achtergrond.
BeforeStep({ timeout: 5 * TIMEOUT_PER_INLOG_MS }, async ({ gherkinDocument, pickleStep }) => {
  if (scenario.bestand !== 'wie-zag-mijn-gegevens.feature') return;
  const achtergrondstappen = new Set(
    (gherkinDocument.feature?.children ?? []).flatMap((c) => c.background?.steps.map((stap) => stap.id) ?? []),
  );
  if (pickleStep.astNodeIds.some((id) => achtergrondstappen.has(id))) {
    voorbereid = false;
    return;
  }
  if (voorbereid) return;
  voorbereid = true;
  const inlogs = achtergrond.consulenten.length + achtergrond.inwoners.length;
  if (inlogs > 5)
    throw new Error(`De voorbereiding logt ${inlogs} keer in; de time-out van de hook rekent op hoogstens 5`);
  for (const gemeente of new Set(achtergrond.inwoners.map((i) => i.gemeente))) {
    await actorCalled(TESTBEHEER).attemptsTo(VerdeelPortaalmeldingen(gemeente, 'caseload'));
  }
  for (const consulent of achtergrond.consulenten) await actorCalled(consulent).attemptsTo(OpentDeWerkplek());
  for (const { naam } of achtergrond.inwoners) await actorCalled(naam).attemptsTo(OnthoudWatAlBekendWas());
  for (const gemeente of new Set(achtergrond.inwoners.map((i) => i.gemeente))) {
    await actorCalled(TESTBEHEER).attemptsTo(MerkDeAudittrailVoorDeRaadplegingen(gemeente));
  }
});

// Het portaal biedt melden namens een ander niet aan; het scenario staat daarom in ALLEEN_VIA_DE_API (besluit van
// Matthijs, 2026-12-08).
Given(
  '{string} heeft zich gemeld namens {string} zonder in te stemmen met berichten via het portaal',
  (melder: string, cliënt: string) => {
    laatste.inwoner = melder;
    return actorCalled(melder).attemptsTo(MeldtNamens(cliënt, false));
  },
);

Given(
  /^"([^"]+)" heeft de melding van "([^"]+)" (twee keer )?bekeken$/,
  (consulent: string, inwoner: string, twee: string | null) =>
    actorCalled(consulent).attemptsTo(BekijkDeMeldingVan(inwoner, twee ? 2 : 1)),
);

Given('{string} heeft geprobeerd de melding van {string} te bekijken', (consulent: string, inwoner: string) => {
  laatste.consulent = consulent;
  laatste.melding = meldingVan(inwoner);
  return actorCalled(consulent).attemptsTo(ProbeerMeldingTeBekijken(meldingVan(inwoner)));
});

Given('{string} heeft zijn/haar zaken bekeken', (inwoner: string) =>
  actorCalled(inwoner).attemptsTo(BekijkDeEigenZaken()),
);

Given('{string} heeft een document toegevoegd aan de melding van {string}', (consulent: string, inwoner: string) =>
  actorCalled(consulent).attemptsTo(VoegEenDocumentToe(inwoner, 'offerte', 'externe partij')),
);

// --- Bekijken ---

When('{string} bekijkt wie zijn/haar gegevens zag', (inwoner: string) => {
  laatste.kijker = inwoner;
  return actorCalled(inwoner).attemptsTo(BekijkWieMijnGegevensZag());
});

// --- Wat de inwoner ziet ---

// "2 keer": precies zo vaak; zonder aantal: minstens één keer.
Then(
  /^ziet hij bij (?:zijn melding van vandaag|die melding) dat een consulent Wmo zijn gegevens vandaag (?:(\d+) keer )?(bekeek|vastlegde) voor "([^"]+)"$/,
  (keer: string | null, wat: string, doel: string) => {
    const bijgekomen = ErBijGekomen(
      bijDeMelding({ rol: 'consulent', wat: wat === 'bekeek' ? 'bekeken' : 'vastgelegd', doel }),
    );
    return actorCalled(kijker()).attemptsTo(
      Ensure.that(bijgekomen, keer === null ? isGreaterThan(0) : equals(Number(keer))),
    );
  },
);

Then('ziet hij bij zijn melding van vandaag dat ze automatisch zijn vastgelegd voor {string}', (doel: string) =>
  actorCalled(kijker()).attemptsTo(
    Ensure.that(ErBijGekomen(bijDeMelding({ rol: 'automatisch', wat: 'vastgelegd', doel })), isGreaterThan(0)),
  ),
);

Then(
  'ziet hij bij die melding dat de persoon die namens hem meldde vandaag iets vastlegde voor {string}',
  (doel: string) =>
    actorCalled(kijker()).attemptsTo(
      Ensure.that(ErBijGekomen(bijDeMelding({ rol: 'melder namens', wat: 'vastgelegd', doel })), isGreaterThan(0)),
    ),
);

Then('staat bij geen regel een naam of een tijdstip', () =>
  actorCalled(kijker()).attemptsTo(
    Ensure.that(HeeftElkeRegelAlleenDeVasteVelden(), isTrue()),
    ...MEDEWERKERS.map((naam) => Ensure.that(TekstDieDeInwonerKreeg(), not(includes(naam)))),
    Ensure.that(TekstDieDeInwonerKreeg(), not(matches(/\b\d{1,2}:\d{2}\b/))),
  ),
);

// WZ5 A: wat de inwoner zelf deed, staat er niet bij.
Then('ziet hij geen regel bij zijn melding van vandaag voor {string} of {string}', (eerste: string, tweede: string) =>
  actorCalled(kijker()).attemptsTo(
    Ensure.that(ErBijGekomen(bijDeMelding({ doel: eerste })), equals(0)),
    Ensure.that(ErBijGekomen(bijDeMelding({ doel: tweede })), equals(0)),
  ),
);

// R-072 van inkomen (V-I36): de aanvraag bijzondere bijstand van het scenario.
Then(
  /^ziet hij bij zijn aanvraag bijzondere bijstand dat een (consulent bijzondere bijstand|teamleider) vandaag iets vastlegde voor "([^"]+)"$/,
  (wie: string, doel: string) => {
    const rol = wie === 'teamleider' ? 'inkomensteamleider' : 'inkomensconsulent';
    return actorCalled(kijker()).attemptsTo(
      Ensure.that(ErBijGekomen(bijDeBijstandsaanvraag({ rol, wat: 'vastgelegd', doel })), isGreaterThan(0)),
    );
  },
);

Then(
  'ziet hij geen regel bij zijn aanvraag bijzondere bijstand voor {string} of {string}',
  (eerste: string, tweede: string) =>
    actorCalled(kijker()).attemptsTo(
      Ensure.that(ErBijGekomen(bijDeBijstandsaanvraag({ doel: eerste })), equals(0)),
      Ensure.that(ErBijGekomen(bijDeBijstandsaanvraag({ doel: tweede })), equals(0)),
    ),
);

// Alleen de eigen gemeente (security.md), zoals bij de melding van Kees hieronder.
Then('ziet zij geen regel bij de aanvraag bijzondere bijstand van {string}', (inwoner: string) => {
  if (inwoner === kijker()) throw new Error(`${inwoner} vroeg zelf aan`);
  return actorCalled(kijker()).attemptsTo(
    Ensure.that(ErBijGekomen({ bijstandsaanvraagdatum: datumVanDeBijstandsaanvraag() }), equals(0)),
  );
});

Then(
  'staat in de audittrail van gemeente {string} dat {string} de raadplegingen van zijn/haar aanvraag bijzondere bijstand heeft geraadpleegd, met doel {string}',
  (gemeente: string, inwoner: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(
        AuditOverDeEigenRaadplegingen(gemeente, inwoner, 'inkomen'),
        contain({ handeling: 'raadplegen', doel }),
      ),
    ),
);

// R-037 en R-039 van jeugd (V-J26). Een ouder uit het scenario zelf staat niet in de achtergrond en heeft dus nog geen basislijn. Die komt pas
// ná het gezag: zonder gezag staat er niets over het kind in, en dan zou alles van eerdere scenario's als nieuw tellen. Daarna opnieuw het merkteken: dit
// kijken schrijft zelf ook een auditregel.
Given('{string} heeft al eens bekeken wie zijn/haar gegevens zag', async (ouder: string) => {
  await actorCalled(ouder).attemptsTo(OnthoudWatAlBekendWas());
  await actorCalled(TESTBEHEER).attemptsTo(MerkDeAudittrailVoorDeRaadplegingen(gemeenteVan(ouder)));
});

// De regels stáán er: pas dan zegt een latere lege lijst iets.
Given('{string} ziet wie zijn/haar aanvraag jeugdhulp voor {string} zag', (ouder: string, kind: string) =>
  actorCalled(ouder).attemptsTo(
    BekijkWieMijnGegevensZag(),
    Ensure.that(StaatInDeLijst(bijDeJeugdaanvraag(kind, { rol: 'jeugdconsulent' })), isGreaterThan(0)),
  ),
);

Then(
  /^ziet (?:hij|zij) bij (?:zijn|haar) aanvraag jeugdhulp voor "([^"]+)" dat een consulent jeugdhulp vandaag iets vastlegde voor "([^"]+)"$/,
  (kind: string, doel: string) =>
    actorCalled(kijker()).attemptsTo(
      Ensure.that(
        ErBijGekomen(bijDeJeugdaanvraag(kind, { rol: 'jeugdconsulent', wat: 'vastgelegd', doel })),
        isGreaterThan(0),
      ),
    ),
);

// Niets over dit kind, ook niet van een eerder scenario.
Then(/^ziet (?:hij|zij) niets over jeugdhulp voor "([^"]+)"$/, (kind: string) =>
  actorCalled(kijker()).attemptsTo(
    Ensure.that(StaatInDeLijst({ voornaam: kind }), equals(0)),
    Ensure.that(TekstDieDeInwonerKreeg(), not(includes(kind))),
  ),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} de raadplegingen van zijn/haar aanvraag jeugdhulp heeft geraadpleegd, met doel {string}',
  (gemeente: string, ouder: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(AuditOverDeEigenRaadplegingen(gemeente, ouder, 'jeugd'), contain({ handeling: 'raadplegen', doel })),
    ),
);

// WZ4 A. De regels noemen geen naam, alleen de rol; in dit scenario doet geen andere consulent iets met de melding (de
// toewijzing aan Fatima is een testgegeven, zonder auditregel). Een regel van Daan zou dus een nieuwe regel van een
// consulent zijn.
Then('ziet hij bij zijn melding van vandaag geen regel van {string}', (consulent: string) => {
  if (!MEDEWERKERS.includes(consulent)) throw new Error(`${consulent} is geen consulent uit de achtergrond`);
  return actorCalled(kijker()).attemptsTo(Ensure.that(ErBijGekomen(bijDeMelding({ rol: 'consulent' })), equals(0)));
});

Then(
  'staat de geweigerde poging van {string} in de audittrail van gemeente {string}',
  (consulent: string, gemeente: string) => {
    // aanvragen-en-beschikken.feature: een aanvraag, een toets of vaststellen dat werd geweigerd, en het bericht van
    // een ander (zoals in berichten-en-kennisgeving.feature).
    if (laatste.poging === 'aanvragen' || laatste.poging === 'toetsen' || laatste.poging === 'vaststellen')
      return aanvraagpogingGeweigerdInDeAudit(gemeente, consulent);
    if (laatste.poging === 'bericht') return documentGeweigerdInHetPortaal(gemeente);
    if (laatste.poging === 'opnieuw versturen') return opnieuwVersturenGeweigerdInDeAudit(gemeente, consulent);
    const melding = bekend(laatste.melding, 'melding');
    return actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(
        AuditregelsOver(gemeente, consulent, melding),
        contain({ melding, handeling: 'raadplegen geweigerd', doel: 'onderzoek' }),
      ),
    );
  },
);

// WZ10 A: de melder namens ziet de regels van de cliënt niet. De melder kijkt hier zelf.
Then('ziet {string} geen regel bij de melding die zij/hij namens {string} deed', (melder: string, cliënt: string) => {
  if (cliënt !== laatste.kijker)
    throw new Error(`De specificatie noemt ${cliënt}, maar ${laatste.kijker ?? 'niemand'} keek`);
  laatste.kijker = melder;
  return actorCalled(melder).attemptsTo(
    BekijkWieMijnGegevensZag(),
    Ensure.that(ErBijGekomen({ meldingsdatum: meldingsdatumVan(melder) }), equals(0)),
  );
});

// R-024, WZ8 A: alleen de rol, wat, het doel en het aantal; nooit inhoud.
Then('staat er geen onderwerp van het document en geen tekst uit het verslag bij', () =>
  actorCalled(kijker()).attemptsTo(
    Ensure.that(TekstDieDeInwonerKreeg(), not(includes(OMSCHRIJVING.offerte))),
    Ensure.that(TekstDieDeInwonerKreeg(), not(includes('de uitkomst van het onderzoek'))),
  ),
);

// Alleen de eigen gemeente (security.md): bij de meldingsdatum van de melding van Kees kwam er bij Anita niets bij.
Then('ziet zij geen regel bij de melding van {string}', (inwoner: string) =>
  actorCalled(kijker()).attemptsTo(Ensure.that(ErBijGekomen({ meldingsdatum: meldingsdatumVan(inwoner) }), equals(0))),
);

// R-005, WZ5 A: elke opvraging is één auditregel van de inwoner, op de eigen raadplegingen.
Then(
  'staat in de audittrail van gemeente {string} dat {string} de raadplegingen van zijn/haar gegevens heeft geraadpleegd, met doel {string}',
  (gemeente: string, inwoner: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(AuditOverDeEigenRaadplegingen(gemeente, inwoner), contain({ handeling: 'raadplegen', doel })),
    ),
);
