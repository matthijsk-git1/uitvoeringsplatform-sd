import { type Handeling, werkplek } from './browser.ts';

// Het verslag (R-012, R-014, R-017), op `/meldingen/:id/verslag`. Het concept invullen en opslaan kan via het scherm
// (plan-werkplek-zaak-en-verslag.md, stap 2); de scenario's met het verslag staan nog in ALLEEN_VIA_DE_API
// (tests/scenarios.ts) tot delen en correcties er zijn (stap 3 en 4). Komt de browserrun bij een handeling die
// nog geen scherm heeft, dan faalt hij hardop. De handelingen hebben al de signatuur van de DSL; het scherm vult
// ze hier in, zonder de klasse te wijzigen.

const NOG_NIET_OP_HET_SCHERM = 'Het verslagscherm van de werkplek kan dit nog niet (ALLEEN_VIA_DE_API)';

const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const;

/**
 * Vult de genoemde onderwerpen in en maakt de andere leeg, en slaat op: hetzelfde als de API-driver, waar `PUT` het
 * hele concept vervangt. Dezelfde tekst en herkomst als de API-driver. De melding heet bij haar ID van de API.
 */
export const vulVerslagIn: Handeling<'vulVerslagIn'> = async (ingelogd, melding, letters) => {
  const pagina = await ingelogd();
  await pagina.goto(werkplek(`/meldingen/${encodeURIComponent(melding)}/verslag`));
  const geweigerd = pagina.getByRole('alert');
  await pagina.getByRole('region', { name: 'Onderwerp g' }).or(geweigerd).first().waitFor();
  if (await geweigerd.isVisible()) throw new Error('Het verslag is niet te zien: niet gevonden of niet toegewezen');

  for (const letter of LETTERS) {
    const ingevuld = letters.includes(letter);
    const onderwerp = pagina.getByRole('region', { name: `Onderwerp ${letter}` });
    await onderwerp
      .getByRole('textbox', { name: `Inhoud onderwerp ${letter}` })
      .fill(ingevuld ? `Synthetisch: de uitkomst van het onderzoek voor onderwerp ${letter}.` : '');
    await onderwerp.getByRole('checkbox', { name: `Niet van toepassing onderwerp ${letter}` }).uncheck();
    await onderwerp.getByRole('textbox', { name: `Herkomst onderwerp ${letter}` }).fill(ingevuld ? 'gesprek' : '');
  }
  await pagina.getByRole('button', { name: 'Opslaan' }).click();
  const opgeslagen = pagina.getByRole('status').getByText('Het concept is opgeslagen.');
  await opgeslagen.or(geweigerd).first().waitFor();
  // De tekst van een weigering is van het scherm en noemt geen inhoud van het verslag.
  if (!(await opgeslagen.isVisible())) throw new Error(`Opslaan is niet gelukt: ${await geweigerd.innerText()}`);
};

export const verstrekVerslag: Handeling<'verstrekVerslag'> = () => {
  throw new Error(NOG_NIET_OP_HET_SCHERM);
};

export const verwerkCorrectie: Handeling<'verwerkCorrectie'> = () => {
  throw new Error(NOG_NIET_OP_HET_SCHERM);
};

export const neemCorrectieNietOver: Handeling<'neemCorrectieNietOver'> = () => {
  throw new Error(NOG_NIET_OP_HET_SCHERM);
};

export const takenBij: Handeling<'takenBij'> = () => {
  throw new Error(NOG_NIET_OP_HET_SCHERM);
};
