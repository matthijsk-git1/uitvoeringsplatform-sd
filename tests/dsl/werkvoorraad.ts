import { Interaction, Question } from '@serenity-js/core';
import { type Auditregel, BeheerTestgegevens, type UitkomstInzien, WerkMetHetPlatform, type Werkvoorraadregel } from './poorten.ts';

// Taken en vragen in domeintaal (screenplay). Geen HTTP- of browserdetails (.claude/rules/testen.md).

/** Synthetische standaard als de specificatie geen meldingsdatum noemt (data-builder). */
export const STANDAARD_MELDINGSDATUM = '2026-11-02';

interface Waarneming {
  werkvoorraad?: readonly Werkvoorraadregel[];
  laatstePoging?: UitkomstInzien;
}
// Een actor zoals Serenity hem aan taken en vragen geeft; alleen de naam is nodig.
type Wie = { readonly name: string };
const waarnemingen = new WeakMap<Wie, Waarneming>();
const van = (actor: Wie): Waarneming => {
  const bestaand = waarnemingen.get(actor);
  if (bestaand) return bestaand;
  const nieuw: Waarneming = {};
  waarnemingen.set(actor, nieuw);
  return nieuw;
};

/** Wat in een scenario geldt, los van een actor: de peildatum. */
export const scenario: { peildatum: string | undefined } = { peildatum: undefined };
export function nieuwScenario(): void {
  scenario.peildatum = undefined;
}

// Taken

export const ControleerGemeenten = (gemeenten: readonly string[]) =>
  Interaction.where(`#actor controleert dat ${gemeenten.join(' en ')} bestaan`, (actor) =>
    BeheerTestgegevens.as(actor).gemeentenBestaan(gemeenten),
  );

export const LegVast = (consulent: string, gemeente: string) =>
  Interaction.where(`#actor legt vast dat ${consulent} werkt voor ${gemeente}`, (actor) =>
    BeheerTestgegevens.as(actor).consulentWerktVoor(consulent, gemeente),
  );

export const WijsMeldingToe = (melding: string, consulent: string, opties: { gemeente?: string; meldingsdatum?: string } = {}) =>
  Interaction.where(`#actor wijst ${melding} toe aan ${consulent}`, async (actor) => {
    const beheer = BeheerTestgegevens.as(actor);
    await beheer.wijsMeldingToe(
      opties.gemeente ?? beheer.gemeenteVan(consulent),
      melding,
      opties.meldingsdatum ?? STANDAARD_MELDINGSDATUM,
      consulent,
    );
  });

export const BekijkDeWerkvoorraad = () =>
  Interaction.where('#actor bekijkt de werkvoorraad', async (actor) => {
    van(actor).werkvoorraad = await WerkMetHetPlatform.as(actor).werkvoorraad(scenario.peildatum);
  });

export const ProbeerMeldingTeBekijken = (melding: string) =>
  Interaction.where(`#actor probeert ${melding} te bekijken`, async (actor) => {
    van(actor).laatstePoging = await WerkMetHetPlatform.as(actor).bekijkMelding(melding);
  });

// Vragen

const werkvoorraadVan = (actor: Wie): readonly Werkvoorraadregel[] => {
  const werkvoorraad = van(actor).werkvoorraad;
  if (!werkvoorraad) throw new Error(`${actor.name} heeft de werkvoorraad nog niet bekeken`);
  return werkvoorraad;
};
const regel = (actor: Wie, melding: string): Werkvoorraadregel => {
  const gevonden = werkvoorraadVan(actor).find((r) => r.melding === melding);
  if (!gevonden) throw new Error(`${melding} staat niet in de werkvoorraad van ${actor.name}`);
  return gevonden;
};

export const MeldingenInDeWerkvoorraad = () =>
  Question.about('de meldingen in de werkvoorraad', (actor) => werkvoorraadVan(actor).map((r) => r.melding));

export const StaatBoven = (eerste: string, tweede: string) =>
  Question.about(`of ${eerste} boven ${tweede} staat`, (actor) => {
    const volgorde = werkvoorraadVan(actor).map((r) => r.melding);
    return volgorde.includes(eerste) && volgorde.includes(tweede) && volgorde.indexOf(eerste) < volgorde.indexOf(tweede);
  });

export const TermijnstatusVan = (melding: string) =>
  Question.about(`de termijnstatus van ${melding}`, (actor) => regel(actor, melding).termijnstatus ?? '(geen)');

export const UitlegBij = (melding: string) => Question.about(`de uitleg bij ${melding}`, (actor) => regel(actor, melding).uitleg);

export const UitkomstVanDePoging = () =>
  Question.about('de uitkomst van de poging', (actor) => {
    const uitkomst = van(actor).laatstePoging;
    if (!uitkomst) throw new Error(`${actor.name} heeft nog niets geprobeerd`);
    return uitkomst;
  });

export const AuditregelsOver = (gemeente: string, consulent: string, melding: string) =>
  Question.about(`de auditregels van ${gemeente} over ${consulent} en ${melding}`, async (actor): Promise<readonly Auditregel[]> =>
    (await BeheerTestgegevens.as(actor).auditregels(gemeente, consulent)).filter((r) => r.melding === melding),
  );
