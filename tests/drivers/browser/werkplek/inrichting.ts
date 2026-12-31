import type { Locator, Page } from 'playwright';
import type {
  Controlewoord,
  Formuliergebruik,
  InrichtingVanDeGemeente,
  UitkomstBeheer,
  Verdeelwoord,
} from '../../../dsl/poorten.ts';
import { NAAM_VAN_DE_PROEFWIJK } from '../../../../apps/api/src/testhulp/wijk.testhulp.ts';
import { dagInNederland, geplandeOndertekeningen, idVanTeam, idVanTeamOfPortaalteam } from '../../context.ts';
import { kalenderdatum } from '../datum.ts';
import { uitkomst } from './beheer.ts';
import { type Handeling, type IngelogdePagina, werkplek } from './browser.ts';

// De inrichting van de gemeente (R-050; `/beheer/inrichting`, BeheerInrichtingScherm.tsx), wie een besluit ondertekent (R-074;
// `/beheer/inrichting/ondertekening/:domein`, BeheerOndertekeningScherm.tsx), hoe een team verdeelt (R-076;
// `/beheer/inrichting/verdeelregel/:team`, BeheerVerdeelregelScherm.tsx), welk team een wijk heeft (R-082; `/beheer/inrichting/wijken`, BeheerWijkenScherm.tsx), of er geteld wordt welke schermen gebruikt worden (R-087; `/beheer/inrichting/gebruik`,
// BeheerGebruikScherm.tsx), vanaf hoeveel dagen een termijn op "let op" staat (R-077;
// `/beheer/inrichting/signaalgrenzen`, BeheerSignaalgrenzenScherm.tsx) en welke controles er aan staan (R-078; `/beheer/inrichting/controles`,
// BeheerControlesScherm.tsx). Zoeken op rol en toegankelijke naam (testen.md).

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
async function geplandOp(
  pagina: Page,
  overDagen: number,
  tabel: string | RegExp = 'Gepland',
): Promise<Locator | undefined> {
  const rijen = pagina.getByRole('table', { name: tabel }).getByRole('row');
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

export const VERDEELWOORDEN = ['op aantal zaken', 'niet automatisch'] as const satisfies readonly Verdeelwoord[];

function verdeelwoord(tekst: string): Verdeelwoord {
  const woord = VERDEELWOORDEN.find((w) => tekst.trim().toLowerCase().startsWith(w));
  if (woord === undefined) throw new Error(`Een onbekende verdeling: ${tekst}`);
  return woord;
}

/** Het scherm van de verdeelregel van dit team, rechtstreeks op het adres; null is het team dat de meldingen uit het portaal krijgt. */
async function verdeelregelscherm(ingelogd: IngelogdePagina, team: string | null): Promise<Page> {
  const pagina = await ingelogd();
  const id = encodeURIComponent(idVanTeamOfPortaalteam(team));
  await pagina.goto(werkplek(`/beheer/inrichting/verdeelregel/${id}`));
  await pagina.getByRole('form', { name: /^Verdeelregel van .* wijzigen$/ }).waitFor();
  return pagina;
}

export const verdelingVan: Handeling<'verdelingVan'> = async (ingelogd, team, overDagen) => {
  const pagina = await verdeelregelscherm(ingelogd, team);
  const verdeling =
    overDagen === 0
      ? pagina.getByRole('region', { name: 'Geldt nu' }).getByRole('paragraph').first()
      : (await geplandOp(pagina, overDagen))?.getByRole('cell').nth(1);
  return verdeling === undefined ? null : verdeelwoord(await verdeling.innerText());
};

export const verdeelOpAantalZaken: Handeling<'verdeelOpAantalZaken'> = async (ingelogd, team, overDagen) => {
  const pagina = await verdeelregelscherm(ingelogd, team);
  const formulier = pagina.getByRole('form', { name: /^Verdeelregel van .* wijzigen$/ });
  await formulier.getByRole('radio', { name: /^Op aantal zaken/ }).check();
  await formulier.getByLabel('Gaat in op').fill(dagInNederland(overDagen));
  await formulier.getByRole('button', { name: 'Wijziging nakijken' }).click();
  // Wat niet kan, weigert de API al bij het nakijken.
  const ja = pagina.getByRole('button', { name: 'Ja, wijzigen' });
  await ja.or(pagina.getByRole('alert')).first().waitFor();
  if (await ja.isVisible()) await ja.click();
  return uitkomst(pagina, /^Vastgelegd: .* verdeelt vanaf .* op aantal zaken\.$/);
};

export const trekVerdelingIn: Handeling<'trekVerdelingIn'> = async (ingelogd, team, overDagen) => {
  const pagina = await verdeelregelscherm(ingelogd, team);
  const rij = await geplandOp(pagina, overDagen);
  if (rij === undefined) throw new Error(`Over ${overDagen} dagen staat er niets gepland voor ${team}`);
  await rij.getByRole('button', { name: /intrekken$/ }).click();
  await pagina.getByRole('button', { name: 'Ja, intrekken' }).click();
  return uitkomst(pagina, /gaat niet door\.$/);
};

/** De wijk van de scenario's, op haar naam; het scherm opent via de link op de inrichting. */
export const koppelWijkAanTeam: Handeling<'koppelWijkAanTeam'> = async (ingelogd, team, overDagen) => {
  const pagina = await ingelogd();
  await pagina.goto(werkplek('/beheer/inrichting'));
  await pagina.getByRole('link', { name: 'Wijken bekijken of aan een team koppelen' }).click();
  const naam = `Team van ${NAAM_VAN_DE_PROEFWIJK} wijzigen`;
  await pagina.getByRole('button', { name: naam }).click();
  const formulier = pagina.getByRole('form', { name: naam });
  await formulier.getByRole('combobox', { name: 'Team' }).selectOption(`team:${idVanTeam(team)}`);
  await formulier.getByLabel('Gaat in op').fill(dagInNederland(overDagen));
  await formulier.getByRole('button', { name: 'Wijziging nakijken' }).click();
  await pagina.getByRole('button', { name: 'Ja, wijzigen' }).click();
  return uitkomst(pagina, /^Vastgelegd: nieuwe meldingen uit .* gaan vanaf .* naar /);
};

/** Het gebruik van de schermen (R-087; BeheerGebruikScherm.tsx), via de link op de inrichting. */
async function gebruikscherm(ingelogd: IngelogdePagina): Promise<Page> {
  const pagina = await ingelogd();
  await pagina.goto(werkplek('/beheer/inrichting'));
  await pagina.getByRole('link', { name: 'Gebruik van schermen bekijken, aanzetten of uitzetten' }).click();
  await pagina.getByRole('region', { name: 'Tellen' }).waitFor();
  return pagina;
}

export const zetTellenVanGebruik: Handeling<'zetTellenVanGebruik'> = async (ingelogd, aan) => {
  const pagina = await gebruikscherm(ingelogd);
  await pagina.getByRole('button', { name: aan ? 'Tellen aanzetten' : 'Tellen uitzetten' }).click();
  await pagina.getByRole('button', { name: aan ? 'Ja, aanzetten' : 'Ja, uitzetten' }).click();
  return uitkomst(pagina, aan ? /^Het tellen staat aan\. De eerste/ : /^Het tellen staat uit\. De aantallen zijn weg/);
};

/** Tellen gebeurt naast het werk, dus het kan er net nog niet staan: opnieuw kijken, hoogstens tien keer. */
export const gebruikVanHetContactmoment: Handeling<'gebruikVanHetContactmoment'> = async (ingelogd, klaar) => {
  const pagina = await gebruikscherm(ingelogd);
  for (let keer = 1; ; keer += 1) {
    const gebruik = await leesContactmoment(pagina);
    if (klaar(gebruik) || keer === 10) return gebruik;
    await pagina.waitForTimeout(500);
    await pagina.reload();
    await pagina.getByRole('region', { name: 'Tellen' }).waitFor();
  }
};

async function leesContactmoment(pagina: Page): Promise<Formuliergebruik | null> {
  const rij = pagina
    .getByRole('table', { name: 'Formulieren van de consulent' })
    .getByRole('row')
    .filter({ has: pagina.getByRole('cell', { name: 'Contactmoment', exact: true }) });
  if ((await rij.count()) === 0) return null;
  const cel = async (n: number) => (await rij.getByRole('cell').nth(n).innerText()).trim();
  const stoptBij = await cel(3);
  return {
    begonnen: Number(await cel(1)),
    nietOpgeslagen: Number(await cel(2)),
    stoptBij: stoptBij === '-' ? null : stoptBij.toLowerCase(),
  };
}

/** Het scherm van de signaalgrenzen, via de link op de inrichting. */
async function signaalgrenzenscherm(ingelogd: IngelogdePagina): Promise<Page> {
  const pagina = await ingelogd();
  await pagina.goto(werkplek('/beheer/inrichting'));
  await pagina.getByRole('link', { name: 'Signaalgrenzen wijzigen' }).click();
  await pagina.getByRole('form', { name: ONDERZOEK_WIJZIGEN }).waitFor();
  return pagina;
}
const ONDERZOEK_WIJZIGEN = 'Onderzoek bij de Wmo wijzigen';
const GEPLAND_ONDERZOEK = 'Gepland voor het onderzoek bij de Wmo';

export const signaalgrensVanHetOnderzoek: Handeling<'signaalgrensVanHetOnderzoek'> = async (ingelogd, overDagen) => {
  const pagina = await signaalgrenzenscherm(ingelogd);
  const tekst =
    overDagen === 0
      ? pagina.getByRole('region', { name: 'Onderzoek bij de Wmo' }).getByText(/^Nu “Let op” bij/)
      : (await geplandOp(pagina, overDagen, GEPLAND_ONDERZOEK))?.getByRole('cell').nth(1);
  if (tekst === undefined) return null;
  const dagen = /(\d+) dagen of minder/.exec(await tekst.innerText())?.[1];
  if (dagen === undefined) throw new Error(`Een onbekende signaalgrens: ${await tekst.innerText()}`);
  return Number(dagen);
};

export const wijzigSignaalgrensVanHetOnderzoek: Handeling<'wijzigSignaalgrensVanHetOnderzoek'> = async (
  ingelogd,
  dagen,
  overDagen,
) => {
  const pagina = await signaalgrenzenscherm(ingelogd);
  const formulier = pagina.getByRole('form', { name: ONDERZOEK_WIJZIGEN });
  await formulier.getByRole('combobox', { name: '“Let op” bij' }).selectOption(String(dagen));
  await formulier.getByLabel('Gaat in op').fill(dagInNederland(overDagen));
  await formulier.getByRole('button', { name: 'Wijziging nakijken' }).click();
  // Wat niet kan, weigert de API al bij het nakijken.
  const ja = pagina.getByRole('button', { name: 'Ja, wijzigen' });
  await ja.or(pagina.getByRole('alert')).first().waitFor();
  if (await ja.isVisible()) await ja.click();
  return uitkomst(pagina, /^Vastgelegd: vanaf .* staat het onderzoek bij de Wmo op “Let op”/);
};

export const trekSignaalgrensVanHetOnderzoekIn: Handeling<'trekSignaalgrensVanHetOnderzoekIn'> = async (
  ingelogd,
  overDagen,
) => {
  const pagina = await signaalgrenzenscherm(ingelogd);
  const rij = await geplandOp(pagina, overDagen, GEPLAND_ONDERZOEK);
  if (rij === undefined) throw new Error(`Over ${overDagen} dagen staat er niets gepland voor het onderzoek`);
  await rij.getByRole('button', { name: /intrekken$/ }).click();
  await pagina.getByRole('button', { name: 'Ja, intrekken' }).click();
  return uitkomst(pagina, /gaat niet door\.$/);
};

export const CONTROLETITEL: Record<Controlewoord, string> = {
  toets: 'Toets bij de Wmo',
  'alleen-voor-jezelf': 'Alleen voor jezelf melden',
};

/** Het scherm van de controles, via de link op de inrichting. */
export async function controlesscherm(ingelogd: IngelogdePagina): Promise<Page> {
  const pagina = await ingelogd();
  await pagina.goto(werkplek('/beheer/inrichting'));
  await pagina.getByRole('link', { name: 'Controles op een besluit bekijken of wijzigen' }).click();
  await pagina.getByRole('region', { name: 'Laatste wijzigingen' }).waitFor();
  return pagina;
}

export const controlekaart = (pagina: Page, controle: Controlewoord): Locator =>
  pagina.getByRole('region', { name: CONTROLETITEL[controle], exact: true });

export const controleStaatAan: Handeling<'controleStaatAan'> = async (ingelogd, controle, overDagen) => {
  const pagina = await controlesscherm(ingelogd);
  const titel = CONTROLETITEL[controle];
  if (overDagen !== 0) {
    const rij = await geplandOp(pagina, overDagen, `Gepland: ${titel}`);
    return rij === undefined ? null : (await rij.getByRole('cell').nth(1).innerText()).trim() === 'Aan';
  }
  const tekst = await controlekaart(pagina, controle)
    .getByText(/^Staat nu /)
    .innerText();
  return tekst.startsWith('Staat nu aan.');
};

export const zetControleAan: Handeling<'zetControleAan'> = async (ingelogd, controle, overDagen) => {
  const pagina = await controlesscherm(ingelogd);
  const formulier = pagina.getByRole('form', { name: `${CONTROLETITEL[controle]} aanzetten` });
  await formulier.getByLabel('Gaat aan op').fill(dagInNederland(overDagen));
  await formulier.getByRole('button', { name: 'Wijziging nakijken' }).click();
  // Wat niet kan, weigert de API al bij het nakijken.
  const ja = pagina.getByRole('button', { name: 'Ja, aanzetten' });
  await ja.or(pagina.getByRole('alert')).first().waitFor();
  if (await ja.isVisible()) await ja.click();
  return uitkomst(pagina, /^Vastgelegd: vanaf .* staat de controle “/);
};
