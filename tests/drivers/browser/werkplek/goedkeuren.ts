import type { Locator, Page } from 'playwright';
import type { Voorstelonderwerp, VoorstelVoorDeBeheerder } from '../../../dsl/poorten.ts';
import { dagInNederland, maandInNederland, uniekId } from '../../context.ts';
import { uitkomst } from './beheer.ts';
import { type Handeling, type IngelogdePagina, werkplek } from './browser.ts';
import { controlekaart, controlesscherm, CONTROLETITEL } from './inrichting.ts';

// Voorstellen om een controle uit te zetten (R-079): de beheerder doet ze in de kaart van de controle op `/beheer/inrichting/controles`
// (Controlevoorstel.tsx), en nieuw beleid voor bijzondere bijstand (R-080) op `/beheer/inrichting/beleid` (BeheerBeleidScherm.tsx). De goedkeurder
// beoordeelt ze op `/beheer/goedkeuren` (GoedkeurenScherm.tsx). Zoeken op rol en toegankelijke naam (testen.md).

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

const TITEL: Readonly<Record<Voorstelonderwerp, string>> = { ...CONTROLETITEL, beleid: 'Beleid bijzondere bijstand' };

/** Het scherm van het beleid, met het beleid binnen. */
async function beleidsscherm(ingelogd: IngelogdePagina): Promise<Page> {
  const pagina = await ingelogd();
  await pagina.goto(werkplek('/beheer/inrichting/beleid'));
  await pagina.getByRole('region', { name: 'Laatste wijzigingen' }).waitFor();
  return pagina;
}

/** Vult het hele formulier: er kan al beleid in staan. */
export const stelBeleidVoor: Handeling<'stelBeleidVoor'> = async (ingelogd, draagkracht, overMaanden, waarom) => {
  const pagina = await beleidsscherm(ingelogd);
  const { eerste, laatste } = maandInNederland(overMaanden);
  await pagina.getByRole('button', { name: 'Nieuw beleid voorstellen' }).click();
  const formulier = pagina.getByRole('form', { name: 'Nieuw beleid voorstellen' });
  await formulier.getByLabel('Gaat in op').fill(eerste);
  await formulier.getByLabel('Geldt tot en met').fill(laatste);
  for (const [naam, waarde] of [
    ['Vrijgesteld inkomen', '110'],
    ['Draagkracht', String(draagkracht)],
    ['Draagkrachtperiode', '12'],
    ['Aanvraagtermijn', '6'],
    ['Bron', uniekId('Beleidsregels (synthetisch)')],
    ['Waarom', waarom],
  ] as const) {
    await formulier.getByRole('textbox', { name: naam, exact: true }).fill(waarde);
  }
  await formulier.getByRole('radio', { name: 'Nee', exact: true }).check();
  await formulier.getByRole('button', { name: 'Voorstel nakijken' }).click();
  await pagina.getByRole('button', { name: 'Ja, voorstellen' }).click();
  return uitkomst(pagina, /^Voorgesteld: nieuw beleid /);
};

/** "Beleid vanaf 1 maart 2027 tot en met 31 maart 2027": de kaart van de periode die op deze dag begint. */
export const draagkrachtInHetBeleid: Handeling<'draagkrachtInHetBeleid'> = async (ingelogd, overMaanden) => {
  const pagina = await beleidsscherm(ingelogd);
  const { eerste } = maandInNederland(overMaanden);
  const dag = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(eerste));
  const kaart = pagina.getByRole('region', { name: new RegExp(`^Beleid vanaf ${dag} `) });
  if ((await kaart.count()) === 0) return null;
  const rij = kaart.getByRole('row').filter({ has: pagina.getByRole('cell', { name: 'Draagkracht', exact: true }) });
  if ((await rij.count()) === 0) return null;
  const procent = /^(\d+)%/.exec((await rij.getByRole('cell').nth(1).innerText()).trim())?.[1];
  if (procent === undefined) throw new Error('Het beleid noemt geen draagkracht');
  return Number(procent);
};

/** Waar de beheerder een voorstel ziet: op het scherm van de controles of van het beleid. */
async function eigenKaart(ingelogd: IngelogdePagina, onderwerp: Voorstelonderwerp): Promise<Locator> {
  return onderwerp === 'beleid'
    ? (await beleidsscherm(ingelogd)).getByRole('region', { name: 'Nieuw beleid', exact: true })
    : controlekaart(await controlesscherm(ingelogd), onderwerp);
}

export const laatsteVoorstel: Handeling<'laatsteVoorstel'> = async (ingelogd, onderwerp) => {
  const alinea = (await eigenKaart(ingelogd, onderwerp))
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

export const trekVoorstelIn: Handeling<'trekVoorstelIn'> = async (ingelogd, onderwerp) => {
  const kaart = await eigenKaart(ingelogd, onderwerp);
  const pagina = kaart.page();
  await kaart.getByRole('button', { name: `Voorstel intrekken: ${TITEL[onderwerp]}`, exact: true }).click();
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

/** Hoogstens één: over een controle en over het beleid staat er niet meer dan één voorstel open. */
const kaartVan = (pagina: Page, onderwerp: Voorstelonderwerp): Locator =>
  pagina.getByRole('region', { name: new RegExp(`^${TITEL[onderwerp]}: `) });

export const openVoorstel: Handeling<'openVoorstel'> = async (ingelogd, onderwerp) => {
  const kaart = kaartVan(await goedkeurscherm(ingelogd), onderwerp);
  if ((await kaart.count()) === 0) return null;
  const inhoud = async (wat: string) => {
    const rij = kaart.getByRole('row').filter({ has: kaart.page().getByRole('cell', { name: wat, exact: true }) });
    return (await rij.getByRole('cell').nth(1).innerText()).trim();
  };
  // "Bram Synthetisch op 29 december 2026 om 10:00": de voornaam is de naam uit de specificatie.
  return { door: (await inhoud('Voorgesteld door')).split(' ')[0] ?? '', waarom: await inhoud('Waarom') };
};

export const keurVoorstelGoed: Handeling<'keurVoorstelGoed'> = async (ingelogd, onderwerp) => {
  const pagina = await goedkeurscherm(ingelogd);
  await kaartVan(pagina, onderwerp)
    .getByRole('button', { name: /^Goedkeuren: / })
    .click();
  await pagina.getByRole('button', { name: 'Ja, goedkeuren' }).click();
  return uitkomst(pagina, /^Goedgekeurd: /);
};

export const wijsVoorstelAf: Handeling<'wijsVoorstelAf'> = async (ingelogd, onderwerp, reden) => {
  const pagina = await goedkeurscherm(ingelogd);
  const kaart = kaartVan(pagina, onderwerp);
  await kaart.getByRole('button', { name: /^Afwijzen: / }).click();
  const formulier = kaart.getByRole('form', { name: /^Afwijzen: / });
  await formulier.getByRole('textbox', { name: 'Waarom wijs je het af' }).fill(reden);
  await formulier.getByRole('button', { name: 'Afwijzen', exact: true }).click();
  return uitkomst(pagina, /^Afgewezen: /);
};
