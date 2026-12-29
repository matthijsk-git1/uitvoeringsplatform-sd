import { Given, Then, When } from '@cucumber/cucumber';
import { contain, Ensure, equals, not } from '@serenity-js/assertions';
import { actorCalled } from '@serenity-js/core';
import { RedenVanDeWeigering, ZorgDatHijBekendIs } from '../dsl/beheer.ts';
import { MerkDeAudittrail, NieuweAuditregelsVan } from '../dsl/contactmoment.ts';
import {
  DeDraagkrachtInHetBeleid,
  DeRedenVanHetVoorstel,
  HetVoorstelOpDeLijst,
  HetVoorstelVolgensDeBeheerder,
  KeurHetVoorstelGoed,
  ProbeerHetVoorstelGoedTeKeuren,
  StelNieuwBeleidVoor,
  StelVoorOmUitTeZetten,
  TrekHetVoorstelIn,
  WaaroverHetVoorstelGaat,
  WijsHetVoorstelAf,
} from '../dsl/goedkeuren.ts';
import { OfDeControleAanStaat } from '../dsl/inrichting.ts';
import type { Controlewoord, OpenVoorstel, VoorstelVoorDeBeheerder } from '../dsl/poorten.ts';
import { LegVast } from '../dsl/werkvoorraad.ts';
import { bekend, laatste } from './gedeeld.ts';
import { TESTBEHEER } from './serenity.ts';

// Stappen voor inrichting-goedkeuren.feature (R-079 en R-080). Alleen de DSL; geen HTTP of database.

const werktVoor = (wie: string, gemeente: string) => actorCalled(TESTBEHEER).attemptsTo(LegVast(wie, gemeente));
Given('goedkeurder {string} werkt voor gemeente {string}', werktVoor);
Given('beheerder en goedkeurder {string} werkt voor gemeente {string}', werktVoor);

/** Alleen wat deze medewerker hierna in de audittrail zet, telt (LES-0011). */
const merkDeAudittrail = (wie: string) => {
  laatste.consulent = wie;
  return actorCalled(TESTBEHEER).attemptsTo(MerkDeAudittrail((beheer) => beheer.gemeenteVan(wie)));
};

/** De goedkeurder ziet de beheerder op naam, dus die naam moet de gemeente kennen. */
const stelVoor = (controle: Controlewoord) => async (beheerder: string, overDagen: number) => {
  await actorCalled(TESTBEHEER).attemptsTo(ZorgDatHijBekendIs(beheerder));
  await actorCalled(beheerder).attemptsTo(StelVoorOmUitTeZetten(controle, overDagen));
};
Given('{string} heeft voorgesteld om over {int} dagen te stoppen met de toets bij de Wmo', stelVoor('toets'));
When('{string} voorstelt om over {int} dagen te stoppen met de toets bij de Wmo', stelVoor('toets'));
Given(
  '{string} heeft voorgesteld dat een inwoner over {int} dagen ook voor een ander mag melden',
  stelVoor('alleen-voor-jezelf'),
);

Given(
  '{string} heeft voorgesteld om de draagkracht voor bijzondere bijstand over {int} maanden op {int}% te zetten',
  async (beheerder: string, overMaanden: number, draagkracht: number) => {
    await actorCalled(TESTBEHEER).attemptsTo(ZorgDatHijBekendIs(beheerder));
    await actorCalled(beheerder).attemptsTo(StelNieuwBeleidVoor(draagkracht, overMaanden));
  },
);

When('{string} het voorstel intrekt', (beheerder: string) => actorCalled(beheerder).attemptsTo(TrekHetVoorstelIn()));

When('{string} het voorstel goedkeurt', async (goedkeurder: string) => {
  await merkDeAudittrail(goedkeurder);
  await actorCalled(goedkeurder).attemptsTo(KeurHetVoorstelGoed());
});

When('{string} het voorstel afwijst omdat {string}', (goedkeurder: string, reden: string) =>
  actorCalled(goedkeurder).attemptsTo(WijsHetVoorstelAf(reden)),
);

When('{string} probeert het eigen voorstel goed te keuren', async (wie: string) => {
  await merkDeAudittrail(wie);
  laatste.poging = 'beheer';
  laatste.beheerhandeling = 'goedkeuren';
  laatste.beheerdoel = 'inrichting goedkeuren';
  await actorCalled(wie).attemptsTo(ProbeerHetVoorstelGoedTeKeuren());
});

Then('ziet {string} het voorstel van {string}, met de reden', async (goedkeurder: string, beheerder: string) => {
  const waarom = await actorCalled(goedkeurder).answer(DeRedenVanHetVoorstel());
  const onderwerp = await actorCalled(goedkeurder).answer(WaaroverHetVoorstelGaat());
  await actorCalled(goedkeurder).attemptsTo(
    Ensure.that(HetVoorstelOpDeLijst(onderwerp), equals<OpenVoorstel | null>({ door: beheerder, waarom })),
  );
});

Then('ziet {string} dat er geen voorstel over de toets bij de Wmo wacht', (goedkeurder: string) =>
  actorCalled(goedkeurder).attemptsTo(Ensure.that(HetVoorstelOpDeLijst('toets'), equals<OpenVoorstel | null>(null))),
);

Then('ziet {string} dat er geen voorstel over bijzondere bijstand wacht', (goedkeurder: string) =>
  actorCalled(goedkeurder).attemptsTo(Ensure.that(HetVoorstelOpDeLijst('beleid'), equals<OpenVoorstel | null>(null))),
);

/** Goedgekeurd beleid blijft staan (LES-0011): het scenario dat niets goedkeurt, noemt daarom een percentage dat geen ander scenario gebruikt. */
const zietDeDraagkracht = (beheerder: string, overMaanden: number, verwacht: number, wel: boolean) =>
  actorCalled(beheerder).attemptsTo(
    Ensure.that(
      DeDraagkrachtInHetBeleid(overMaanden),
      wel ? equals<number | null>(verwacht) : not(equals<number | null>(verwacht)),
    ),
  );
Then(
  'ziet {string} dat de draagkracht over {int} maanden {int}% is',
  (beheerder: string, overMaanden: number, draagkracht: number) =>
    zietDeDraagkracht(beheerder, overMaanden, draagkracht, true),
);
Then(
  'ziet {string} dat de draagkracht over {int} maanden geen {int}% wordt',
  (beheerder: string, overMaanden: number, draagkracht: number) =>
    zietDeDraagkracht(beheerder, overMaanden, draagkracht, false),
);

const zietVoorstel = (beheerder: string, verwacht: VoorstelVoorDeBeheerder) =>
  actorCalled(beheerder).attemptsTo(Ensure.that(HetVoorstelVolgensDeBeheerder(), equals(verwacht)));
Then('ziet {string} dat het voorstel wacht op goedkeuring', (beheerder: string) =>
  zietVoorstel(beheerder, { status: 'open', reden: null }),
);
Then('ziet {string} dat het voorstel is afgewezen, omdat {string}', (beheerder: string, reden: string) =>
  zietVoorstel(beheerder, { status: 'afgewezen', reden }),
);

const zietDeToets = (beheerder: string, overDagen: number, aan: boolean | null) =>
  actorCalled(beheerder).attemptsTo(Ensure.that(OfDeControleAanStaat('toets', overDagen), equals<boolean | null>(aan)));
Then('ziet {string} dat een collega nu nog elk besluit van de Wmo toetst', (beheerder: string) =>
  zietDeToets(beheerder, 0, true),
);
Then(
  'ziet {string} dat een collega over {int} dagen geen besluit van de Wmo meer toetst',
  (beheerder: string, overDagen: number) => zietDeToets(beheerder, overDagen, false),
);
Then(
  'ziet {string} dat er over {int} dagen niets verandert aan de toets bij de Wmo',
  (beheerder: string, overDagen: number) => zietDeToets(beheerder, overDagen, null),
);

Then('wordt dat geweigerd, omdat een ander het voorstel beoordeelt', () =>
  actorCalled(bekend(laatste.consulent, 'wie het probeerde')).attemptsTo(
    Ensure.that(RedenVanDeWeigering(), equals('eigen voorstel')),
  ),
);

Then(
  'staat in de audittrail van gemeente {string} dat {string} het voorstel heeft goedgekeurd, met doel {string}',
  (gemeente: string, goedkeurder: string, doel: string) =>
    actorCalled(TESTBEHEER).attemptsTo(
      Ensure.that(NieuweAuditregelsVan(gemeente, goedkeurder), contain({ handeling: 'goedkeuren', doel })),
    ),
);
