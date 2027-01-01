import type { Page } from 'playwright';
import { type Handeling, type IngelogdePagina, werkplek } from './browser.ts';

// Het tabblad "Doorsturen of sluiten" van een zaak (R-091 en R-092; ADR-0055).

async function openZaakeinde(ingelogd: IngelogdePagina, melding: string): Promise<Page> {
  const pagina = await ingelogd();
  await pagina.goto(werkplek(`/meldingen/${encodeURIComponent(melding)}/einde`));
  return pagina;
}

async function gelukt(pagina: Page, zin: RegExp, wat: string): Promise<void> {
  const melding = pagina.getByRole('status').getByText(zin);
  const fout = pagina.getByRole('alert').first();
  await melding.or(fout).first().waitFor();
  if (!(await melding.isVisible())) throw new Error(`${wat}: ${await fout.innerText()}`);
}

/** Waar het niet kan, staat er geen formulier; die weigeringen toetsen de API-run en de componenttest. */
export const stuurDoor: Handeling<'stuurDoor'> = async (ingelogd, melding, { naar, op, reden }) => {
  const pagina = await openZaakeinde(ingelogd, melding);
  const formulier = pagina.getByRole('form', { name: 'Doorsturen vastleggen' });
  await formulier.getByRole('radio', { name: 'Een andere gemeente' }).check();
  await formulier.getByLabel('Naam van de gemeente of instantie').fill(naar);
  await formulier.getByLabel('Dag waarop je doorstuurde').fill(op);
  await formulier.getByLabel('Waarom stuurde je door?').fill(reden);
  await formulier.getByRole('button', { name: 'Doorsturen vastleggen' }).click();
  await pagina.getByRole('button', { name: 'Ja, leg het doorsturen vast' }).click();
  await gelukt(pagina, /^Vastgelegd: de (melding|aanvraag) is doorgestuurd op /, 'Doorsturen');
  return { stand: 'doorgestuurd' };
};

export const sluitZaak: Handeling<'sluitZaak'> = async (ingelogd, melding, waarom) => {
  const pagina = await openZaakeinde(ingelogd, melding);
  const formulier = pagina.getByRole('form', { name: 'Zaak sluiten' });
  if (waarom.reden === 'overleden') {
    await formulier.getByRole('radio', { name: 'De inwoner is overleden' }).check();
  } else {
    await formulier.getByRole('radio', { name: 'De inwoner wil niet verder' }).check();
    await formulier.getByLabel('Dag waarop de inwoner dit liet weten').fill(waarom.dag);
    await formulier.getByRole('radio', { name: 'Per telefoon' }).check();
  }
  await formulier.getByRole('button', { name: 'Zaak sluiten' }).click();
  await pagina.getByRole('button', { name: 'Ja, sluit de zaak' }).click();
  await gelukt(pagina, /^De zaak is gesloten\./, 'Sluiten');
};

export const heropenZaak: Handeling<'heropenZaak'> = async (ingelogd, melding) => {
  const pagina = await openZaakeinde(ingelogd, melding);
  await pagina.getByRole('button', { name: 'Zaak weer openen' }).click();
  await pagina.getByRole('button', { name: 'Ja, open de zaak' }).click();
  await gelukt(pagina, /^De zaak is weer open /, 'Weer openen');
};
