import type { Duur } from '../../../dsl/poorten.ts';
import { idUitSpecificatie, idVanTeam, teamnaam } from '../../context.ts';
import { stapcode } from '../../stapnamen.ts';
import { type Handeling, idsBijNummers, werkplek } from './browser.ts';
import { volgendePagina } from './lijst.ts';

// Het tabblad "Waar ligt het werk" van de teamleider en de zaken in één stap (R-083 en R-086, ADR-0053).

/** "1 dag" en "35 dagen" -> 1 en 35. */
function dagenUit(tekst: string): number {
  const dagen = /^(\d+) dag(?:en)?$/.exec(tekst)?.[1];
  if (dagen === undefined) throw new Error(`Geen aantal dagen: ${tekst}`);
  return Number(dagen);
}

/** "21 dagen, 9 van de 10 binnen 40 dagen"; anders staat er waarom er geen getal is. */
function duurUit(tekst: string): Duur | null {
  if (tekst === 'te weinig zaken' || tekst === 'telt bij de andere stappen') return null;
  const [meestal = '', negenVanTien = ''] = tekst.split(', 9 van de 10 binnen ');
  return { meestal: dagenUit(meestal), negenVanTien: dagenUit(negenVanTien) };
}

export const stappenVanHetTeam: Handeling<'stappenVanHetTeam'> = async (ingelogd, team, peildatum) => {
  const pagina = await ingelogd();
  await pagina.goto(werkplek(peildatum ? `/team?peildatum=${peildatum}` : '/team'));
  // Via het tabblad, zoals de teamleider.
  await pagina.getByRole('link', { name: 'Waar ligt het werk', exact: true }).click();
  const tabel = pagina.getByRole('table', { name: teamnaam(team), exact: true });
  await tabel.waitFor();
  const cellen = (await tabel.getByRole('cell').allInnerTexts()).map((c) => c.trim());
  const regels = Array.from({ length: cellen.length / 5 }, (_, i) => cellen.slice(i * 5, i * 5 + 5));
  return regels.map(([stap = '', , aantal = '', langst = '', duurde = '']) => ({
    // Achter de stap staat voor een schermlezer de naam van het team.
    stap: stap.split(',')[0]?.trim() ?? '',
    aantal: Number(aantal),
    langstWachtend: langst === 'geen' ? null : dagenUit(langst),
    duurde: duurUit(duurde),
  }));
};

export const zakenInDeStap: Handeling<'zakenInDeStap'> = async (ingelogd, team, stap, peildatum) => {
  const pagina = await ingelogd();
  // Rechtstreeks op het adres: zo is ook een ander team te proberen, dat het tabblad niet aanbiedt.
  const adres = `/team/waar-ligt-het-werk/${idVanTeam(team)}/${stapcode(stap)}`;
  await pagina.goto(werkplek(peildatum ? `${adres}?peildatum=${peildatum}` : adres));
  const tabel = pagina.getByRole('table', { name: /^Zaken in deze stap/ });
  const leeg = pagina.getByText('Er liggen geen zaken meer in deze stap.');
  const geweigerd = pagina.getByRole('alert').getByText(/^Deze stap is niet gevonden/);
  await tabel.or(leeg).or(geweigerd).first().waitFor();
  if (await geweigerd.isVisible()) return 'geweigerd';
  if (await leeg.isVisible()) return [];
  const rijen: string[][] = [];
  do {
    const cellen = (await tabel.getByRole('cell').allInnerTexts()).map((c) => c.trim());
    for (let i = 0; i < cellen.length; i += 4) rijen.push(cellen.slice(i, i + 4));
  } while (await volgendePagina(pagina));
  const ids = await idsBijNummers(
    pagina,
    rijen.map(([nummer = '']) => nummer),
  );
  return rijen.map((rij) => ({
    melding: idUitSpecificatie(ids.get(rij[0] ?? '') ?? ''),
    dagen: dagenUit(rij[1] ?? ''),
    tekst: rij.join('\n'),
  }));
};
