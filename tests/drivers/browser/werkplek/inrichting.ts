import type { Locator, Page } from 'playwright';
import type { InrichtingVanDeGemeente, UitkomstBeheer } from '../../../dsl/poorten.ts';
import { dagInNederland, geplandeOndertekeningen } from '../../context.ts';
import { kalenderdatum } from '../datum.ts';
import { uitkomst } from './beheer.ts';
import { type Handeling, type IngelogdePagina, werkplek } from './browser.ts';

// De inrichting van de gemeente (R-050; `/beheer/inrichting`, BeheerInrichtingScherm.tsx) en wie een besluit ondertekent (R-074;
// `/beheer/inrichting/ondertekening/:domein`, BeheerOndertekeningScherm.tsx). Zoeken op rol en toegankelijke naam (testen.md).

const TOETS: Readonly<Record<string, InrichtingVanDeGemeente['toets']>> = {
  'Ja, altijd': 'altijd',
  'Nee, nooit': 'nooit',
};

export const inrichting: Handeling<'inrichting'> = async (ingelogd) => {
  const pagina = await ingelogd();
  await pagina.goto(werkplek('/beheer'));
  await pagina.getByRole('link', { name: 'Inrichting', exact: true }).click();
  const tabel = pagina.getByRole('table', { name: 'Ondertekening' });
  const fout = pagina.getByRole('alert').first();
  await tabel.or(fout).first().waitFor();
  if (!(await tabel.isVisible())) throw new Error(`Inrichting: ${await fout.innerText()}`);
  const tekst = await pagina
    .getByRole('region', { name: 'Toetsen en vaststellen' })
    .getByText(/^(Ja, altijd|Nee, nooit)$/)
    .innerText();
  const toets = TOETS[tekst.trim()];
  if (toets === undefined) throw new Error(`Inrichting: een onbekende toets: ${tekst}`);
  const wmo = tabel.getByRole('row').filter({ has: pagina.getByRole('cell', { name: 'Wmo', exact: true }) });
  return { toets, ondertekenaarWmo: (await wmo.getByRole('cell').nth(1).innerText()).trim() };
};

/** Het scherm van de ondertekening van de Wmo, via de link op de inrichting. */
async function ondertekeningscherm(ingelogd: IngelogdePagina): Promise<Page> {
  const pagina = await ingelogd();
  await pagina.goto(werkplek('/beheer/inrichting'));
  await pagina.getByRole('link', { name: 'Ondertekening van Wmo wijzigen' }).click();
  await pagina.getByRole('form', { name: 'Ondertekening wijzigen' }).waitFor();
  return pagina;
}

/** De rij van deze dag in de tabel Gepland; undefined als er dan niets ingaat. */
async function geplandOp(pagina: Page, overDagen: number): Promise<Locator | undefined> {
  const rijen = pagina.getByRole('table', { name: 'Gepland' }).getByRole('row');
  for (const rij of (await rijen.all()).slice(1)) {
    if (kalenderdatum(await rij.getByRole('cell').first().innerText()) === dagInNederland(overDagen)) return rij;
  }
  return undefined;
}

export const ondertekenaarVanDeWmo: Handeling<'ondertekenaarVanDeWmo'> = async (ingelogd, overDagen) => {
  const pagina = await ondertekeningscherm(ingelogd);
  const functie =
    overDagen === 0
      ? pagina.getByRole('region', { name: 'Geldt nu' }).getByRole('definition').first()
      : (await geplandOp(pagina, overDagen))?.getByRole('cell').nth(1);
  return functie === undefined ? null : (await functie.innerText()).trim();
};

export async function wijzigOndertekeningVanDeWmo(
  ingelogd: IngelogdePagina,
  functie: string,
  overDagen: number,
  gemeente: string,
): Promise<UitkomstBeheer> {
  const pagina = await ondertekeningscherm(ingelogd);
  const dag = dagInNederland(overDagen);
  const formulier = pagina.getByRole('form', { name: 'Ondertekening wijzigen' });
  // Het mandaatbesluit van nu staat er al.
  await formulier.getByRole('textbox', { name: 'Functie onder het besluit' }).fill(functie);
  await formulier.getByLabel('Gaat in op').fill(dag);
  await formulier.getByRole('button', { name: 'Wijziging nakijken' }).click();
  geplandeOndertekeningen.push({ gemeente, dag });
  await pagina.getByRole('button', { name: 'Ja, wijzigen' }).click();
  return uitkomst(pagina, /^Vastgelegd: dit gaat in op /);
}

export const trekOndertekeningVanDeWmoIn: Handeling<'trekOndertekeningVanDeWmoIn'> = async (ingelogd, overDagen) => {
  const pagina = await ondertekeningscherm(ingelogd);
  const rij = await geplandOp(pagina, overDagen);
  if (rij === undefined) throw new Error(`Over ${overDagen} dagen staat er niets gepland`);
  await rij.getByRole('button', { name: /intrekken$/ }).click();
  await pagina.getByRole('button', { name: 'Ja, intrekken' }).click();
  return uitkomst(pagina, /gaat niet door\.$/);
};
