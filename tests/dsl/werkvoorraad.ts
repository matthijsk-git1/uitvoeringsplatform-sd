import { Interaction, Question } from '@serenity-js/core';
import {
  type Auditregel,
  BeheerTestgegevens,
  type Teamrol,
  type UitkomstInzien,
  type UitkomstOppakken,
  WerkMetHetPlatform,
  type Werkvoorraadregel,
} from './poorten.ts';

// Taken en vragen in domeintaal (screenplay). Geen HTTP- of browserdetails (.claude/rules/testen.md).

/** Synthetische standaard als de specificatie geen meldingsdatum noemt (data-builder). */
export const STANDAARD_MELDINGSDATUM = '2026-11-02';

interface Waarneming {
  /** De laatst bekeken werkvoorraad of teamwerkvoorraad. */
  werkvoorraad?: readonly Werkvoorraadregel[];
  laatstePoging?: UitkomstInzien | UitkomstOppakken;
  laatsteOppakken?: UitkomstOppakken;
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

/** Een poging uit een andere DSL (het portaal), zodat de vraag naar de uitkomst ervan dezelfde blijft. */
export function legPogingVast(actor: Wie, uitkomst: UitkomstInzien): void {
  van(actor).laatstePoging = uitkomst;
}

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

const dagenGeledenAlsDag = (dagen: number): string => {
  const vandaag = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date());
  return new Date(Date.parse(`${vandaag}T00:00:00Z`) - dagen * 86_400_000).toISOString().slice(0, 10);
};

export const WijsMeldingToe = (
  melding: string,
  consulent: string,
  opties: { gemeente?: string; meldingsdatum?: string; dagenGeleden?: number } = {},
) =>
  Interaction.where(`#actor wijst ${melding} toe aan ${consulent}`, async (actor) => {
    const beheer = BeheerTestgegevens.as(actor);
    await beheer.wijsMeldingToe(
      opties.gemeente ?? beheer.gemeenteVan(consulent),
      melding,
      opties.dagenGeleden === undefined
        ? (opties.meldingsdatum ?? STANDAARD_MELDINGSDATUM)
        : dagenGeledenAlsDag(opties.dagenGeleden),
      consulent,
    );
  });

export const GeefOokDeRolConsulent = (medewerker: string) =>
  Interaction.where(`#actor geeft ${medewerker} ook de rol consulent`, (actor) =>
    BeheerTestgegevens.as(actor).werktOokAlsConsulent(medewerker),
  );

export const RichtTeamIn = (team: string, gemeente: string) =>
  Interaction.where(`#actor richt ${team} in bij ${gemeente}`, (actor) =>
    BeheerTestgegevens.as(actor).teamBestaat(team, gemeente),
  );

export const MaakLid = (medewerker: string, team: string, rol: Teamrol) =>
  Interaction.where(`#actor maakt ${medewerker} ${rol} in ${team}`, (actor) =>
    BeheerTestgegevens.as(actor).wordtLid(medewerker, team, rol),
  );

export const HaalUitTeam = (medewerker: string, team: string) =>
  Interaction.where(`#actor haalt ${medewerker} uit ${team}`, (actor) =>
    BeheerTestgegevens.as(actor).verlaatTeam(medewerker, team),
  );

/**
 * Een melding bij een team, toegewezen aan een consulent of aan niemand (null). Zonder
 * meldingsdatum de synthetische standaard; Cucumber geeft null voor een optionele groep die niet
 * voorkomt.
 */
export const LegMeldingBijTeam = (
  melding: string,
  team: string,
  consulent: string | null,
  meldingsdatum?: string | null,
  afgerond = false,
) =>
  Interaction.where(`#actor legt ${melding} bij ${team}${afgerond ? ', afgerond' : ''}`, (actor) =>
    BeheerTestgegevens.as(actor).legMeldingBijTeam(
      melding,
      meldingsdatum ?? STANDAARD_MELDINGSDATUM,
      team,
      consulent,
      afgerond,
    ),
  );

export const BekijkDeTeamwerkvoorraad = () =>
  Interaction.where('#actor bekijkt de teamwerkvoorraad', async (actor) => {
    van(actor).werkvoorraad = await WerkMetHetPlatform.as(actor).teamwerkvoorraad(scenario.peildatum);
  });

export const ProbeerMeldingOpTePakken = (melding: string) =>
  Interaction.where(`#actor probeert ${melding} op te pakken`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).pakOp(melding);
    van(actor).laatsteOppakken = uitkomst;
    van(actor).laatstePoging = uitkomst;
  });

export const BekijkDeWerkvoorraad = () =>
  Interaction.where('#actor bekijkt de werkvoorraad', async (actor) => {
    van(actor).werkvoorraad = await WerkMetHetPlatform.as(actor).werkvoorraad(scenario.peildatum);
  });

export const ProbeerMeldingTeBekijken = (melding: string) =>
  Interaction.where(`#actor probeert ${melding} te bekijken`, async (actor) => {
    van(actor).laatstePoging = await WerkMetHetPlatform.as(actor).bekijkMelding(melding);
  });

export const PakMeldingOp = (melding: string) =>
  Interaction.where(`#actor pakt ${melding} op`, async (actor) => {
    van(actor).laatsteOppakken = await WerkMetHetPlatform.as(actor).pakOp(melding);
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
    return (
      volgorde.includes(eerste) && volgorde.includes(tweede) && volgorde.indexOf(eerste) < volgorde.indexOf(tweede)
    );
  });

export const TermijnstatusVan = (melding: string) =>
  Question.about(`de termijnstatus van ${melding}`, (actor) => regel(actor, melding).termijnstatus ?? '(geen)');

/** De uiterste datum van het onderzoek in de laatst bekeken werkvoorraad of teamwerkvoorraad (R-001). */
export const EinddatumVan = (melding: string) =>
  Question.about(
    `de uiterste datum van het onderzoek van ${melding}`,
    (actor) => regel(actor, melding).einddatum ?? '(geen)',
  );

/** Welke termijn loopt: `beslistermijn` met een aanvraag (R-027). */
export const TermijnVan = (melding: string) =>
  Question.about(`de termijn die loopt bij ${melding}`, (actor) => regel(actor, melding).termijn ?? '(geen)');

/** Wie er volgens de laatst bekeken lijst aan zet is (R-004). */
export const WieAanZetIsBij = (melding: string) =>
  Question.about(`op wie ${melding} wacht`, (actor) => regel(actor, melding).wachtOp);

/** Wanneer en hoe de melding is afgerond, volgens de lijst Afgerond (R-004); null als ze er niet in staat. */
export const AfgerondVolgensDeLijst = (melding: string) =>
  Question.about(`${melding} in de lijst Afgerond`, async (actor) => {
    const gevonden = (await WerkMetHetPlatform.as(actor).afgerondeZaken()).find((z) => z.melding === melding);
    return gevonden ? { afgerondOp: gevonden.afgerondOp, wijze: gevonden.wijze } : null;
  });

/** Alles wat de regel van de melding toont. */
export const TekstVanDeRegel = (melding: string) =>
  Question.about(`wat de regel van ${melding} toont`, (actor) => regel(actor, melding).tekst);

export const UitlegBij = (melding: string) =>
  Question.about(`de uitleg bij ${melding}`, (actor) => regel(actor, melding).uitleg);

export const UitkomstVanDePoging = () =>
  Question.about('de uitkomst van de poging', (actor) => {
    const uitkomst = van(actor).laatstePoging;
    if (!uitkomst) throw new Error(`${actor.name} heeft nog niets geprobeerd`);
    return uitkomst;
  });

export const UitkomstVanHetOppakken = () =>
  Question.about('de uitkomst van het oppakken', (actor) => {
    const uitkomst = van(actor).laatsteOppakken;
    if (!uitkomst) throw new Error(`${actor.name} heeft nog niets opgepakt`);
    return uitkomst;
  });

/** De status in de database van de gemeente van deze medewerker, buiten de gebruiker om. */
export const StatusVolgensDeGemeente = (medewerker: string, melding: string) =>
  Question.about(`de status van ${melding} in de gemeente van ${medewerker}`, (actor) => {
    const beheer = BeheerTestgegevens.as(actor);
    return beheer.statusVan(beheer.gemeenteVan(medewerker), melding);
  });

export const StatusVan = (melding: string) =>
  Question.about(`de status van ${melding}`, (actor) => WerkMetHetPlatform.as(actor).statusVan(melding));

type AuditregelZonderTijdstip = Omit<Auditregel, 'tijdstip'>;
const zonderTijdstip = ({ melding, handeling, doel }: Auditregel): AuditregelZonderTijdstip => ({
  melding,
  handeling,
  doel,
});
const regelsOver = async (
  beheer: BeheerTestgegevens,
  gemeente: string,
  consulent: string,
  melding: string,
): Promise<readonly Auditregel[]> =>
  (await beheer.auditregels(gemeente, consulent)).filter((r) => r.melding === melding);

/** Wie, wat en waarom; het tijdstip verschilt per run en heeft een eigen vraag. */
export const AuditregelsOver = (gemeente: string, consulent: string, melding: string) =>
  Question.about(
    `de auditregels van ${gemeente} over ${consulent} en ${melding}`,
    async (actor): Promise<readonly AuditregelZonderTijdstip[]> =>
      (await regelsOver(BeheerTestgegevens.as(actor), gemeente, consulent, melding)).map(zonderTijdstip),
  );

/** De auditregels in de gemeente waar de consulent werkt. */
export const AuditregelsVanDeEigenGemeente = (consulent: string, melding: string) =>
  Question.about(
    `de auditregels over ${consulent} en ${melding} in de eigen gemeente`,
    async (actor): Promise<readonly AuditregelZonderTijdstip[]> => {
      const beheer = BeheerTestgegevens.as(actor);
      return (await regelsOver(beheer, beheer.gemeenteVan(consulent), consulent, melding)).map(zonderTijdstip);
    },
  );

/** Of elke auditregel over deze handeling een geldig tijdstip heeft (en er minstens één is). */
export const HeeftEenTijdstip = (consulent: string, melding: string, handeling: string) =>
  Question.about(`of de auditregel ${handeling} over ${melding} een tijdstip heeft`, async (actor) => {
    const beheer = BeheerTestgegevens.as(actor);
    const regels = (await regelsOver(beheer, beheer.gemeenteVan(consulent), consulent, melding)).filter(
      (r) => r.handeling === handeling,
    );
    return regels.length > 0 && regels.every((r) => r.tijdstip instanceof Date && !Number.isNaN(r.tijdstip.getTime()));
  });

/** De handelingen van een medewerker in de audittrail van een gemeente, over meldingen van dit scenario. */
export const HandelingenVan = (gemeente: string, medewerker: string) =>
  Question.about(
    `de handelingen van ${medewerker} in de audittrail van ${gemeente}`,
    async (actor): Promise<readonly string[]> =>
      (await BeheerTestgegevens.as(actor).auditregels(gemeente, medewerker)).map((r) => r.handeling),
  );
