import { Interaction, Question } from '@serenity-js/core';
import { legVast, moetLukken } from './beheer.ts';
import { type Controlewoord, type VoorstelVoorDeBeheerder, WerkMetHetPlatform } from './poorten.ts';

// Een voorstel om een controle uit te zetten doen, en beoordelen (R-079, ADR-0052), in domeintaal (screenplay). Geen HTTP- of browserdetails.

/** "Het voorstel" is dat van dit scenario: over welke controle, en waarom. */
let voorstel: { controle: Controlewoord; waarom: string } | undefined;
export const nieuwScenario = (): void => {
  voorstel = undefined;
};
function ditVoorstel(): { controle: Controlewoord; waarom: string } {
  if (voorstel === undefined) throw new Error('Er is in dit scenario geen voorstel gedaan');
  return voorstel;
}

/** De reden die de beheerder geeft: verzonnen, zonder inwoners. */
const WAAROM = 'De afspraak hierover verandert (synthetisch).';

export const StelVoorOmUitTeZetten = (controle: Controlewoord, overDagen: number) =>
  Interaction.where(
    `#actor stelt voor de controle ${controle} over ${overDagen} dagen uit te zetten`,
    async (actor) => {
      moetLukken(
        actor,
        'een voorstel doen',
        await WerkMetHetPlatform.as(actor).stelUitzettenVoor(controle, overDagen, WAAROM),
      );
      voorstel = { controle, waarom: WAAROM };
    },
  );

export const TrekHetVoorstelIn = () =>
  Interaction.where('#actor trekt het voorstel in', async (actor) =>
    moetLukken(
      actor,
      'het voorstel intrekken',
      await WerkMetHetPlatform.as(actor).trekVoorstelIn(ditVoorstel().controle),
    ),
  );

export const KeurHetVoorstelGoed = () =>
  Interaction.where('#actor keurt het voorstel goed', async (actor) =>
    moetLukken(
      actor,
      'het voorstel goedkeuren',
      await WerkMetHetPlatform.as(actor).keurVoorstelGoed(ditVoorstel().controle),
    ),
  );

export const ProbeerHetVoorstelGoedTeKeuren = () =>
  Interaction.where('#actor probeert het voorstel goed te keuren', async (actor) =>
    legVast(actor, await WerkMetHetPlatform.as(actor).keurVoorstelGoed(ditVoorstel().controle)),
  );

export const WijsHetVoorstelAf = (reden: string) =>
  Interaction.where(`#actor wijst het voorstel af: ${reden}`, async (actor) =>
    moetLukken(
      actor,
      'het voorstel afwijzen',
      await WerkMetHetPlatform.as(actor).wijsVoorstelAf(ditVoorstel().controle, reden),
    ),
  );

/** Wat de goedkeurder over deze controle op de lijst heeft: wie het voorstelt en waarom, of null als er niets wacht. */
export const HetVoorstelOpDeLijst = (controle: Controlewoord) =>
  Question.about(`het voorstel over ${controle} dat op een oordeel wacht`, (actor) =>
    WerkMetHetPlatform.as(actor).openVoorstel(controle),
  );

export const DeRedenVanHetVoorstel = () => Question.about('de reden van het voorstel', () => ditVoorstel().waarom);

/** Wat de beheerder ziet over het laatste voorstel. */
export const HetVoorstelVolgensDeBeheerder = () =>
  Question.about('wat er met het voorstel gebeurde', async (actor): Promise<VoorstelVoorDeBeheerder> => {
    const gezien = await WerkMetHetPlatform.as(actor).laatsteVoorstel(ditVoorstel().controle);
    if (gezien === null) throw new Error(`${actor.name} ziet geen voorstel`);
    return gezien;
  });
