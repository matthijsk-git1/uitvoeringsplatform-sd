import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, contain, equals, includes, isTrue, not } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import {
  AuditregelsOver,
  AuditregelsVanDeEigenGemeente,
  BekijkDeWerkvoorraad,
  ControleerGemeenten,
  HeeftEenTijdstip,
  LegVast,
  MeldingenInDeWerkvoorraad,
  PakMeldingOp,
  ProbeerMeldingTeBekijken,
  StaatBoven,
  StatusVan,
  TermijnstatusVan,
  UitkomstVanDePoging,
  UitkomstVanHetOppakken,
  UitlegBij,
  WijsMeldingToe,
  scenario,
} from '../dsl/werkvoorraad.ts';
import { beheerGeweigerdInDeAudit, nietsOverHetBeheer } from './beheer.stappen.ts';
import { kennisgevingGeweigerdInDeAudit } from './berichten.stappen.ts';
import { documentGeweigerdInHetPortaal } from './documenten.stappen.ts';
import { aanvraagpogingGeweigerdInDeAudit } from './aanvraag.stappen.ts';
import { achtergrond, bekend, laatste, raadpleegdoel } from './gedeeld.ts';
import { geweigerdInHetPortaal, nietsInHetPortaal } from './melden.stappen.ts';
import { afwezigheidGeweigerdInDeAudit } from './afwezigheid.stappen.ts';
import { overdragenGeweigerdInDeAudit } from './overdragen.stappen.ts';
import { reagerenGeweigerdInDeAudit } from './reactie.stappen.ts';
import { geweigerdOpHetVerslag } from './versies.stappen.ts';
import { opnieuwVersturenGeweigerdInDeAudit } from './toewijzing.stappen.ts';
import { TESTBEHEER } from './serenity.ts';
import { stapBekijkenGeweigerdInDeAudit } from './waar-ligt-het-werk.stappen.ts';

// Stappen voor werkvoorraad.feature, en de stappen die teamwerkvoorraad.feature daarmee deelt.
// Alleen de DSL; geen HTTP of database.

/** Wat een geweigerde poging in de audittrail zet (ADR-0015, ADR-0020, R-004). */
const GEWEIGERD = {
  inzien: { handeling: 'raadplegen geweigerd', doel: 'onderzoek' },
  oppakken: { handeling: 'oppakken geweigerd', doel: 'onderzoek' },
  // R-017: een correctie verwerken zonder toegang tot de melding.
  corrigeren: { handeling: 'corrigeren geweigerd', doel: 'onderzoek' },
  // R-010: herverdelen zonder geldige reden, buiten het team of zonder teamleiderschap.
  herverdelen: { handeling: 'herverdelen geweigerd', doel: 'werk verdelen' },
  'aan ander team overdragen': { handeling: 'aan ander team overdragen geweigerd', doel: 'werk verdelen' },
  // R-018: een document dat de API niet aanneemt (op de melding), of een tweede vrijgave (op het document).
  toevoegen: { handeling: 'toevoegen geweigerd', doel: 'onderzoek' },
  vrijgeven: { handeling: 'vrijgeven geweigerd', doel: 'onderzoek' },
  // R-019: een contactmoment dat al een melding is, of een anoniem contactmoment (op het contactmoment).
  registreren: { handeling: 'registreren als melding geweigerd', doel: 'melding ontvangen' },
} as const;

Given('gemeente {string} en gemeente {string}', (eerste: string, tweede: string) =>
  actorCalled(TESTBEHEER).attemptsTo(ControleerGemeenten([eerste, tweede])),
);

Given('consulent {string} werkt voor gemeente {string}', (consulent: string, gemeente: string) => {
  achtergrond.consulenten.push(consulent);
  return actorCalled(TESTBEHEER).attemptsTo(LegVast(consulent, gemeente));
});

Given(
  'melding {string} bij gemeente {string} is toegewezen aan {string}',
  (melding: string, gemeente: string, consulent: string) =>
    actorCalled(TESTBEHEER).attemptsTo(WijsMeldingToe(melding, consulent, { gemeente })),
);

Given(/^de peildatum is (\d{4}-\d{2}-\d{2})$/, (peildatum: string) => {
  scenario.peildatum = peildatum;
});

Given(
  /^melding "([^"]+)" van (\d{4}-\d{2}-\d{2}) is toegewezen aan "([^"]+)"$/,
  (melding: string, meldingsdatum: string, consulent: string) =>
    actorCalled(TESTBEHEER).attemptsTo(WijsMeldingToe(melding, consulent, { meldingsdatum })),
);

Given(
  'melding {string} van {int} dagen geleden is toegewezen aan {string}',
  (melding: string, dagen: number, consulent: string) =>
    actorCalled(TESTBEHEER).attemptsTo(WijsMeldingToe(melding, consulent, { dagenGeleden: dagen })),
);

When('{string} haar/zijn werkvoorraad bekijkt', (consulent: string) => {
  laatste.consulent = consulent;
  raadpleegdoel.set(consulent, 'onderzoek');
  return actorCalled(consulent).attemptsTo(BekijkDeWerkvoorraad());
});

When('{string} probeert melding {string} te bekijken', (consulent: string, melding: string) => {
  laatste.consulent = consulent;
  laatste.melding = melding;
  laatste.poging = 'inzien';
  return actorCalled(consulent).attemptsTo(ProbeerMeldingTeBekijken(melding));
});

When('{string} melding {string} oppakt', (consulent: string, melding: string) => {
  laatste.consulent = consulent;
  laatste.melding = melding;
  return actorCalled(consulent).attemptsTo(PakMeldingOp(melding));
});

Then('ziet zij/hij melding {string}', (melding: string) =>
  actorCalled(bekend(laatste.consulent, 'consulent')).attemptsTo(
    Ensure.that(MeldingenInDeWerkvoorraad(), contain(melding)),
  ),
);

Then('ziet zij/hij melding {string} niet', (melding: string) =>
  actorCalled(bekend(laatste.consulent, 'consulent')).attemptsTo(
    Ensure.that(MeldingenInDeWerkvoorraad(), not(contain(melding))),
  ),
);

Then('staat melding {string} boven melding {string}', (eerste: string, tweede: string) =>
  actorCalled(bekend(laatste.consulent, 'consulent')).attemptsTo(Ensure.that(StaatBoven(eerste, tweede), isTrue())),
);

Then('heeft melding {string} de termijnstatus {string}', (melding: string, status: string) => {
  laatste.melding = melding;
  return actorCalled(bekend(laatste.consulent, 'consulent')).attemptsTo(
    Ensure.that(TermijnstatusVan(melding), equals(status)),
  );
});

Then('ziet zij waarom: de wettelijke onderzoekstermijn van zes weken', () => {
  const melding = bekend(laatste.melding, 'melding');
  return actorCalled(bekend(laatste.consulent, 'consulent')).attemptsTo(
    Ensure.that(UitlegBij(melding), includes('zes weken')),
    Ensure.that(UitlegBij(melding), includes('Wmo 2015, art. 2.3.2')),
  );
});

Then('wordt dat geweigerd', () =>
  actorCalled(bekend(laatste.consulent, 'consulent')).attemptsTo(
    Ensure.that(UitkomstVanDePoging(), equals('geweigerd')),
  ),
);

Then('staat de geweigerde poging in de audittrail van gemeente {string}', (gemeente: string) => {
  if (laatste.poging === 'portaal') return geweigerdInHetPortaal(gemeente);
  // Een bericht van een ander: dezelfde auditregel als een document van een ander, op het bericht (R-021).
  if (laatste.poging === 'document' || laatste.poging === 'bericht') return documentGeweigerdInHetPortaal(gemeente);
  if (laatste.poging === 'kennisgeving') return kennisgevingGeweigerdInDeAudit();
  if (laatste.poging === 'beheer') return beheerGeweigerdInDeAudit(gemeente);
  if (laatste.poging === 'overdragen') return overdragenGeweigerdInDeAudit(gemeente);
  if (laatste.poging === 'afwezigheid vastleggen') return afwezigheidGeweigerdInDeAudit(gemeente);
  if (laatste.poging === 'stap bekijken') return stapBekijkenGeweigerdInDeAudit(gemeente);
  if (laatste.poging === 'reageren') return reagerenGeweigerdInDeAudit(gemeente);
  if (
    laatste.poging === 'verschillen' ||
    laatste.poging === 'verstrekken' ||
    laatste.poging === 'corrigeren op het verslag'
  )
    return geweigerdOpHetVerslag(gemeente, laatste.poging);
  if (laatste.poging === 'aanvragen' || laatste.poging === 'toetsen' || laatste.poging === 'vaststellen')
    return aanvraagpogingGeweigerdInDeAudit(gemeente, bekend(laatste.consulent, 'wie het probeerde'));
  if (laatste.poging === 'opnieuw versturen')
    return opnieuwVersturenGeweigerdInDeAudit(gemeente, bekend(laatste.consulent, 'wie het probeerde'));
  const melding = bekend(laatste.melding, 'melding');
  const poging = GEWEIGERD[laatste.poging ?? 'inzien'];
  return actorCalled(TESTBEHEER).attemptsTo(
    Ensure.that(
      AuditregelsOver(gemeente, bekend(laatste.consulent, 'consulent'), melding),
      contain({ melding, ...poging }),
    ),
  );
});

Then('staat er niets over in de audittrail van gemeente {string}', (gemeente: string) =>
  laatste.poging === 'portaal'
    ? nietsInHetPortaal(gemeente)
    : laatste.poging === 'beheer'
      ? nietsOverHetBeheer(gemeente)
      : actorCalled(TESTBEHEER).attemptsTo(
          Ensure.that(
            AuditregelsOver(gemeente, bekend(laatste.consulent, 'consulent'), bekend(laatste.melding, 'melding')),
            equals([]),
          ),
        ),
);

Then('staat melding {string} op {string}', (melding: string, status: string) =>
  actorCalled(bekend(laatste.consulent, 'consulent')).attemptsTo(
    Ensure.that(UitkomstVanHetOppakken(), equals('opgepakt')),
    Ensure.that(StatusVan(melding), equals(status)),
  ),
);

Then(
  /^staat in de audittrail dat "([^"]+)" melding "([^"]+)" heeft (opgepakt|geraadpleegd), met doel en tijdstip$/,
  (medewerker: string, melding: string, wat: string) => {
    // Opgepakt: R-004, S5. Geraadpleegd: het doel van de laatste raadpleging door deze medewerker
    // (ADR-0015, ADR-0020).
    const verwacht =
      wat === 'opgepakt'
        ? { handeling: 'oppakken', doel: 'onderzoek' }
        : { handeling: 'raadplegen', doel: bekend(raadpleegdoel.get(medewerker), 'raadpleging') };
    return actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(AuditregelsVanDeEigenGemeente(medewerker, melding), contain({ melding, ...verwacht })),
      Ensure.that(HeeftEenTijdstip(medewerker, melding, verwacht.handeling), isTrue()),
    );
  },
);
