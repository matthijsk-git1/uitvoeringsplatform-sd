import type { Locator, Page } from 'playwright';
import type { Controlewoord, VoorstelVoorDeBeheerder } from '../../../dsl/poorten.ts';
import { dagInNederland } from '../../context.ts';
import { uitkomst } from './beheer.ts';
import { type Handeling, type IngelogdePagina, werkplek } from './browser.ts';
import { controlekaart, controlesscherm, CONTROLETITEL } from './inrichting.ts';

// Voorstellen om een controle uit te zetten (R-079): de beheerder doet ze in de kaart van de controle op `/beheer/inrichting/controles`
// (Controlevoorstel.tsx), de goedkeurder beoordeelt ze op `/beheer/goedkeuren` (GoedkeurenScherm.tsx). Zoeken op rol en toegankelijke naam (testen.md).

export const stelUitzettenVoor: Handeling<'stelUitzettenVoor'> = async (ingelogd, controle, overDagen, waarom) => {
  const pagina = await controlesscherm(ingelogd);
  const titel = CONTROLETITEL[controle];
  await pagina.getByRole('button', { name: `${titel}: uitzetten voorstellen`, exact: true }).click();
  const formulier = pagina.getByRole('form', { name: `${titel} uitzetten voorstellen` });
  await formulier.getByLabel('Gaat uit op').fill(dagInNederland(overDagen));
  await formulier.getByRole('textbox', { name: 'Waarom' }).fill(waarom);
  await formulier.getByRole('button', { name: 'Voorstel nakijken' }).click();
  await pagina.getByRole('button', { name: 'Ja, voorstellen' }).click();
  return uitkomst(pagina, /^Voorgesteld voor “/);
};

export const laatsteVoorstel: Handeling<'laatsteVoorstel'> = async (ingelogd, controle) => {
  const pagina = await controlesscherm(ingelogd);
  const alinea = controlekaart(pagina, controle)
    .getByRole('paragraph')
    .filter({ hasText: /^(Voorstel|Laatste voorstel): / });
  if ((await alinea.count()) === 0) return null;
  return voorstelIn(await alinea.innerText());
};

const STATUS: readonly (readonly [string, VoorstelVoorDeBeheerder['status']])[] = [
  ['Wacht op goedkeuring', 'open'],
  ['Goedgekeurd', 'goedgekeurd'],
  ['Afgewezen', 'afgewezen'],
  ['Ingetrokken', 'ingetrokken'],
];
function voorstelIn(tekst: string): VoorstelVoorDeBeheerder {
  const status = STATUS.find(([woord]) => tekst.includes(`. ${woord}`))?.[1];
  if (status === undefined) throw new Error(`Een onbekende stand van een voorstel: ${tekst}`);
  return { status, reden: /^Reden: (.*)$/m.exec(tekst)?.[1]?.trim() ?? null };
}

export const trekVoorstelIn: Handeling<'trekVoorstelIn'> = async (ingelogd, controle) => {
  const pagina = await controlesscherm(ingelogd);
  await pagina.getByRole('button', { name: `Voorstel voor ${CONTROLETITEL[controle]} intrekken`, exact: true }).click();
  await pagina.getByRole('button', { name: 'Ja, intrekken' }).click();
  return uitkomst(pagina, /^Het voorstel voor “.*” is ingetrokken\.$/);
};

/** Het scherm van de goedkeurder, met de voorstellen binnen. */
async function goedkeurscherm(ingelogd: IngelogdePagina): Promise<Page> {
  const pagina = await ingelogd();
  await pagina.goto(werkplek('/beheer/goedkeuren'));
  await pagina.getByRole('region', { name: 'Eerdere voorstellen' }).waitFor();
  return pagina;
}

/** Hoogstens één: per controle staat er niet meer dan één voorstel open. */
const kaartVan = (pagina: Page, controle: Controlewoord): Locator =>
  pagina.getByRole('region', { name: new RegExp(`^${CONTROLETITEL[controle]}: `) });

export const openVoorstel: Handeling<'openVoorstel'> = async (ingelogd, controle) => {
  const kaart = kaartVan(await goedkeurscherm(ingelogd), controle);
  if ((await kaart.count()) === 0) return null;
  const inhoud = async (wat: string) => {
    const rij = kaart.getByRole('row').filter({ has: kaart.page().getByRole('cell', { name: wat, exact: true }) });
    return (await rij.getByRole('cell').nth(1).innerText()).trim();
  };
  // "Bram Synthetisch op 29 december 2026 om 10:00": de voornaam is de naam uit de specificatie.
  return { door: (await inhoud('Voorgesteld door')).split(' ')[0] ?? '', waarom: await inhoud('Waarom') };
};

export const keurVoorstelGoed: Handeling<'keurVoorstelGoed'> = async (ingelogd, controle) => {
  const pagina = await goedkeurscherm(ingelogd);
  await kaartVan(pagina, controle)
    .getByRole('button', { name: /^Goedkeuren: / })
    .click();
  await pagina.getByRole('button', { name: 'Ja, goedkeuren' }).click();
  return uitkomst(pagina, /^Goedgekeurd: /);
};

export const wijsVoorstelAf: Handeling<'wijsVoorstelAf'> = async (ingelogd, controle, reden) => {
  const pagina = await goedkeurscherm(ingelogd);
  const kaart = kaartVan(pagina, controle);
  await kaart.getByRole('button', { name: /^Afwijzen: / }).click();
  const formulier = kaart.getByRole('form', { name: /^Afwijzen: / });
  await formulier.getByRole('textbox', { name: 'Waarom wijs je het af' }).fill(reden);
  await formulier.getByRole('button', { name: 'Afwijzen', exact: true }).click();
  return uitkomst(pagina, /^Afgewezen: /);
};
