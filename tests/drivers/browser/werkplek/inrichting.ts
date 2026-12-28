import type { InrichtingVanDeGemeente } from '../../../dsl/poorten.ts';
import { type Handeling, werkplek } from './browser.ts';

// De inrichting van de gemeente (R-050; `/beheer/inrichting`, BeheerInrichtingScherm.tsx). Zoeken op rol en toegankelijke naam (testen.md).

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
