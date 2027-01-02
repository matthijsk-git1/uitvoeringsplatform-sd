import { Interaction, Question } from '@serenity-js/core';
import { deAanvraag, onthoudMotivering } from './inkomen.ts';
import { BehandelBijstand, BeheerInkomenstestgegevens, VraagBijstandInHetPortaal } from './poorten-inkomen.ts';
import { vandaag } from './raadplegingen.ts';

// Taken en vragen voor bijzondere-bijstand-toekennen.feature (R-063 tot en met R-071 van inkomen), in domeintaal (screenplay): beoordelen, rekenen, toekennen,
// betalen, terugvorderen en sluiten. De aanvraag van het scenario onthoudt `./inkomen.ts`. Geen HTTP-, browser- of databasedetails.

const MOTIVERING = 'Synthetische motivering: uw inkomen is niet hoger dan het bedrag dat vrij blijft.';
const MOTIVERING_TERUG = 'Synthetische motivering: u kreeg dit deel van uw eigen bijdrage terug van de Raad.';

/** Zo lang mag het betaalproces erover doen. In het cluster doet het elke vijf seconden een stap, en zijn er drie (ADR-0049). */
const WACHT_OP_DE_BETALING_MS = 25_000;

const inCenten = (euro: number): number => euro * 100;
/** Zoals in een brief; zonder verschil tussen soorten witruimte. */
const inDeBrief = (euro: number): string => `€ ${euro},00`;
const staanIn = (tekst: string, delen: readonly string[]): boolean => {
  const opEenRegel = tekst.replace(/\s+/g, ' ');
  return delen.every((deel) => opEenRegel.includes(deel));
};

export const LegVastHoeDeGemeenteRekent = (gemeente: string) =>
  Interaction.where(`#actor legt vast hoe gemeente ${gemeente} bijzondere bijstand berekent`, (actor) =>
    BeheerInkomenstestgegevens.as(actor).legRekenbeleidVast(gemeente),
  );

export const BeoordeelMetEigenBijdrage = (euro: number) =>
  Interaction.where(`#actor beoordeelt een eigen bijdrage van ${euro} euro`, async (actor) => {
    const { aanvraag } = deAanvraag();
    await BehandelBijstand.as(actor).neemRaadsbesluitOver(aanvraag, inCenten(euro), vandaag());
    await BehandelBijstand.as(actor).beantwoordAllesMetJa(aanvraag);
  });

let berekend: number | undefined;
export const BerekenDeBijstand = () =>
  Interaction.where(`#actor berekent de bijzondere bijstand`, async (actor) => {
    berekend = undefined;
    berekend = await BehandelBijstand.as(actor).bereken(deAanvraag().aanvraag);
  });

/** In euro's. */
export const DeBerekendeBijstand = () =>
  Question.about('de berekende bijzondere bijstand', () => (berekend === undefined ? null : berekend / 100));

export const BiedToekenningAan = () =>
  Interaction.where(`#actor biedt een toekenning aan`, async (actor) => {
    await BehandelBijstand.as(actor).biedToekenningAan(deAanvraag().aanvraag, MOTIVERING);
    onthoudMotivering(MOTIVERING);
  });

export const DeToekenningMetDeBerekening = (euro: number) =>
  Question.about(`of het besluit ${euro} euro toekent, met de motivering en de berekening`, async (actor) => {
    const besluit = await VraagBijstandInHetPortaal.as(actor).besluitBij(deAanvraag().aanvraag);
    const bedrag = inDeBrief(euro);
    return staanIn(besluit?.tekst ?? '', [
      `kennen wij u ${bedrag} bijzondere bijstand toe`,
      MOTIVERING,
      `Uw eigen bijdrage voor de advocaat ${bedrag}`,
      `Dit blijft over ${bedrag}`,
    ]);
  });

export const GeefDeBetalingVrij = () =>
  Interaction.where(`#actor geeft de betaling van de bijzondere bijstand vrij`, (actor) =>
    BehandelBijstand.as(actor).geefBetalingVrij(deAanvraag().aanvraag),
  );

/** Wacht tot het betaalproces hoorde dat de betaling is uitgevoerd; anders hoe het er na het wachten mee staat. */
export const DeStandVanDeBetaling = () =>
  Question.about('hoe het met de betaling van de bijzondere bijstand staat', async (actor) => {
    const einde = Date.now() + WACHT_OP_DE_BETALING_MS;
    for (;;) {
      const stand = await BehandelBijstand.as(actor).betaalstand(deAanvraag().aanvraag);
      if (stand === 'uitgevoerd' || Date.now() >= einde) return stand;
      await new Promise((verder) => setTimeout(verder, 500));
    }
  });

export const AantalTeBeoordelenStukken = () =>
  Question.about('hoeveel nieuwe stukken er te beoordelen zijn', (actor) =>
    BehandelBijstand.as(actor).aantalTeBeoordelenStukken(deAanvraag().aanvraag),
  );

export const LegLagereEigenBijdrageVast = (eigenBijdrage: number, teruggave: number) =>
  Interaction.where(`#actor legt een eigen bijdrage van ${eigenBijdrage} euro en een teruggave vast`, async (actor) => {
    const { aanvraag } = deAanvraag();
    await BehandelBijstand.as(actor).neemNieuwRaadsbesluitOver(aanvraag, inCenten(eigenBijdrage), vandaag());
    await BehandelBijstand.as(actor).legTeruggaveVast(aanvraag, inCenten(teruggave), vandaag());
  });

export const BiedTerugvorderingAan = (euro: number) =>
  Interaction.where(`#actor biedt aan om ${euro} euro terug te vorderen`, (actor) =>
    BehandelBijstand.as(actor).biedTerugvorderingAan(deAanvraag().aanvraag, inCenten(euro), MOTIVERING_TERUG),
  );

export const DeTerugvorderingMetDeReden = (euro: number) =>
  Question.about(`of het latere besluit ${euro} euro terugvordert, met de reden`, async (actor) => {
    const besluit = await VraagBijstandInHetPortaal.as(actor).laterBesluitBij(deAanvraag().aanvraag);
    return staanIn(besluit?.tekst ?? '', [`U betaalt ${inDeBrief(euro)} binnen zes weken`, MOTIVERING_TERUG]);
  });

export const WatSluitenTegenhoudt = () =>
  Question.about('wat het sluiten van het dossier bijzondere bijstand tegenhoudt', (actor) =>
    BehandelBijstand.as(actor).watSluitenTegenhoudt(deAanvraag().aanvraag),
  );

export const SluitHetBijstandsdossier = () =>
  Interaction.where(`#actor sluit het dossier bijzondere bijstand`, (actor) =>
    BehandelBijstand.as(actor).sluitDossier(deAanvraag().aanvraag),
  );

export const StaatInDeEigenWerkvoorraad = () =>
  Question.about('of de aanvraag bijzondere bijstand in de eigen werkvoorraad staat', (actor) =>
    BehandelBijstand.as(actor).inDeEigenWerkvoorraad(deAanvraag().aanvraag),
  );
