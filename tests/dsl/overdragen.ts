import { Interaction, Question } from '@serenity-js/core';
import { BeheerTestgegevens, type UitkomstOverdragen, WerkMetHetPlatform } from './poorten.ts';
import { legPogingVast } from './werkvoorraad.ts';

// Taken en vragen voor werk overdragen door de teamleider (R-010, R-022, C-R06; ADR-0027), in domeintaal
// (screenplay). Geen HTTP- of browserdetails (.claude/rules/testen.md).

/** De uitkomst van de laatste overdracht per actor, voor "nul meldingen overgedragen". */
const laatsteOverdracht = new Map<string, UitkomstOverdragen>();

export const DraagWerkOver = (team: string, van: string, naar: string, reden: string) =>
  Interaction.where(`#actor draagt het werk van ${van} in ${team} over aan ${naar}`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).draagWerkOver(team, van, naar, reden, null);
    if (uitkomst === 'geweigerd') throw new Error(`Het werk van ${van} in ${team} kon niet worden overgedragen`);
    laatsteOverdracht.set(actor.name, uitkomst);
  });

/** Een poging die kan worden geweigerd; zonder reden of toelichting is null. */
export const ProbeerWerkOverTeDragen = (
  team: string,
  van: string,
  naar: string,
  reden: string | null,
  toelichting: string | null = null,
) =>
  Interaction.where(`#actor probeert het werk van ${van} in ${team} over te dragen aan ${naar}`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).draagWerkOver(team, van, naar, reden, toelichting);
    laatsteOverdracht.set(actor.name, uitkomst);
    legPogingVast(actor, uitkomst === 'geweigerd' ? 'geweigerd' : 'getoond');
  });

/** Hoeveel meldingen de laatste overdracht van de actor overdroeg. */
export const AantalOvergedragen = () =>
  Question.about('het aantal overgedragen meldingen', (actor) => {
    const uitkomst = laatsteOverdracht.get(actor.name);
    if (uitkomst === undefined || uitkomst === 'geweigerd') throw new Error(`${actor.name} droeg niets over`);
    return uitkomst.overgedragen;
  });

/** De auditregels van een medewerker over een team: handeling en doel (ADR-0027: een weigering staat op het team). */
export const AuditOverHetTeam = (gemeente: string, medewerker: string, team: string) =>
  Question.about(`de auditregels van ${medewerker} in ${gemeente} over ${team}`, async (actor) =>
    (await BeheerTestgegevens.as(actor).auditOverBeheer(gemeente, medewerker, { team })).map(({ handeling, doel }) => ({
      handeling,
      doel,
    })),
  );

/** De handelingen van een medewerker over de meldingen van dit scenario die met "overdragen" beginnen. */
export const OverdrachtenOpMeldingenDoor = (gemeente: string, medewerker: string) =>
  Question.about(`de overdrachten van ${medewerker} in ${gemeente}`, async (actor) =>
    (await BeheerTestgegevens.as(actor).auditregels(gemeente, medewerker))
      .map((r) => r.handeling)
      .filter((h) => h.startsWith('overdragen')),
  );

/** Elke auditregel over een melding van dit scenario, ongeacht wie hem schreef: handeling en doel. */
export const AuditOverDeMelding = (gemeente: string, melding: string) =>
  Question.about(`de auditregels in ${gemeente} over ${melding}`, async (actor) =>
    (await BeheerTestgegevens.as(actor).auditOverDeMelding(gemeente, melding)).map(({ handeling, doel }) => ({
      handeling,
      doel,
    })),
  );
