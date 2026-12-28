import { Interaction, Question } from '@serenity-js/core';
import { legVast, moetLukken } from './beheer.ts';
import { type InrichtingVanDeGemeente, WerkMetHetPlatform } from './poorten.ts';

// De inrichting van de gemeente bekijken (R-050; AUD-014) en wijzigen wie een besluit ondertekent (R-074), in domeintaal (screenplay). Geen HTTP- of browserdetails.

/** Per scenario: wat elke beheerder zag. */
const gezien = new Map<string, InrichtingVanDeGemeente>();
export const nieuwScenario = (): void => gezien.clear();

export const BekijkDeInrichting = () =>
  Interaction.where('#actor bekijkt de inrichting van de gemeente', async (actor) => {
    gezien.set(actor.name, await WerkMetHetPlatform.as(actor).inrichting());
  });

export const DeInrichtingDieDeBeheerderZag = () =>
  Question.about('de inrichting van de gemeente', (actor): InrichtingVanDeGemeente => {
    const inrichting = gezien.get(actor.name);
    if (!inrichting) throw new Error(`${actor.name} heeft de inrichting niet bekeken`);
    return inrichting;
  });

// Een dag heet hier "over zoveel dagen": 0 is vandaag, -1 gisteren. De driver maakt er een kalenderdag van.

export const LegDeOndertekeningVast = (functie: string, overDagen: number) =>
  Interaction.where(`#actor legt vast dat ${functie} over ${overDagen} dagen een besluit ondertekent`, async (actor) =>
    moetLukken(
      actor,
      'de ondertekening vastleggen',
      await WerkMetHetPlatform.as(actor).wijzigOndertekeningVanDeWmo(functie, overDagen),
    ),
  );

export const ProbeerDeOndertekeningVastTeLeggen = (functie: string, overDagen: number) =>
  Interaction.where(`#actor probeert dat ${functie} over ${overDagen} dagen een besluit ondertekent`, async (actor) =>
    legVast(actor, await WerkMetHetPlatform.as(actor).wijzigOndertekeningVanDeWmo(functie, overDagen)),
  );

export const TrekDeGeplandeOndertekeningIn = (overDagen: number) =>
  Interaction.where(`#actor trekt de ondertekening van over ${overDagen} dagen in`, async (actor) =>
    moetLukken(
      actor,
      'de geplande ondertekening intrekken',
      await WerkMetHetPlatform.as(actor).trekOndertekeningVanDeWmoIn(overDagen),
    ),
  );

/** De functie die nu (0) ondertekent, of die precies op die dag begint; null als er dan niets ingaat. */
export const DeOndertekenaarVanDeWmo = (overDagen: number) =>
  Question.about(`wie over ${overDagen} dagen een besluit van de Wmo ondertekent`, (actor) =>
    WerkMetHetPlatform.as(actor).ondertekenaarVanDeWmo(overDagen),
  );
