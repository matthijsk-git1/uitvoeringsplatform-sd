import type { Locator, Page } from 'playwright';
import type { UitkomstBeheer } from '../../../dsl/poorten.ts';
import { dagInNederland, geplandeProducten, nieuweAanbieders } from '../../context.ts';
import { kalenderdatum } from '../datum.ts';
import { uitkomst } from './beheer.ts';
import { type Handeling, type IngelogdePagina, werkplek } from './browser.ts';

// Welke aanbieder welke hulp levert (R-075; `/beheer/inrichting/aanbod`, BeheerAanbodScherm.tsx). Zoeken op rol en toegankelijke naam (testen.md).

/** Het scherm, via een link op de inrichting. */
async function aanbodscherm(ingelogd: IngelogdePagina): Promise<Page> {
  const pagina = await ingelogd();
  await pagina.goto(werkplek('/beheer/inrichting'));
  await pagina.getByRole('link', { name: 'Producten wijzigen' }).click();
  await pagina.getByRole('region', { name: 'Laatste wijzigingen' }).waitFor();
  return pagina;
}

/** Kijkt de wijziging na en bevestigt haar. Weigert de API al bij het nakijken, dan staat er geen vraag. */
async function legVast(pagina: Page, nakijken: string, klaar: RegExp): Promise<UitkomstBeheer> {
  await pagina.getByRole('button', { name: nakijken }).click();
  const ja = pagina.getByRole('button', { name: /^Ja, / });
  await ja.or(pagina.getByRole('alert')).first().waitFor();
  if (await ja.isVisible()) await ja.click();
  return uitkomst(pagina, klaar);
}

export const aanbiedersInHetAanbod: Handeling<'aanbiedersInHetAanbod'> = async (ingelogd) => {
  const pagina = await aanbodscherm(ingelogd);
  const rijen = await pagina.getByRole('table', { name: 'Aanbieders', exact: true }).getByRole('row').all();
  return Promise.all(rijen.slice(1).map(async (rij) => (await rij.getByRole('cell').first().innerText()).trim()));
};

export async function voegAanbiederToe(
  ingelogd: IngelogdePagina,
  naam: string,
  agbCode: string,
  gemeente: string,
): Promise<UitkomstBeheer> {
  const pagina = await aanbodscherm(ingelogd);
  await pagina.getByRole('button', { name: 'Aanbieder toevoegen' }).click();
  const formulier = pagina.getByRole('form', { name: 'Aanbieder toevoegen' });
  await formulier.getByRole('textbox', { name: 'Naam' }).fill(naam);
  await formulier.getByRole('textbox', { name: 'AGB-code' }).fill(agbCode);
  nieuweAanbieders.push({ gemeente, agbCode });
  return legVast(pagina, 'Wijziging nakijken', /staat bij de aanbieders\./);
}

const rijVan = (pagina: Page, voorziening: string): Locator =>
  pagina
    .getByRole('table', { name: 'Voorzieningen van de Wmo' })
    .getByRole('row')
    .filter({ has: pagina.getByRole('cell', { name: voorziening, exact: true }) });

/** De cel noemt op de eerste regel wat er nu geldt, en daarna per regel wat er later ingaat: "Vanaf 1 januari 2027: ..., code VB09". */
export const productcodeVan: Handeling<'productcodeVan'> = async (ingelogd, voorziening, overDagen) => {
  const pagina = await aanbodscherm(ingelogd);
  const regels = (await rijVan(pagina, voorziening).getByRole('cell').nth(1).innerText())
    .split('\n')
    .map((regel) => regel.trim())
    .filter((regel) => regel !== '');
  const regel = regels.find((r) => {
    const vanaf = /^Vanaf ([^:]+):/.exec(r)?.[1];
    return overDagen === 0
      ? vanaf === undefined
      : vanaf !== undefined && kalenderdatum(vanaf) === dagInNederland(overDagen);
  });
  return /code (\S+)$/.exec(regel ?? '')?.[1] ?? null;
};

/** Het formulier onder de rij van deze voorziening, met deze keuze. */
async function openFormulier(pagina: Page, voorziening: string, keuze: string | RegExp): Promise<Locator> {
  await pagina.getByRole('button', { name: `${voorziening} wijzigen`, exact: true }).click();
  const formulier = pagina.getByRole('form', { name: `${voorziening} wijzigen`, exact: true });
  await formulier.getByRole('radio', { name: keuze }).check();
  return formulier;
}

export async function wijzigProductcode(
  ingelogd: IngelogdePagina,
  voorziening: string,
  code: string,
  overDagen: number,
  gemeente: string,
): Promise<UitkomstBeheer> {
  const pagina = await aanbodscherm(ingelogd);
  const dag = dagInNederland(overDagen);
  // De aanbieder en de categorie van nu staan er al.
  const formulier = await openFormulier(pagina, voorziening, 'Een andere aanbieder of een ander product');
  await formulier.getByRole('textbox', { name: 'Productcode' }).fill(code);
  await formulier.getByLabel('Gaat in op').fill(dag);
  if (overDagen > 0) geplandeProducten.push({ gemeente, voorziening, dag });
  return legVast(pagina, 'Wijziging nakijken', /^Vastgelegd: .* wijzigt op /);
}

export const trekProductwijzigingIn: Handeling<'trekProductwijzigingIn'> = async (ingelogd, voorziening, overDagen) => {
  const pagina = await aanbodscherm(ingelogd);
  const [jaar, , dag] = dagInNederland(overDagen).split('-');
  await openFormulier(pagina, voorziening, new RegExp(`^De wijziging van ${Number(dag)} \\S+ ${jaar} intrekken$`));
  return legVast(pagina, 'Gevolgen nakijken', /gaat niet door\.$/);
};
