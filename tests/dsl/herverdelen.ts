import { Interaction, Question } from '@serenity-js/core';
import { BeheerTestgegevens, type Taak, WerkMetHetPlatform } from './poorten.ts';
import { legPogingVast } from './werkvoorraad.ts';

// Taken en vragen voor herverdelen door de teamleider (R-010, R-022; ADR-0027), in domeintaal (screenplay). Geen
// HTTP- of browserdetails (.claude/rules/testen.md).

export const HerverdeelMelding = (melding: string, naar: string, reden: string) =>
  Interaction.where(`#actor herverdeelt ${melding} naar ${naar} met reden ${reden}`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).herverdeel(melding, naar, reden, null);
    if (uitkomst !== 'herverdeeld') throw new Error(`${melding} kon niet worden herverdeeld`);
  });

/** Een poging die kan worden geweigerd; zonder reden of toelichting is null. */
export const ProbeerTeHerverdelen = (
  melding: string,
  naar: string,
  reden: string | null,
  toelichting: string | null = null,
) =>
  Interaction.where(`#actor probeert ${melding} te herverdelen naar ${naar}`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).herverdeel(melding, naar, reden, toelichting);
    legPogingVast(actor, uitkomst === 'geweigerd' ? 'geweigerd' : 'getoond');
  });

// Naar een ander team van hetzelfde domein (R-010, AUD-017).

export const DraagMeldingAanAnderTeamOver = (melding: string, team: string, reden: string) =>
  Interaction.where(`#actor draagt ${melding} over aan ${team} met reden ${reden}`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).draagAanAnderTeamOver(melding, team, reden);
    if (uitkomst !== 'overgedragen') throw new Error(`${melding} kon niet worden overgedragen aan ${team}`);
  });

export const ProbeerZonderRedenAanAnderTeamOverTeDragen = (melding: string, team: string) =>
  Interaction.where(`#actor probeert ${melding} zonder reden over te dragen aan ${team}`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).draagAanAnderTeamOver(melding, team, null);
    legPogingVast(actor, uitkomst === 'geweigerd' ? 'geweigerd' : 'getoond');
  });

/** Of de melding bij dit team ligt en nog bij geen consulent, buiten de gebruiker om. */
export const LigtZonderConsulentBij = (melding: string, team: string) =>
  Question.about(`of ${melding} zonder consulent bij ${team} ligt`, (actor) =>
    BeheerTestgegevens.as(actor).ligtZonderConsulentBij(melding, team),
  );

/** Of de melding aan de consulent is toegewezen, buiten de gebruiker om. */
export const IsToegewezenAan = (melding: string, consulent: string) =>
  Question.about(`of ${melding} is toegewezen aan ${consulent}`, (actor) =>
    BeheerTestgegevens.as(actor).isToegewezenAan(melding, consulent),
  );

/** De taak voor de overdracht van de melding, zoals de consulent die ziet (ADR-0029). */
export const TaakVoorDeOverdracht = (melding: string) =>
  Question.about(
    `de taak voor de overdracht van ${melding}`,
    async (actor): Promise<Omit<Taak, 'correctieverzoek'>> => {
      const taak = (await WerkMetHetPlatform.as(actor).takenBij(melding)).find((t) => t.soort === 'overdracht');
      if (!taak) throw new Error(`Geen taak voor de overdracht van ${melding}`);
      return { soort: taak.soort, status: taak.status, vanMij: taak.vanMij };
    },
  );

/**
 * Hoeveel open taken voor de overdracht van de melding de consulent in Mijn taken ziet (W7, ADR-0029). Niet via de
 * zaak: die openen schrijft een raadpleging op de melding, en overdragen.feature toetst daarna dat er niets over een
 * afgeronde melding in de audittrail staat (GC-047).
 */
export const OpenTakenVoorDeOverdracht = (melding: string) =>
  Question.about(`de open taken voor de overdracht van ${melding}`, async (actor) =>
    WerkMetHetPlatform.as(actor).openOverdrachtenInMijnTaken(melding),
  );

/** Van wie de melding kwam, per open taak voor de overdracht in Mijn taken (R-010, AUD-067). */
export const VorigeConsulentenBijDeOverdracht = (melding: string) =>
  Question.about(`de vorige consulent bij de overdracht van ${melding}`, async (actor) =>
    WerkMetHetPlatform.as(actor).vorigeConsulentenInMijnTaken(melding),
  );
