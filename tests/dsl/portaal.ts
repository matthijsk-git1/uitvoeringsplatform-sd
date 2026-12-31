import { type AnswersQuestions, Interaction, Question, type UsesAbilities } from '@serenity-js/core';
import { legPogingVast } from './werkvoorraad.ts';
import {
  type AuditregelOverMelding,
  BeheerTestgegevens,
  type EigenZaak,
  GebruikHetPortaal,
  type Ontvangstbevestiging,
  type Teamrol,
  type Verdeling,
} from './poorten.ts';

// Taken en vragen voor het portaal van de inwoner (ADR-0026), in domeintaal (screenplay). Geen HTTP- of
// browserdetails (.claude/rules/testen.md).

interface Gemeld {
  readonly bevestiging: Ontvangstbevestiging;
  /** De dag in Nederland vlak vóór en vlak na het melden (zie MeldingsdatumIsVandaag). */
  readonly dagVoor: string;
  readonly dagNa: string;
}

// Per scenario: de laatste melding per inwoner, en wat elke inwoner van de eigen zaken zag.
const gemeld = new Map<string, Gemeld>();
const eigenZaken = new Map<string, readonly EigenZaak[]>();
export function nieuwScenario(): void {
  gemeld.clear();
  eigenZaken.clear();
}

const laatsteMeldingVan = (inwoner: string): Gemeld => {
  const melding = gemeld.get(inwoner);
  if (!melding) throw new Error(`${inwoner} heeft zich in dit scenario nog niet gemeld`);
  return melding;
};

/** Of de inwoner in dit scenario een melding deed, voor zichzelf of namens een ander. */
export const heeftGemeld = (inwoner: string): boolean => gemeld.has(inwoner);

/** Het ID van de melding die de inwoner in dit scenario deed. */
export const meldingVan = (inwoner: string): string => laatsteMeldingVan(inwoner).bevestiging.melding;

/** De meldingsdatum (JJJJ-MM-DD) van de melding die de inwoner in dit scenario deed, zoals de bevestiging die noemde. */
export const meldingsdatumVan = (inwoner: string): string => laatsteMeldingVan(inwoner).bevestiging.meldingsdatum;
/** De uiterste datum van het onderzoek uit de ontvangstbevestiging na het melden (R-008). */
export const onderzoekUiterlijkVan = (inwoner: string): string =>
  laatsteMeldingVan(inwoner).bevestiging.onderzoekUiterlijk;

/**
 * De dag in Nederland (R-001, B4). Alleen als grens rond het melden: de API kiest de meldingsdatum zelf, en die moet
 * een van deze twee dagen zijn. Een bewuste uitzondering op "nooit de systeemklok" (testen.md), besloten door
 * Matthijs op 2026-10-28 (herstelplan 3.3); de vaste datums staan in de golden cases.
 */
const dagInNederland = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date());

// Taken

export const MeldZichVoorZichzelf = (instemmingPortaal: boolean) =>
  Interaction.where(`#actor meldt zich voor zichzelf`, async (actor) => {
    const dagVoor = dagInNederland();
    const uitkomst = await GebruikHetPortaal.as(actor).meld(instemmingPortaal);
    const dagNa = dagInNederland();
    if (uitkomst === 'geweigerd') throw new Error(`${actor.name} kon zich niet melden`);
    gemeld.set(actor.name, { bevestiging: uitkomst, dagVoor, dagNa });
  });

/** Melden namens een ander (R-007); de melding heet daarna "de melding van" de melder. */
export const MeldtNamens = (cliënt: string, instemmingPortaal: boolean) =>
  Interaction.where(`#actor meldt zich namens ${cliënt}`, async (actor) => {
    const dagVoor = dagInNederland();
    const uitkomst = await GebruikHetPortaal.as(actor).meldNamens(cliënt, instemmingPortaal);
    const dagNa = dagInNederland();
    if (uitkomst === 'geweigerd') throw new Error(`${actor.name} kon zich niet melden namens ${cliënt}`);
    gemeld.set(actor.name, { bevestiging: uitkomst, dagVoor, dagNa });
  });

export const ProbeerTeMeldenNamens = (cliënt: string) =>
  Interaction.where(`#actor probeert zich te melden namens ${cliënt}`, async (actor) => {
    const uitkomst = await GebruikHetPortaal.as(actor).meldNamens(cliënt, false);
    legPogingVast(actor, uitkomst === 'geweigerd' ? 'geweigerd' : 'getoond');
  });

export const ProbeerTeMelden = () =>
  Interaction.where(`#actor probeert zich te melden in het portaal`, async (actor) => {
    const uitkomst = await GebruikHetPortaal.as(actor).meld(false);
    legPogingVast(actor, uitkomst === 'geweigerd' ? 'geweigerd' : 'getoond');
  });

export const BekijkDeEigenZaken = () =>
  Interaction.where(`#actor bekijkt de eigen zaken`, async (actor) => {
    eigenZaken.set(actor.name, await GebruikHetPortaal.as(actor).eigenZaken());
  });

export const ProbeerDeMeldingTeBekijkenVan = (inwoner: string) =>
  Interaction.where(`#actor probeert de melding van ${inwoner} te bekijken`, async (actor) => {
    legPogingVast(actor, await GebruikHetPortaal.as(actor).bekijkEigenMelding(meldingVan(inwoner)));
  });

export const VerdeelPortaalmeldingen = (gemeente: string, soort: Verdeling) =>
  Interaction.where(`#actor laat meldingen uit het portaal in ${gemeente} verdelen: ${soort}`, (actor) =>
    BeheerTestgegevens.as(actor).verdeelPortaalmeldingen(gemeente, soort),
  );

export const LegWijkBijTeam = (inwoner: string, team: string | null) =>
  Interaction.where(`#actor koppelt de wijk van ${inwoner} aan ${team ?? 'geen team'}`, (actor) =>
    BeheerTestgegevens.as(actor).legWijkBijTeam(inwoner, team),
  );

export const MaakLidVanHetPortaalteam = (medewerker: string, rol: Teamrol) =>
  Interaction.where(`#actor maakt ${medewerker} ${rol} van het team dat de meldingen uit het portaal krijgt`, (actor) =>
    BeheerTestgegevens.as(actor).wordtLidVanHetPortaalteam(medewerker, rol),
  );

export const KiesEenAndereAanbieder = (gemeente: string, voorziening: string) =>
  Interaction.where(`#actor laat ${gemeente} een andere aanbieder kiezen voor ${voorziening}`, (actor) =>
    BeheerTestgegevens.as(actor).kiestAndereAanbieder(gemeente, voorziening),
  );

export const GeefDeMinsteOpenstaandeMeldingen = (consulent: string) =>
  Interaction.where(`#actor zorgt dat ${consulent} in het portaalteam de minste openstaande meldingen heeft`, (actor) =>
    BeheerTestgegevens.as(actor).heeftDeMinsteInHetPortaalteam(consulent),
  );

// Vragen

const bevestigingVan = (inwoner: string): Ontvangstbevestiging => laatsteMeldingVan(inwoner).bevestiging;

/** Of de meldingsdatum in de bevestiging de dag van het melden is, in Nederlandse tijd (R-001, B4). */
export const MeldingsdatumIsVandaag = (inwoner: string) =>
  Question.about(`of de bevestiging van ${inwoner} vandaag als meldingsdatum noemt`, () => {
    const { bevestiging, dagVoor, dagNa } = laatsteMeldingVan(inwoner);
    return bevestiging.meldingsdatum === dagVoor || bevestiging.meldingsdatum === dagNa;
  });

const plusDagen = (datum: string, dagen: number): Date => {
  const dag = new Date(`${datum}T00:00:00Z`);
  dag.setUTCDate(dag.getUTCDate() + dagen);
  return dag;
};

/** De dag zoveel dagen later, als JJJJ-MM-DD. */
export const dagErna = (datum: string, dagen: number): string => plusDagen(datum, dagen).toISOString().slice(0, 10);

/**
 * Een ruime toets of een uiterste datum bij de meldingsdatum hoort (R-001): de termijn, of als die eindigt op een
 * zaterdag, zondag of feestdag, de eerste werkdag daarna. Hoogstens vier dagen later, en nooit in het weekend. Welke
 * dag precies, staat in de golden cases (GC-001 t/m GC-003, GC-027 t/m GC-032).
 */
export const hoortBij = (meldingsdatum: string, uiterlijk: string, termijnInDagen: number): boolean => {
  const datum = new Date(`${uiterlijk}T00:00:00Z`);
  const vroegst = plusDagen(meldingsdatum, termijnInDagen);
  const laatst = plusDagen(meldingsdatum, termijnInDagen + 4);
  const weekend = datum.getUTCDay() === 0 || datum.getUTCDay() === 6;
  return datum >= vroegst && datum <= laatst && !weekend;
};

/** Zes weken (Wmo 2015, art. 2.3.2 lid 1; R-001). */
export const OnderzoekUiterlijkHoortBijDeMeldingsdatum = (inwoner: string) =>
  Question.about(`of de uiterste datum van het onderzoek bij de meldingsdatum van ${inwoner} hoort`, () => {
    const { meldingsdatum, onderzoekUiterlijk } = bevestigingVan(inwoner);
    return hoortBij(meldingsdatum, onderzoekUiterlijk, 42);
  });

/** Zeven dagen (Wmo 2015, art. 2.3.2 lid 2; R-001, R-008). */
export const PlanHoortBijDeMeldingsdatum = (inwoner: string) =>
  Question.about(`of de datum voor het persoonlijk plan bij de meldingsdatum van ${inwoner} hoort`, () => {
    const { meldingsdatum, planInElkGevalTotEnMet } = bevestigingVan(inwoner);
    return hoortBij(meldingsdatum, planInElkGevalTotEnMet, 7);
  });

export const CliëntondersteuningInDeBevestiging = (inwoner: string) =>
  Question.about(
    `wat de bevestiging van ${inwoner} over cliëntondersteuning zegt`,
    () => bevestigingVan(inwoner).cliëntondersteuning,
  );

export const OnderzoekUiterlijkInDeBevestiging = (inwoner: string) =>
  Question.about(
    `de uiterste datum van het onderzoek in de bevestiging van ${inwoner}`,
    () => bevestigingVan(inwoner).onderzoekUiterlijk,
  );

/** Of de inwoner na het melden een bevestiging kreeg, met een meldingsdatum. */
export const KreegEenBevestiging = (inwoner: string) =>
  Question.about(`of ${inwoner} na het melden een bevestiging kreeg`, () =>
    /^\d{4}-\d{2}-\d{2}$/.test(bevestigingVan(inwoner).meldingsdatum),
  );

export const StaatDeBevestigingBijDeBerichten = (inwoner: string) =>
  Question.about(`of de ontvangstbevestiging van de melding van ${inwoner} bij de berichten staat`, (actor) =>
    GebruikHetPortaal.as(actor).staatBevestigingBijDeBerichten(meldingVan(inwoner)),
  );

/** De eigen zaken zoals de inwoner ze nu ziet; met BekijkDeEigenZaken eerst, anders vers opgehaald. */
export const EigenZaken = () =>
  Question.about(
    'de eigen zaken',
    async (actor) => eigenZaken.get(actor.name) ?? GebruikHetPortaal.as(actor).eigenZaken(),
  );

export const MeldingenBijDeEigenZaken = () =>
  Question.about('de meldingen bij de eigen zaken', async (actor) =>
    (await EigenZaken().answeredBy(actor)).map((z) => z.melding),
  );

type Vrager = AnswersQuestions & UsesAbilities & { readonly name: string };
const eigenZaakVan = async (actor: Vrager, inwoner: string): Promise<EigenZaak> => {
  const zaak = (await EigenZaken().answeredBy(actor)).find((z) => z.melding === meldingVan(inwoner));
  if (!zaak) throw new Error(`De melding van ${inwoner} staat niet bij de eigen zaken van ${actor.name}`);
  return zaak;
};

export const StatusVanDeEigenZaak = (inwoner: string) =>
  Question.about(
    `de status van de melding van ${inwoner} bij de eigen zaken`,
    async (actor) => (await eigenZaakVan(actor, inwoner)).status,
  );

export const OnderzoekUiterlijkBijDeEigenZaak = (inwoner: string) =>
  Question.about(
    `de uiterste datum van het onderzoek bij de eigen zaak van ${inwoner}`,
    async (actor) => (await eigenZaakVan(actor, inwoner)).onderzoekUiterlijk,
  );

type ZonderTijdstip = Omit<AuditregelOverMelding, 'tijdstip'>;

/** Wie, wat en waarom over de melding van de inwoner; het tijdstip heeft een eigen vraag. */
/** Of de inwoner de cliënt is van de melding, volgens de database van de gemeente (R-006, R-007). */
export const IsCliëntVan = (gemeente: string, melding: string, inwoner: string) =>
  Question.about(`of ${inwoner} de cliënt is van ${melding}`, (actor) =>
    BeheerTestgegevens.as(actor).isCliëntVan(gemeente, melding, inwoner),
  );

export const AuditOverDeMeldingVan = (gemeente: string, inwoner: string) =>
  Question.about(
    `de auditregels in ${gemeente} over de melding van ${inwoner}`,
    async (actor): Promise<readonly ZonderTijdstip[]> =>
      (await BeheerTestgegevens.as(actor).auditOverMelding(gemeente, meldingVan(inwoner))).map(
        ({ handeling, doel, door }) => ({ handeling, doel, door }),
      ),
  );

/** De handelingen over de melding van de inwoner die niet door de cliënt of het systeem zijn gedaan. */
export const HandelingenDoorEenAnderOverDeMeldingVan = (gemeente: string, inwoner: string) =>
  Question.about(
    `de handelingen van een ander in ${gemeente} over de melding van ${inwoner}`,
    async (actor): Promise<readonly string[]> =>
      (await BeheerTestgegevens.as(actor).auditOverMelding(gemeente, meldingVan(inwoner)))
        .filter((r) => r.door === 'een ander')
        .map((r) => r.handeling),
  );

/** Of elke auditregel met deze handeling over de melding een geldig tijdstip heeft (en er minstens één is). */
export const AuditOverDeMeldingHeeftEenTijdstip = (gemeente: string, inwoner: string, handeling: string) =>
  Question.about(`of de auditregel ${handeling} over de melding van ${inwoner} een tijdstip heeft`, async (actor) => {
    const regels = (await BeheerTestgegevens.as(actor).auditOverMelding(gemeente, meldingVan(inwoner))).filter(
      (r) => r.handeling === handeling,
    );
    return regels.length > 0 && regels.every((r) => !Number.isNaN(r.tijdstip.getTime()));
  });

export const IsDeMeldingToegewezen = (inwoner: string) =>
  Question.about(`of de melding van ${inwoner} is toegewezen`, (actor) => {
    const beheer = BeheerTestgegevens.as(actor);
    return beheer.isToegewezen(beheer.gemeenteVan(inwoner), meldingVan(inwoner));
  });
