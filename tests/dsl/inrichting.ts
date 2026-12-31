import { randomInt } from 'node:crypto';
import { Interaction, Question } from '@serenity-js/core';
import { legVast, moetLukken } from './beheer.ts';
import {
  BeheerTestgegevens,
  type Controlewoord,
  type Formuliergebruik,
  type InrichtingVanDeGemeente,
  WerkMetHetPlatform,
} from './poorten.ts';

// De inrichting van de gemeente bekijken (R-050; AUD-014) en wijzigen wie een besluit ondertekent (R-074), welke aanbieder welke
// hulp levert (R-075), hoe een team verdeelt (R-076), welk team een wijk heeft (R-082), of er geteld wordt welke schermen gebruikt worden (R-087), vanaf hoeveel dagen het onderzoek op "let op" staat (R-077) en welke controles er aan staan
// (R-078), in domeintaal (screenplay). Geen HTTP- of browserdetails.

/** Per scenario: wat elke beheerder zag. */
const gezien = new Map<string, InrichtingVanDeGemeente>();
/** De naam van de aanbieder die in dit scenario is toegevoegd. */
let nieuweAanbieder: string | undefined;
export const nieuwScenario = (): void => {
  gezien.clear();
  nieuweAanbieder = undefined;
};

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

// --- Welke aanbieder welke hulp levert (R-075) ---

/** Een verzonnen AGB-code die alleen in dit scenario voorkomt (LES-0011), met 00 vooraan zoals de andere synthetische aanbieders. */
const verzonnenAgbCode = (): string => `00${String(randomInt(1_000_000)).padStart(6, '0')}`;

export const VoegEenAanbiederToe = () =>
  Interaction.where('#actor voegt een aanbieder toe', async (actor) => {
    const agbCode = verzonnenAgbCode();
    nieuweAanbieder = `Aanbieder ${agbCode} (synthetisch)`;
    moetLukken(
      actor,
      'een aanbieder toevoegen',
      await WerkMetHetPlatform.as(actor).voegAanbiederToe(nieuweAanbieder, agbCode),
    );
  });

export const DieAanbiederInHetAanbod = () =>
  Question.about('of die aanbieder in het aanbod staat', async (actor) => {
    if (nieuweAanbieder === undefined) throw new Error('Er is in dit scenario geen aanbieder toegevoegd');
    return (await WerkMetHetPlatform.as(actor).aanbiedersInHetAanbod()).includes(nieuweAanbieder);
  });

export const LegDeProductcodeVast = (voorziening: string, code: string, overDagen: number) =>
  Interaction.where(`#actor geeft ${voorziening} over ${overDagen} dagen productcode ${code}`, async (actor) =>
    moetLukken(
      actor,
      'de productcode vastleggen',
      await WerkMetHetPlatform.as(actor).wijzigProductcode(voorziening, code, overDagen),
    ),
  );

export const ProbeerDeProductcodeVastTeLeggen = (voorziening: string, code: string, overDagen: number) =>
  Interaction.where(
    `#actor probeert ${voorziening} over ${overDagen} dagen productcode ${code} te geven`,
    async (actor) => legVast(actor, await WerkMetHetPlatform.as(actor).wijzigProductcode(voorziening, code, overDagen)),
  );

export const TrekDeProductwijzigingIn = (voorziening: string, overDagen: number) =>
  Interaction.where(`#actor trekt de wijziging van ${voorziening} van over ${overDagen} dagen in`, async (actor) =>
    moetLukken(
      actor,
      'de geplande wijziging intrekken',
      await WerkMetHetPlatform.as(actor).trekProductwijzigingIn(voorziening, overDagen),
    ),
  );

/** De productcode van nu (0), of die precies op die dag ingaat; null als er dan niets ingaat. */
export const DeProductcodeVan = (voorziening: string, overDagen: number) =>
  Question.about(`de productcode van ${voorziening} over ${overDagen} dagen`, (actor) =>
    WerkMetHetPlatform.as(actor).productcodeVan(voorziening, overDagen),
  );

// --- Hoe een team nieuwe meldingen verdeelt (R-076) ---

/** Zonder team: het team dat de meldingen uit het portaal krijgt. */
export const LaatOpAantalZakenVerdelen = (team: string | null, overDagen: number) =>
  Interaction.where(
    `#actor laat ${team ?? 'het portaalteam'} over ${overDagen} dagen op aantal zaken verdelen`,
    async (actor) =>
      moetLukken(
        actor,
        'de verdeelregel vastleggen',
        await WerkMetHetPlatform.as(actor).verdeelOpAantalZaken(team, overDagen),
      ),
  );

export const ProbeerOpAantalZakenTeLatenVerdelen = (team: string, overDagen: number) =>
  Interaction.where(
    `#actor probeert ${team} over ${overDagen} dagen op aantal zaken te laten verdelen`,
    async (actor) => legVast(actor, await WerkMetHetPlatform.as(actor).verdeelOpAantalZaken(team, overDagen)),
  );

export const TrekDeNieuweVerdeelregelIn = (team: string, overDagen: number) =>
  Interaction.where(`#actor trekt de verdeelregel van ${team} van over ${overDagen} dagen in`, async (actor) =>
    moetLukken(
      actor,
      'de geplande verdeelregel intrekken',
      await WerkMetHetPlatform.as(actor).trekVerdelingIn(team, overDagen),
    ),
  );

/** Hoe het team nu (0) verdeelt, of wat er precies op die dag ingaat; null als er dan niets ingaat. */
export const DeVerdelingVan = (team: string, overDagen: number) =>
  Question.about(`hoe ${team} over ${overDagen} dagen verdeelt`, (actor) =>
    WerkMetHetPlatform.as(actor).verdelingVan(team, overDagen),
  );

export const DeVerdelingVanHetEigenTeam = (team: string) =>
  Question.about(`hoe het eigen team ${team} verdeelt`, (actor) =>
    WerkMetHetPlatform.as(actor).verdelingVanEigenTeam(team),
  );

// --- Welk team een wijk heeft (R-082) ---

export const KoppelDeWijkAanEenTeam = (inwoner: string, team: string, overDagen: number) =>
  Interaction.where(`#actor koppelt de wijk van ${inwoner} over ${overDagen} dagen aan ${team}`, async (actor) =>
    moetLukken(
      actor,
      'de wijk aan een team koppelen',
      await WerkMetHetPlatform.as(actor).koppelWijkAanTeam(team, overDagen),
    ),
  );

export const ProbeerDeWijkAanEenTeamTeKoppelen = (inwoner: string, team: string, overDagen: number) =>
  Interaction.where(
    `#actor probeert de wijk van ${inwoner} over ${overDagen} dagen aan ${team} te koppelen`,
    async (actor) => legVast(actor, await WerkMetHetPlatform.as(actor).koppelWijkAanTeam(team, overDagen)),
  );

export const LigtDoorDeWijkBijHetTeam = (melding: string) =>
  Question.about(`of ${melding} door de wijk bij het team ligt`, (actor) =>
    WerkMetHetPlatform.as(actor).ligtDoorDeWijkBijHetTeam(melding),
  );

// --- Of er geteld wordt welke schermen gebruikt worden (R-087) ---

export const ZorgVoorGenoegConsulenten = (gemeente: string) =>
  Interaction.where(`#actor zorgt voor genoeg consulenten in ${gemeente}`, (actor) =>
    BeheerTestgegevens.as(actor).zijnGenoegConsulenten(gemeente),
  );

export const LaatDeGemeenteNietTellen = (gemeente: string) =>
  Interaction.where(`#actor zet het tellen in ${gemeente} uit`, (actor) =>
    BeheerTestgegevens.as(actor).zetGebruik(gemeente, null),
  );

export const ZetHetTellenVanHetGebruik = (aan: boolean) =>
  Interaction.where(`#actor zet het tellen van het gebruik ${aan ? 'aan' : 'uit'}`, async (actor) =>
    moetLukken(actor, 'het tellen veranderen', await WerkMetHetPlatform.as(actor).zetTellenVanGebruik(aan)),
  );

export const BeginAanEenContactmoment = () =>
  Interaction.where('#actor begint aan een contactmoment en legt het niet vast', (actor) =>
    WerkMetHetPlatform.as(actor).beginAanEenContactmoment(),
  );

/** Het tellen gebeurt naast het werk: de vraag wacht even tot er staat wat we verwachten, en geeft anders wat er wel staat. */
export const HetGebruikVanHetContactmoment = (verwacht: Formuliergebruik | null) =>
  Question.about('het gebruik van het contactmoment', (actor) =>
    WerkMetHetPlatform.as(actor).gebruikVanHetContactmoment((g) => JSON.stringify(g) === JSON.stringify(verwacht)),
  );

// --- Vanaf hoeveel dagen het onderzoek op "let op" staat (R-077) ---

export const LegDeSignaalgrensVast = (dagen: number, overDagen: number) =>
  Interaction.where(`#actor zet het onderzoek over ${overDagen} dagen bij ${dagen} dagen op "let op"`, async (actor) =>
    moetLukken(
      actor,
      'de signaalgrens vastleggen',
      await WerkMetHetPlatform.as(actor).wijzigSignaalgrensVanHetOnderzoek(dagen, overDagen),
    ),
  );

export const ProbeerDeSignaalgrensVastTeLeggen = (dagen: number, overDagen: number) =>
  Interaction.where(
    `#actor probeert het onderzoek over ${overDagen} dagen bij ${dagen} dagen op "let op" te zetten`,
    async (actor) =>
      legVast(actor, await WerkMetHetPlatform.as(actor).wijzigSignaalgrensVanHetOnderzoek(dagen, overDagen)),
  );

export const TrekDeNieuweSignaalgrensIn = (overDagen: number) =>
  Interaction.where(`#actor trekt de signaalgrens van over ${overDagen} dagen in`, async (actor) =>
    moetLukken(
      actor,
      'de geplande signaalgrens intrekken',
      await WerkMetHetPlatform.as(actor).trekSignaalgrensVanHetOnderzoekIn(overDagen),
    ),
  );

/** Bij hoeveel dagen het onderzoek nu (0) op "let op" staat, of wat er precies op die dag ingaat; null als er dan niets ingaat. */
export const DeSignaalgrensVanHetOnderzoek = (overDagen: number) =>
  Question.about(`de signaalgrens van het onderzoek over ${overDagen} dagen`, (actor) =>
    WerkMetHetPlatform.as(actor).signaalgrensVanHetOnderzoek(overDagen),
  );

// --- Welke controles er aan staan (R-078) ---

export const ZetDeControleAan = (controle: Controlewoord, overDagen: number) =>
  Interaction.where(`#actor zet de controle ${controle} over ${overDagen} dagen aan`, async (actor) =>
    moetLukken(actor, 'de controle aanzetten', await WerkMetHetPlatform.as(actor).zetControleAan(controle, overDagen)),
  );

export const ProbeerDeControleAanTeZetten = (controle: Controlewoord, overDagen: number) =>
  Interaction.where(`#actor probeert de controle ${controle} over ${overDagen} dagen aan te zetten`, async (actor) =>
    legVast(actor, await WerkMetHetPlatform.as(actor).zetControleAan(controle, overDagen)),
  );

/** Of de controle nu (0) aan staat, of precies op die dag aan of uit gaat; null als er dan niets ingaat. */
export const OfDeControleAanStaat = (controle: Controlewoord, overDagen: number) =>
  Question.about(`of de controle ${controle} over ${overDagen} dagen aan staat`, (actor) =>
    WerkMetHetPlatform.as(actor).controleStaatAan(controle, overDagen),
  );
