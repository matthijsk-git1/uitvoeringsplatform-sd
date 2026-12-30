import { Interaction, Question } from '@serenity-js/core';
import { BeheerTestgegevens, type StapVanHetTeam, WerkMetHetPlatform, type ZaakInDeStap } from './poorten.ts';
import { legPogingVast, scenario } from './werkvoorraad.ts';

// Taken en vragen voor waar het werk ligt (R-083 en R-086, ADR-0053), in domeintaal (screenplay). Geen HTTP- of browserdetails
// (.claude/rules/testen.md).

type Wie = { readonly name: string };
const stappen = new WeakMap<Wie, readonly StapVanHetTeam[]>();
const zaken = new WeakMap<Wie, readonly ZaakInDeStap[]>();

const gezien = <T>(waar: WeakMap<Wie, readonly T[]>, actor: Wie): readonly T[] => {
  const gevonden = waar.get(actor);
  if (!gevonden) throw new Error(`${actor.name} heeft nog niet bekeken waar het werk ligt`);
  return gevonden;
};

/** Per getal een zaak die klaar is, met een onderzoek van zo veel dagen. */
export const LegKlareZakenBijTeam = (team: string, bekendOp: string, onderzoeksdagen: readonly number[]) =>
  Interaction.where(`#actor legt ${onderzoeksdagen.length} zaken die klaar zijn bij ${team}`, (actor) =>
    BeheerTestgegevens.as(actor).legKlareZakenBijTeam(team, bekendOp, onderzoeksdagen),
  );

export const BekijkWaarHetWerkLigt = (team: string) =>
  Interaction.where(`#actor bekijkt waar het werk van ${team} ligt`, async (actor) => {
    stappen.set(actor, await WerkMetHetPlatform.as(actor).stappenVanHetTeam(team, scenario.peildatum));
  });

export const BekijkDeZakenInDeStap = (team: string, stap: string) =>
  Interaction.where(`#actor bekijkt de zaken van ${team} in de stap ${stap}`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).zakenInDeStap(team, stap, scenario.peildatum);
    if (uitkomst === 'geweigerd') throw new Error(`${actor.name} mag de zaken van ${team} niet zien`);
    zaken.set(actor, uitkomst);
  });

export const ProbeerDeZakenInDeStapTeBekijken = (team: string, stap: string) =>
  Interaction.where(`#actor probeert de zaken van ${team} in de stap ${stap} te bekijken`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).zakenInDeStap(team, stap, scenario.peildatum);
    legPogingVast(actor, uitkomst === 'geweigerd' ? 'geweigerd' : 'getoond');
  });

const stapVan = (actor: Wie, stap: string): StapVanHetTeam => {
  const gevonden = gezien(stappen, actor).find((s) => s.stap === stap);
  if (!gevonden) throw new Error(`De stap ${stap} staat er niet bij`);
  return gevonden;
};

/** Hoelang de stap duurde bij wat klaar is; null als dat te weinig zaken zijn. */
export const DuurVanDeStap = (stap: string) =>
  Question.about(`hoelang de stap ${stap} duurde`, (actor) => stapVan(actor, stap).duurde);

/** Hoeveel zaken er in de stap liggen, en hoeveel dagen de langst wachtende er al ligt (null als er niets ligt). */
export const StandVanDeStap = (stap: string) =>
  Question.about(`wat er in de stap ${stap} ligt`, (actor) => {
    const { aantal, langstWachtend } = stapVan(actor, stap);
    return { aantal, langstWachtend };
  });

export const ZakenInDeStap = () =>
  Question.about('de zaken in de stap, van boven naar beneden', (actor) =>
    gezien(zaken, actor).map(({ melding, dagen }) => ({ melding, dagen })),
  );

/** Alles wat er bij de zaken in de stap staat. */
export const TekstBijDeZakenInDeStap = () =>
  Question.about('wat er bij de zaken in de stap staat', (actor) =>
    gezien(zaken, actor)
      .map((z) => z.tekst)
      .join('\n'),
  );

/** De auditregels van een medewerker over een team, handeling en doel. `gemeente` is null voor de eigen gemeente. */
export const AuditOverDeStappenVan = (gemeente: string | null, medewerker: string, team: string) =>
  Question.about(`de auditregels van ${medewerker} over ${team}`, async (actor) => {
    const beheer = BeheerTestgegevens.as(actor);
    const regels = await beheer.auditOverBeheer(gemeente ?? beheer.gemeenteVan(medewerker), medewerker, { team });
    return regels.map(({ handeling, doel }) => ({ handeling, doel }));
  });
