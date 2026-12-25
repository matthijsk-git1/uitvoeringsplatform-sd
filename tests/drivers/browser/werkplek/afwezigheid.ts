import type { Page } from 'playwright';
import { gebruikerId } from '../../api/aanmelden.ts';
import { dagUitSpecificatie, gebruikersnaam, gemeenteVan, idVanTeamOfPortaalteam } from '../../context.ts';
import { type Handeling, type IngelogdePagina, werkplek } from './browser.ts';

// Afwezigheid vastleggen door de teamleider (R-009, AUD-069), op `/team/afwezigheid`: het team (een keuzelijst bij meer dan één eigen
// team), de consulent, de eerste en de laatste dag. De poging in een ander team staat in ALLEEN_VIA_DE_API (tests/scenarios.ts).

/** Opent het scherm met dit team en wacht op de lijst; geeft de naam van de consulent zoals het scherm hem toont. */
async function open(ingelogd: IngelogdePagina, team: string | null, medewerker: string) {
  const pagina = await ingelogd();
  await pagina.goto(werkplek('/team/afwezigheid'));
  const formulier = pagina.getByRole('form', { name: 'Afwezigheid vastleggen' });
  const teamkeuze = pagina.getByRole('combobox', { name: 'Team' });
  const fout = pagina.getByRole('alert').first();
  await formulier.or(teamkeuze).or(fout).first().waitFor();
  if (await fout.isVisible()) throw new Error(`Afwezigheid: ${await fout.innerText()}`);
  if (await teamkeuze.isVisible()) await teamkeuze.selectOption(idVanTeamOfPortaalteam(team));
  const consulent = formulier.getByRole('combobox', { name: 'Consulent' });
  const id = await gebruikerId(gemeenteVan(medewerker), gebruikersnaam(medewerker));
  const naam = (await consulent.locator(`option[value="${id}"]`).innerText()).trim();
  return { pagina, formulier, consulent: { lijst: consulent, id, naam } };
}

/** Wacht op de bevestiging; elke fout laat de handeling falen. */
async function bevestigd(pagina: Page, tekst: RegExp): Promise<void> {
  const bevestiging = pagina.getByRole('status').getByText(tekst);
  const fout = pagina.getByRole('alert').first();
  await bevestiging.or(fout).first().waitFor();
  if (!(await bevestiging.isVisible())) throw new Error(`Afwezigheid: ${await fout.innerText()}`);
}

export const legAfwezigheidVast: Handeling<'legAfwezigheidVast'> = async (ingelogd, team, medewerker, vanaf) => {
  const { pagina, formulier, consulent } = await open(ingelogd, team, medewerker);
  await consulent.lijst.selectOption(consulent.id);
  await formulier.getByLabel('Eerste dag').fill(dagUitSpecificatie(vanaf));
  await formulier.getByRole('button', { name: 'Vastleggen' }).click();
  await bevestigd(pagina, /is afwezig van .*\. De laatste dag is nog niet bekend\.$/);
  return 'vastgelegd';
};

export const legLaatsteDagVast: Handeling<'legLaatsteDagVast'> = async (ingelogd, team, medewerker, dag) => {
  const { pagina, consulent } = await open(ingelogd, team, medewerker);
  await pagina.getByRole('button', { name: `Laatste dag wijzigen van ${consulent.naam}`, exact: false }).click();
  const formulier = pagina.getByRole('form', { name: `Laatste dag wijzigen van ${consulent.naam}` });
  await formulier.getByLabel('Laatste dag').fill(dagUitSpecificatie(dag));
  await formulier.getByRole('button', { name: 'Opslaan' }).click();
  await bevestigd(pagina, /^De laatste dag van de afwezigheid van .* is \d/);
};
