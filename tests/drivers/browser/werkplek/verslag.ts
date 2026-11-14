import type { Page } from 'playwright';
import type { UitkomstVerstrekken } from '../../../dsl/poorten.ts';
import { legIdVast } from '../../context.ts';
import { type Handeling, type IngelogdePagina, werkplek } from './browser.ts';

// Het verslag (R-012, R-014, R-017), op `/meldingen/:id/verslag`. Het concept invullen en opslaan (stap 2) en delen
// met de inwoner (stap 3, plan-werkplek-zaak-en-verslag.md) kunnen via het scherm; de scenario's over een correctie
// staan nog in ALLEEN_VIA_DE_API (tests/scenarios.ts) tot stap 4. Komt de browserrun bij een handeling die nog geen
// scherm heeft, dan faalt hij hardop. De handelingen hebben al de signatuur van de DSL; het scherm vult ze hier in,
// zonder de klasse te wijzigen.

const NOG_NIET_OP_HET_SCHERM = 'Het verslagscherm van de werkplek kan dit nog niet (ALLEEN_VIA_DE_API; stap 4)';

const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const;

/** De fout die het scherm aan het veld van een leeg onderwerp zet na een weigering bij delen. */
const LEEG = 'Dit onderwerp is leeg.';

/**
 * Opent het verslag van de melding (bij haar ID van de API) en wacht tot de onderwerpen er staan; `geweigerd` als het
 * scherm zegt dat de melding niet gevonden of niet toegewezen is (de API gaf 404). Een andere fout, zoals een 500, is
 * geen weigering: dan faalt de driver hardop, zoals `leesVerslag` in het portaal (review #247, K2).
 */
async function openVerslag(ingelogd: IngelogdePagina, melding: string): Promise<Page | 'geweigerd'> {
  const pagina = await ingelogd();
  await pagina.goto(werkplek(`/meldingen/${encodeURIComponent(melding)}/verslag`));
  const alert = pagina.getByRole('alert');
  const geweigerd = alert.filter({ hasText: 'niet gevonden of niet aan jou toegewezen' });
  await pagina.getByRole('region', { name: 'Onderwerp g' }).or(alert).first().waitFor();
  if (await geweigerd.isVisible()) return 'geweigerd';
  if (await alert.first().isVisible())
    throw new Error(`Het verslag is niet te openen: ${await alert.first().innerText()}`);
  return pagina;
}

/**
 * Vult de genoemde onderwerpen in en maakt de andere leeg, en slaat op: hetzelfde als de API-driver, waar `PUT` het
 * hele concept vervangt. Dezelfde tekst en herkomst als de API-driver. De melding heet bij haar ID van de API.
 */
export const vulVerslagIn: Handeling<'vulVerslagIn'> = async (ingelogd, melding, letters) => {
  const pagina = await openVerslag(ingelogd, melding);
  if (pagina === 'geweigerd') throw new Error('Het verslag is niet te zien: niet gevonden of niet toegewezen');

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
  const geweigerd = pagina.getByRole('alert');
  const opgeslagen = pagina.getByRole('status').getByText('Het concept is opgeslagen.');
  await opgeslagen.or(geweigerd).first().waitFor();
  // De tekst van een weigering is van het scherm en noemt geen inhoud van het verslag.
  if (!(await opgeslagen.isVisible())) throw new Error(`Opslaan is niet gelukt: ${await geweigerd.innerText()}`);
};

/**
 * Deelt het opgeslagen verslag met de inwoner: de knop, dan de bevestiging. Het ID van het verslag en het tijdstip
 * staan niet op het scherm; de stap zoekt er de auditregel mee. De driver leest ze uit het antwoord van de API ([P] in
 * het plan, "Het ID van het verslag en het tijdstip"). Een weigering leest hij van het scherm: de fout aan het veld van
 * elk leeg onderwerp, of de zin over de instemming.
 */
export const verstrekVerslag: Handeling<'verstrekVerslag'> = async (ingelogd, melding) => {
  const pagina = await openVerslag(ingelogd, melding);
  if (pagina === 'geweigerd') return { geweigerd: 'geen toegang' };
  const delen = pagina.getByRole('button', { name: 'Delen met de inwoner' });
  if (!(await delen.isVisible())) throw new Error('Het verslag is al gedeeld: het scherm biedt geen knop om te delen');

  await delen.click();
  const verstrekken = `/api/meldingen/${encodeURIComponent(melding)}/verslag/verstrekken`;
  const [antwoord] = await Promise.all([
    pagina.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === verstrekken),
    pagina.getByRole('button', { name: 'Ja, delen' }).click(),
  ]);

  const gedeeld = pagina.getByRole('status').getByText(/^Het verslag is gedeeld met de inwoner/);
  const alGedeeld = pagina.getByRole('status').getByText(/^Het verslag was al gedeeld met de inwoner/);
  const geweigerd = pagina.getByRole('alert');
  await gedeeld.or(alGedeeld).or(geweigerd).first().waitFor();
  if (await gedeeld.isVisible()) return gelukt(await antwoord.json());
  // Al gedeeld kent de DSL niet als uitkomst; de API-driver faalt dan ook (409).
  if (await alGedeeld.isVisible()) throw new Error('Het verslag was al gedeeld met de inwoner');
  return weigering(pagina, geweigerd);
};

/** Het ID van het verslag en het tijdstip uit het antwoord van de API; het ID legt de driver vast voor de audit. */
function gelukt(lichaam: unknown): UitkomstVerstrekken {
  const { verslag, verstrektOp } = (lichaam ?? {}) as { verslag?: unknown; verstrektOp?: unknown };
  if (typeof verslag !== 'string' || typeof verstrektOp !== 'string') {
    throw new Error('Gedeeld, maar het antwoord van de API heeft geen verslag en tijdstip');
  }
  legIdVast(verslag);
  return { verslag, verstrektOp };
}

/** Waarom delen werd geweigerd, zoals het scherm het zegt. */
async function weigering(pagina: Page, melding: ReturnType<Page['getByRole']>): Promise<UitkomstVerstrekken> {
  const tekst = await melding.innerText();
  if (tekst.includes('niet ingestemd met berichten via het portaal')) return { geweigerd: 'geen instemming' };
  if (tekst.includes('niet gevonden of niet (meer) aan jou toegewezen')) return { geweigerd: 'geen toegang' };
  const leeg: string[] = [];
  for (const letter of LETTERS) {
    const onderwerp = pagina.getByRole('region', { name: `Onderwerp ${letter}` });
    if (await onderwerp.getByText(LEEG).isVisible()) leeg.push(letter);
  }
  if (leeg.length > 0) return { geweigerd: 'leeg onderwerp', leeg };
  // De tekst is van het scherm en noemt geen inhoud van het verslag.
  throw new Error(`Delen is niet gelukt: ${tekst}`);
}

export const verwerkCorrectie: Handeling<'verwerkCorrectie'> = () => {
  throw new Error(NOG_NIET_OP_HET_SCHERM);
};

export const neemCorrectieNietOver: Handeling<'neemCorrectieNietOver'> = () => {
  throw new Error(NOG_NIET_OP_HET_SCHERM);
};

export const takenBij: Handeling<'takenBij'> = () => {
  throw new Error(NOG_NIET_OP_HET_SCHERM);
};
