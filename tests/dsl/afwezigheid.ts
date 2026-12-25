import { Interaction, Question } from '@serenity-js/core';
import { BeheerTestgegevens, WerkMetHetPlatform } from './poorten.ts';
import { legPogingVast } from './werkvoorraad.ts';

// Taken en vragen voor afwezigheid (R-009, AUD-069; ADR-0027), in domeintaal (screenplay). Geen HTTP- of browserdetails
// (.claude/rules/testen.md).

export type Dag = 'vandaag' | 'gisteren';

/** Met Testbeheer, vóór het vastleggen: wat er daarna voor deze consulent bij komt, gaat na het scenario weg. */
export const RuimDeAfwezigheidOpNaHetScenario = (medewerker: string) =>
  Interaction.where(`#actor ruimt de afwezigheid van ${medewerker} na het scenario op`, (actor) =>
    BeheerTestgegevens.as(actor).ruimAfwezigheidOp(medewerker),
  );

/** `team` is null voor het team dat de meldingen uit het portaal krijgt. */
export const LegAfwezigheidVast = (team: string | null, medewerker: string, vanaf: Dag) =>
  Interaction.where(`#actor legt vast dat ${medewerker} vanaf ${vanaf} afwezig is`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).legAfwezigheidVast(team, medewerker, vanaf);
    if (uitkomst === 'geweigerd') throw new Error(`De afwezigheid van ${medewerker} kon niet worden vastgelegd`);
  });

export const ProbeerAfwezigheidVastTeLeggen = (team: string, medewerker: string, vanaf: Dag) =>
  Interaction.where(`#actor probeert vast te leggen dat ${medewerker} vanaf ${vanaf} afwezig is`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).legAfwezigheidVast(team, medewerker, vanaf);
    legPogingVast(actor, uitkomst === 'geweigerd' ? 'geweigerd' : 'getoond');
  });

export const LegDeLaatsteDagVast = (team: string | null, medewerker: string, dag: Dag) =>
  Interaction.where(`#actor legt vast dat ${dag} de laatste dag van ${medewerker} was`, (actor) =>
    WerkMetHetPlatform.as(actor).legLaatsteDagVast(team, medewerker, dag),
  );

/** De auditregels van een medewerker over een team: handeling en doel. */
export const AuditOverAfwezigheidIn = (gemeente: string, medewerker: string, team: string) =>
  Question.about(`de auditregels van ${medewerker} in ${gemeente} over ${team}`, async (actor) =>
    (await BeheerTestgegevens.as(actor).auditOverBeheer(gemeente, medewerker, { team })).map(({ handeling, doel }) => ({
      handeling,
      doel,
    })),
  );
