import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, equals, includes, isTrue, not } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import {
  BereidEenToekenningNaVerwijzingVoor,
  BiedDeToekenningNaVerwijzingAan,
  deBriefAan,
  DeJeugdtoewijzing,
  DeZaakInDeTeamlijst,
  HetAntwoordOpDeAanvraag,
  HetAntwoordOpEenOnbekendeAanvraag,
  isBinnenVijfWerkdagen,
  LaatEenAanbiederOmJeugdhulpVragen,
  LegHetVersturenVanDeBrievenVast,
  OpenDeBriefAan,
  PakDeAanvraagJeugdhulpOp,
  ProbeerDeToekenningNaVerwijzingAanTeBieden,
  ProbeerHetVersturenVanDeBrievenVastTeLeggen,
  RedenVanDeWeigering,
  referentieVanDeAanbieder,
  StaatBijDeEigenZaken,
  ToetsDeVerwijzing,
  VraagHetGezagOp,
  WaaromErGeenZaakVanHetVerzoekKwam,
  WijsDeAanvraagJeugdhulpToe,
} from '../dsl/jeugd.ts';
import { TEKSTEN } from '../dsl/poorten-jeugd.ts';
import { bekend } from './gedeeld.ts';
import { TESTBEHEER, TIMEOUT_PER_INLOG_MS } from './serenity.ts';

// Stappen voor jeugdhulp-na-verwijzing.feature (R-110 tot en met R-114 van jeugd; ADR-0058). De achtergrond, het vaststellen, het bezwaar en het
// bericht voor de aanbieder staan in jeugd.stappen.ts. Alleen de DSL; geen HTTP, browser of database. Een scenario gaat over één verzoek.

const testbeheer = () => actorCalled(TESTBEHEER);

/** Wachten op de ketenverzender en de API, of een inlog en een paar schermen na elkaar. */
const LANGE_STAP = { timeout: 3 * TIMEOUT_PER_INLOG_MS };

let gemeente: string | undefined;

const laatVragen = (bij: string, kind: string) => {
  gemeente = bij;
  return testbeheer().attemptsTo(LaatEenAanbiederOmJeugdhulpVragen(bij, kind));
};

When(
  'een aanbieder in gemeente {string} na een verwijzing door de huisarts hulp vraagt voor {string}',
  LANGE_STAP,
  laatVragen,
);

Given(
  'een aanbieder in gemeente {string} vroeg na een verwijzing door de huisarts hulp voor {string}',
  LANGE_STAP,
  laatVragen,
);

When(
  'een aanbieder in gemeente {string} na een verwijzing door de huisarts hulp vraagt voor een kind dat de BRP niet kent',
  LANGE_STAP,
  (bij: string) => laatVragen(bij, 'onbekend'),
);

Then(
  'ziet {string} een zaak na een verwijzing, met een antwoord aan de aanbieder binnen vijf werkdagen',
  async (teamleider: string) => {
    const zaak = await actorCalled(teamleider).answer(DeZaakInDeTeamlijst());
    return actorCalled(teamleider).attemptsTo(
      Ensure.that(zaak?.naVerwijzing ?? false, isTrue()),
      Ensure.that(isBinnenVijfWerkdagen(zaak?.uiterlijk ?? null), isTrue()),
    );
  },
);

Then('kan {string} die zaak na een verwijzing niet openen in het portaal', (ouder: string) =>
  actorCalled(ouder).attemptsTo(
    Ensure.that(HetAntwoordOpDeAanvraag('ouder'), equals(HetAntwoordOpEenOnbekendeAanvraag('ouder'))),
    Ensure.that(StaatBijDeEigenZaken(), equals(false)),
  ),
);

Then('ziet {string} dat verzoek zonder zaak, omdat de BRP het kind niet kent', (teamleider: string) =>
  actorCalled(teamleider).attemptsTo(Ensure.that(WaaromErGeenZaakVanHetVerzoekKwam(), equals('kind onbekend'))),
);

/** Toegewezen, opgepakt en getoetst. */
async function getoetst(consulent: string, pastBinnenHetContract: boolean): Promise<void> {
  await testbeheer().attemptsTo(WijsDeAanvraagJeugdhulpToe(bekend(gemeente, 'gemeente van de aanbieder'), consulent));
  await actorCalled(consulent).attemptsTo(
    PakDeAanvraagJeugdhulpOp(),
    ToetsDeVerwijzing(pastBinnenHetContract),
    VraagHetGezagOp(),
    BereidEenToekenningNaVerwijzingVoor(),
  );
}

Given(
  '{string} heeft de verwijzing getoetst, het gezag opgevraagd en een toekenning aangeboden',
  LANGE_STAP,
  async (consulent: string) => {
    await getoetst(consulent, true);
    await actorCalled(consulent).attemptsTo(BiedDeToekenningNaVerwijzingAan());
  },
);

Given('{string} heeft vastgelegd dat het verzoek niet binnen het contract past', LANGE_STAP, (consulent: string) =>
  getoetst(consulent, false),
);

When('{string} toch een toekenning probeert aan te bieden', (consulent: string) =>
  actorCalled(consulent).attemptsTo(ProbeerDeToekenningNaVerwijzingAanTeBieden()),
);

Then('wordt dat geweigerd omdat het verzoek niet binnen het contract past', () =>
  testbeheer().attemptsTo(Ensure.that(RedenVanDeWeigering(), equals('past niet binnen het contract'))),
);

When('{string} de brief aan {string} opent', (consulent: string, ouder: string) =>
  actorCalled(consulent).attemptsTo(OpenDeBriefAan(ouder)),
);

Then('kan {string} nog niet vastleggen dat de brieven zijn verstuurd', (consulent: string) =>
  actorCalled(consulent).attemptsTo(
    ProbeerHetVersturenVanDeBrievenVastTeLeggen(),
    Ensure.that(RedenVanDeWeigering(), equals('brief nog niet geopend')),
  ),
);

When(
  '{string} ook de brief aan {string} opent en vastlegt dat beide brieven vandaag zijn verstuurd',
  (consulent: string, ouder: string) =>
    actorCalled(consulent).attemptsTo(OpenDeBriefAan(ouder), LegHetVersturenVanDeBrievenVast()),
);

Then(
  'noemt de brief aan {string} niet {string} en de brief aan {string} niet {string}',
  (eerste: string, nietInDeEerste: string, tweede: string, nietInDeTweede: string) =>
    testbeheer().attemptsTo(
      ...[
        [eerste, nietInDeEerste],
        [tweede, nietInDeTweede],
      ].flatMap(([aan = '', andere = '']) => [
        Ensure.that(deBriefAan(aan), includes(aan)),
        Ensure.that(deBriefAan(aan), includes(TEKSTEN.motivering)),
        Ensure.that(deBriefAan(aan), not(includes(andere))),
      ]),
    ),
);

Then('noemt dat bericht de referentie uit het verzoek', () =>
  testbeheer().attemptsTo(
    Ensure.that(
      DeJeugdtoewijzing(bekend(gemeente, 'gemeente van de aanbieder')).as((t) =>
        t.berichten.map((b) => b.inhoud).join('\n'),
      ),
      includes(`>${referentieVanDeAanbieder()}<`),
    ),
  ),
);
