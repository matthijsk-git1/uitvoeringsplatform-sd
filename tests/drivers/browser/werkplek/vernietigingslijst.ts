import type { Page } from 'playwright';
import type { UitkomstOordeel, ZaakOpDeVernietigingslijst } from '../../../dsl/poorten.ts';
import { kalenderdatum } from '../datum.ts';
import { type Handeling, idsBijNummers, type IngelogdePagina, nummerOpHetScherm, werkplek } from './browser.ts';

// Het scherm Vernietigingslijst van de teamleider (`/vernietigingslijst`, R-035). Een zaak staat er bij haar nummer
// zoals de gemeente het kent. Eronder staat het overzicht van uitgezonderde zaken (GC-267).

const STAND: Readonly<Record<string, ZaakOpDeVernietigingslijst['stand']>> = {
  'Wacht op controle': 'wacht op controle',
  Akkoord: 'akkoord',
};

/** Opent de lijst en wacht tot de tabel, de lege lijst of een fout er staat; `geweigerd` als het scherm er niet is. */
async function openLijst(ingelogd: IngelogdePagina): Promise<Page | 'geweigerd'> {
  const pagina = await ingelogd();
  await pagina.goto(werkplek('/vernietigingslijst'));
  const kop = pagina.getByRole('heading', { level: 1, name: 'Vernietigingslijst' });
  const fout = pagina.getByRole('alert');
  await kop.or(fout).first().waitFor();
  if (!(await kop.isVisible())) return 'geweigerd';
  const tabel = pagina.getByRole('table', { name: /^Vernietigingslijst/ });
  const leeg = pagina.getByText('Er staan geen zaken van jouw teams op de vernietigingslijst.');
  await tabel.or(leeg).or(fout).first().waitFor();
  return (await fout.isVisible()) ? 'geweigerd' : pagina;
}

export const vernietigingslijst: Handeling<'vernietigingslijst'> = async (ingelogd) => {
  const pagina = await openLijst(ingelogd);
  if (pagina === 'geweigerd') return 'geweigerd';
  const tabel = pagina.getByRole('table', { name: /^Vernietigingslijst/ });
  if ((await tabel.count()) === 0) return [];

  // De teamleider ziet ook zaken van eerdere scenario's: alle cellen in twee keer lezen. De kolommen op hun kop.
  const koppen = (await tabel.getByRole('columnheader').allInnerTexts()).map((k) => k.trim());
  const cellen = await tabel.getByRole('cell').allInnerTexts();
  const kolom = (kop: string): number => {
    const index = koppen.indexOf(kop);
    if (index < 0) throw new Error(`De vernietigingslijst heeft geen kolom ${kop}`);
    return index;
  };
  const [zaak, categorie, grondslag, laatste, vanaf, controle] = [
    kolom('Zaak'),
    kolom('Categorie'),
    kolom('Grondslag'),
    kolom('Laatste wijziging'),
    kolom('Vernietigen vanaf'),
    kolom('Controle'),
  ];
  const ids = await idsBijNummers(
    pagina,
    cellen.filter((_, i) => i % koppen.length === zaak).map((c) => c.trim()),
  );
  const zaken: ZaakOpDeVernietigingslijst[] = [];
  for (let start = 0; start < cellen.length; start += koppen.length) {
    const rij = cellen.slice(start, start + koppen.length).map((c) => c.trim());
    const stand = STAND[rij[controle] ?? ''];
    if (!stand) throw new Error(`Een onbekende stand op de vernietigingslijst: ${rij[controle]}`);
    zaken.push({
      zaak: ids.get(rij[zaak] ?? '') ?? '',
      categorie: (rij[categorie] ?? '').split(' ')[0] ?? '',
      grondslag: rij[grondslag] ?? '',
      laatsteWijziging: kalenderdatum(rij[laatste] ?? ''),
      vroegsteDagVanVernietigen: kalenderdatum(rij[vanaf] ?? ''),
      stand,
      tekst: rij.join('\n'),
    });
  }
  return zaken;
};

/** Akkoord met de knop bij de zaak; de zin in de statusregio zegt of het is vastgelegd. */
export const geefAkkoordOpVernietigen: Handeling<'geefAkkoordOpVernietigen'> = async (ingelogd, zaak) => {
  const pagina = await openLijst(ingelogd);
  if (pagina === 'geweigerd') return 'geweigerd';
  const knop = pagina.getByRole('button', {
    name: `Akkoord op het vernietigen van zaak ${await nummerOpHetScherm(pagina, zaak)}`,
  });
  if (!(await knop.isVisible())) return 'geweigerd';
  await knop.click();
  const status = pagina.getByRole('status');
  await status.filter({ hasText: /\S/ }).waitFor();
  return (await status.innerText()).includes('is vastgelegd') ? 'vastgelegd' : 'geweigerd';
};

/** Vult het open formulier in en verstuurt het met deze knop; de zin in de statusregio zegt of het is vastgelegd. */
async function legUitzonderingVast(
  pagina: Page,
  reden: string,
  einddatum: string,
  knop: string,
): Promise<UitkomstOordeel> {
  await pagina.getByRole('textbox', { name: 'Reden' }).fill(reden);
  await pagina.getByLabel('Einddatum', { exact: true }).fill(einddatum);
  await pagina.getByRole('button', { name: knop, exact: true }).click();
  const status = pagina.getByRole('status');
  await status.filter({ hasText: /\S/ }).waitFor();
  return (await status.innerText()).includes('is uitgezonderd van vernietigen') ? 'vastgelegd' : 'geweigerd';
}

export const zonderUitVanVernietigen = async (
  ingelogd: IngelogdePagina,
  zaak: string,
  reden: string,
  einddatum: string,
): Promise<UitkomstOordeel> => {
  const pagina = await openLijst(ingelogd);
  if (pagina === 'geweigerd') return 'geweigerd';
  const nummer = await nummerOpHetScherm(pagina, zaak);
  await pagina.getByRole('button', { name: `Uitzonderen: zaak ${nummer} nog niet vernietigen` }).click();
  return legUitzonderingVast(pagina, reden, einddatum, 'Zaak uitzonderen');
};

export const kiesAndereEinddatum: Handeling<'kiesAndereEinddatum'> = async (ingelogd, zaak, { totEnMet, reden }) => {
  const pagina = await openLijst(ingelogd);
  if (pagina === 'geweigerd') return 'geweigerd';
  const nummer = await nummerOpHetScherm(pagina, zaak);
  await pagina.getByRole('button', { name: `Andere einddatum kiezen voor zaak ${nummer}` }).click();
  return legUitzonderingVast(pagina, reden, totEnMet, 'Einddatum wijzigen');
};

export const uitzonderingVan: Handeling<'uitzonderingVan'> = async (ingelogd, zaak) => {
  const pagina = await openLijst(ingelogd);
  if (pagina === 'geweigerd') throw new Error('De teamleider krijgt de vernietigingslijst niet');
  const overzicht = pagina.getByRole('table', { name: /^Uitgezonderd van vernietigen/ });
  await overzicht.or(pagina.getByText('Er is geen zaak van jouw teams uitgezonderd.')).waitFor();
  const rij = overzicht.getByRole('row').filter({ hasText: await nummerOpHetScherm(pagina, zaak) });
  if ((await rij.count()) === 0) return null;
  const cellen = rij.getByRole('cell');
  return {
    totEnMet: (await cellen.nth(1).locator('time').getAttribute('datetime')) ?? '',
    reden: (await cellen.nth(2).locator('.bijstand__toelichting').innerText()).trim(),
  };
};
