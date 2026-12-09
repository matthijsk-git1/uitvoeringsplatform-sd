import { Interaction, Question, type UsesAbilities } from '@serenity-js/core';
import { meldingVan } from './portaal.ts';
import {
  BeheerTestgegevens,
  type Correctie,
  GebruikHetPortaal,
  type Taak,
  type UitkomstVerstrekken,
  type VerslagVoorDeInwoner,
  WerkMetHetPlatform,
} from './poorten.ts';
import { legPogingVast } from './werkvoorraad.ts';

// Taken en vragen voor het verslag van het onderzoek en een correctie (R-012, R-014, R-017; ADR-0028, ADR-0029), in
// domeintaal (screenplay). Een verslag hoort bij de melding van een inwoner; de taken noemen die inwoner. Geen HTTP- of
// browserdetails (.claude/rules/testen.md).

export const ZEVEN_ONDERWERPEN = ['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const;
/** Zes van de zeven: onderwerp g blijft leeg. */
export const ZES_ONDERWERPEN = ['a', 'b', 'c', 'd', 'e', 'f'] as const;
/** Een synthetische uitleg van de consulent (testen.md). */
export const UITLEG = 'Synthetisch: het gesprek ging anders dan in het verzoek staat.';
const CORRECTIETEKST = 'Synthetisch: bij onderwerp a staat niet wat ik zei.';

// Per scenario, per inwoner: het verstrekte verslag, het laatste correctieverzoek en de laatste poging om het verslag
// bij de melding van die inwoner te verstrekken.
const verstrekt = new Map<string, { readonly verslag: string; readonly verstrektOp: string }>();
const correcties = new Map<string, string>();
const pogingen = new Map<string, UitkomstVerstrekken>();
export function nieuwScenario(): void {
  verstrekt.clear();
  correcties.clear();
  pogingen.clear();
}

const verstrektBij = (inwoner: string) => {
  const gevonden = verstrekt.get(inwoner);
  if (!gevonden) throw new Error(`Het verslag bij de melding van ${inwoner} is in dit scenario niet verstrekt`);
  return gevonden;
};
export const correctieVan = (inwoner: string): string => {
  const gevonden = correcties.get(inwoner);
  if (!gevonden) throw new Error(`${inwoner} heeft in dit scenario niet om een correctie gevraagd`);
  return gevonden;
};

/** Een verstrekking die een andere taak deed (zoals verstrekken "zoals geopend", versies.ts). */
export const onthoudVerstrekt = (
  inwoner: string,
  uitkomst: { readonly verslag: string; readonly verstrektOp: string },
) => {
  verstrekt.set(inwoner, uitkomst);
};

/** De dag in Nederland van een tijdstip (ISO). */
const dagInNederland = (tijdstip: string): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date(tijdstip));

// Taken

export const WijsDeMeldingToe = (inwoner: string, consulent: string) =>
  Interaction.where(`#actor wijst de melding van ${inwoner} toe aan ${consulent}`, (actor) =>
    BeheerTestgegevens.as(actor).wijsGemeldeMeldingToe(meldingVan(inwoner), consulent),
  );

export const VulHetVerslagIn = (inwoner: string, letters: readonly string[]) =>
  Interaction.where(
    `#actor vult ${letters.length} onderwerpen in van het verslag bij de melding van ${inwoner}`,
    (actor) => WerkMetHetPlatform.as(actor).vulVerslagIn(meldingVan(inwoner), letters),
  );

export const VerstrekHetVerslag = (inwoner: string) =>
  Interaction.where(`#actor verstrekt het verslag bij de melding van ${inwoner}`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).verstrekVerslag(meldingVan(inwoner));
    if ('geweigerd' in uitkomst) throw new Error(`Het verslag kon niet worden verstrekt: ${uitkomst.geweigerd}`);
    verstrekt.set(inwoner, uitkomst);
  });

export const ProbeerHetVerslagTeVerstrekken = (inwoner: string) =>
  Interaction.where(`#actor probeert het verslag bij de melding van ${inwoner} te verstrekken`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).verstrekVerslag(meldingVan(inwoner));
    pogingen.set(inwoner, uitkomst);
    legPogingVast(actor, 'geweigerd' in uitkomst ? 'geweigerd' : 'getoond');
  });

export const ProbeerHetVerslagTeLezen = (inwoner: string) =>
  Interaction.where(`#actor probeert het verslag bij de melding van ${inwoner} te lezen`, async (actor) => {
    const uitkomst = await GebruikHetPortaal.as(actor).leesVerslag(meldingVan(inwoner));
    legPogingVast(actor, uitkomst === 'geweigerd' ? 'geweigerd' : 'getoond');
  });

export const VraagOmEenCorrectie = () =>
  Interaction.where(`#actor vraagt om een correctie op het verslag`, async (actor) => {
    correcties.set(
      actor.name,
      await GebruikHetPortaal.as(actor).vraagCorrectie(meldingVan(actor.name), CORRECTIETEKST),
    );
  });

export const VerwerkDeCorrectie = (inwoner: string) =>
  Interaction.where(`#actor verwerkt de correctie van ${inwoner}`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).verwerkCorrectie(meldingVan(inwoner), correctieVan(inwoner));
    if (uitkomst !== 'afgehandeld') throw new Error('De correctie kon niet worden verwerkt');
  });

export const ProbeerDeCorrectieTeVerwerken = (inwoner: string) =>
  Interaction.where(`#actor probeert de correctie van ${inwoner} te verwerken`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).verwerkCorrectie(meldingVan(inwoner), correctieVan(inwoner));
    legPogingVast(actor, uitkomst === 'geweigerd' ? 'geweigerd' : 'getoond');
  });

export const NeemDeCorrectieNietOver = (inwoner: string) =>
  Interaction.where(`#actor neemt de correctie van ${inwoner} niet over, met een uitleg`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).neemCorrectieNietOver(
      meldingVan(inwoner),
      correctieVan(inwoner),
      UITLEG,
    );
    if (uitkomst !== 'afgehandeld') throw new Error('De correctie kon niet worden afgehandeld');
  });

// Vragen

/** Het verslag zoals de cliënt het in het portaal leest; met de cliënt als actor. */
export const HetVerslagInHetPortaal = (inwoner: string) =>
  Question.about(
    `het verslag bij de melding van ${inwoner} in het portaal`,
    (actor): Promise<VerslagVoorDeInwoner | 'geweigerd'> =>
      GebruikHetPortaal.as(actor).leesVerslag(meldingVan(inwoner)),
  );

const gelezen = async (actor: UsesAbilities, inwoner: string): Promise<VerslagVoorDeInwoner> => {
  const verslag = await GebruikHetPortaal.as(actor).leesVerslag(meldingVan(inwoner));
  if (verslag === 'geweigerd') throw new Error(`${inwoner} kan het verslag in het portaal niet lezen`);
  return verslag;
};

export const IngevuldeOnderwerpen = (inwoner: string) =>
  Question.about(
    `de ingevulde onderwerpen van het verslag van ${inwoner}`,
    async (actor) => (await gelezen(actor, inwoner)).ingevuld,
  );

export const VersieVanHetVerslag = (inwoner: string) =>
  Question.about(
    `de versie van het verslag van ${inwoner} in het portaal`,
    async (actor) => (await gelezen(actor, inwoner)).versie,
  );

/** Of het portaal dezelfde dag van verstrekken noemt als het verstrekken zelf (geen systeemklok). */
export const DagVanVerstrekkenKlopt = (inwoner: string) =>
  Question.about(
    `of het portaal de dag van verstrekken van het verslag van ${inwoner} noemt`,
    async (actor) =>
      dagInNederland((await gelezen(actor, inwoner)).verstrektOp) === dagInNederland(verstrektBij(inwoner).verstrektOp),
  );

/** De dag in Nederland waarop het verslag bij de melding van de inwoner in dit scenario werd verstrekt (R-013). */
export const dagVanVerstrekken = (inwoner: string): string => dagInNederland(verstrektBij(inwoner).verstrektOp);

/** Het ID van het verstrekte verslag, voor de audittrail. */
export const verslagVan = (inwoner: string): string => verstrektBij(inwoner).verslag;

/** Waarom het verstrekken werd geweigerd, in woorden: "leeg onderwerp g", "geen instemming" of "geen toegang". */
export const RedenVanDeWeigering = (inwoner: string) =>
  Question.about(`de reden van de weigering bij de melding van ${inwoner}`, () => {
    const uitkomst = pogingen.get(inwoner);
    if (!uitkomst || !('geweigerd' in uitkomst)) throw new Error(`Verstrekken bij ${inwoner} werd niet geweigerd`);
    return uitkomst.geweigerd === 'leeg onderwerp' ? `leeg onderwerp ${uitkomst.leeg.join(', ')}` : uitkomst.geweigerd;
  });

/** De taak voor het correctieverzoek van de inwoner, zoals de consulent die ziet (ADR-0029). */
export const TaakVoorDeCorrectie = (inwoner: string) =>
  Question.about(
    `de taak voor het correctieverzoek van ${inwoner}`,
    async (actor): Promise<Omit<Taak, 'correctieverzoek'>> => {
      const correctie = correctieVan(inwoner);
      const taak = (await WerkMetHetPlatform.as(actor).takenBij(meldingVan(inwoner))).find(
        (t) => t.correctieverzoek === correctie,
      );
      if (!taak) throw new Error(`Geen taak voor het correctieverzoek van ${inwoner}`);
      return { soort: taak.soort, status: taak.status, vanMij: taak.vanMij };
    },
  );

/** De afhandeling van het correctieverzoek, zoals de cliënt die in het portaal ziet. */
export const AfhandelingVanDeCorrectie = () =>
  Question.about('de afhandeling van het correctieverzoek', (actor): Promise<Correctie> =>
    GebruikHetPortaal.as(actor).correctie(meldingVan(actor.name), correctieVan(actor.name)),
  );
