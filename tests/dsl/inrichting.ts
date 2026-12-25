import { Interaction, Question } from '@serenity-js/core';
import { type InrichtingVanDeGemeente, WerkMetHetPlatform } from './poorten.ts';

// De inrichting van de gemeente bekijken (R-050; AUD-014), in domeintaal (screenplay). Geen HTTP- of browserdetails.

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
