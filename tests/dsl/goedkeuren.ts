import { Interaction, Question } from '@serenity-js/core';
import { legVast, moetLukken } from './beheer.ts';
import {
  type Controlewoord,
  type Voorstelonderwerp,
  type VoorstelVoorDeBeheerder,
  WerkMetHetPlatform,
} from './poorten.ts';

// Een voorstel om een controle uit te zetten of om het beleid voor bijzondere bijstand te wijzigen doen, en beoordelen (R-079 en R-080, ADR-0052), in domeintaal (screenplay). Geen HTTP- of browserdetails.

/** "Het voorstel" is dat van dit scenario: waarover, en waarom. */
let voorstel: { onderwerp: Voorstelonderwerp; waarom: string } | undefined;
export const nieuwScenario = (): void => {
  voorstel = undefined;
};
function ditVoorstel(): { onderwerp: Voorstelonderwerp; waarom: string } {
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
      voorstel = { onderwerp: controle, waarom: WAAROM };
    },
  );

export const StelNieuwBeleidVoor = (draagkracht: number, overMaanden: number) =>
  Interaction.where(
    `#actor stelt voor de draagkracht over ${overMaanden} maanden op ${draagkracht}% te zetten`,
    async (actor) => {
      moetLukken(
        actor,
        'nieuw beleid voorstellen',
        await WerkMetHetPlatform.as(actor).stelBeleidVoor(draagkracht, overMaanden, WAAROM),
      );
      voorstel = { onderwerp: 'beleid', waarom: WAAROM };
    },
  );

/** In procenten, zoals de beheerder het ziet; null zonder beleid. */
export const DeDraagkrachtInHetBeleid = (overMaanden: number) =>
  Question.about(`de draagkracht in het beleid over ${overMaanden} maanden`, (actor) =>
    WerkMetHetPlatform.as(actor).draagkrachtInHetBeleid(overMaanden),
  );

export const TrekHetVoorstelIn = () =>
  Interaction.where('#actor trekt het voorstel in', async (actor) =>
    moetLukken(
      actor,
      'het voorstel intrekken',
      await WerkMetHetPlatform.as(actor).trekVoorstelIn(ditVoorstel().onderwerp),
    ),
  );

export const KeurHetVoorstelGoed = () =>
  Interaction.where('#actor keurt het voorstel goed', async (actor) =>
    moetLukken(
      actor,
      'het voorstel goedkeuren',
      await WerkMetHetPlatform.as(actor).keurVoorstelGoed(ditVoorstel().onderwerp),
    ),
  );

export const ProbeerHetVoorstelGoedTeKeuren = () =>
  Interaction.where('#actor probeert het voorstel goed te keuren', async (actor) =>
    legVast(actor, await WerkMetHetPlatform.as(actor).keurVoorstelGoed(ditVoorstel().onderwerp)),
  );

export const WijsHetVoorstelAf = (reden: string) =>
  Interaction.where(`#actor wijst het voorstel af: ${reden}`, async (actor) =>
    moetLukken(
      actor,
      'het voorstel afwijzen',
      await WerkMetHetPlatform.as(actor).wijsVoorstelAf(ditVoorstel().onderwerp, reden),
    ),
  );

/** Wat de goedkeurder hierover op de lijst heeft: wie het voorstelt en waarom, of null als er niets wacht. */
export const HetVoorstelOpDeLijst = (onderwerp: Voorstelonderwerp) =>
  Question.about(`het voorstel over ${onderwerp} dat op een oordeel wacht`, (actor) =>
    WerkMetHetPlatform.as(actor).openVoorstel(onderwerp),
  );

export const WaaroverHetVoorstelGaat = () =>
  Question.about('waar het voorstel over gaat', () => ditVoorstel().onderwerp);

export const DeRedenVanHetVoorstel = () => Question.about('de reden van het voorstel', () => ditVoorstel().waarom);

/** Wat de beheerder ziet over het laatste voorstel. */
export const HetVoorstelVolgensDeBeheerder = () =>
  Question.about('wat er met het voorstel gebeurde', async (actor): Promise<VoorstelVoorDeBeheerder> => {
    const gezien = await WerkMetHetPlatform.as(actor).laatsteVoorstel(ditVoorstel().onderwerp);
    if (gezien === null) throw new Error(`${actor.name} ziet geen voorstel`);
    return gezien;
  });
