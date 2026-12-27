import type { Werkvoorraadregel } from '../../../dsl/poorten.ts';
import { type IngelogdePagina, werkplek } from './browser.ts';
import { leesLijst } from './lijst.ts';

// Het scherm Werkvoorraad van de consulent (`/`).

export async function werkvoorraad(
  ingelogd: IngelogdePagina,
  peildatum: string | undefined,
): Promise<readonly Werkvoorraadregel[]> {
  const pagina = await ingelogd();
  await pagina.goto(werkplek(peildatum ? `/?peildatum=${peildatum}` : '/'));
  const tabel = pagina.getByRole('table', { name: /Werkvoorraad/ });
  const leeg = pagina.getByText('Er zijn geen open meldingen aan jou toegewezen.');
  await tabel.or(leeg).waitFor();
  return (await leeg.isVisible()) ? [] : leesLijst(pagina, tabel);
}
