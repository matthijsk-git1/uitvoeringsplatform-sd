import { type Handeling, werkplek } from './browser.ts';
import { leesLijst } from './lijst.ts';

// Het scherm Teamwerkvoorraad van de teamleider (`/team`, T1). Rechtstreeks op het adres, zoals de werkvoorraad:
// voor wie ook consulent is, is `/` de eigen werkvoorraad (plan van aanpak, keuze 5).

export const teamwerkvoorraad: Handeling<'teamwerkvoorraad'> = async (ingelogd, peildatum) => {
  const pagina = await ingelogd();
  await pagina.goto(werkplek(peildatum ? `/team?peildatum=${peildatum}` : '/team'));
  const tabel = pagina.getByRole('table', { name: /^Teamwerkvoorraad/ });
  const leeg = pagina.getByText('Er liggen geen meldingen bij jouw teams.');
  const fout = pagina.getByRole('alert');
  await tabel.or(leeg).or(fout).first().waitFor();
  if (await fout.isVisible()) throw new Error(`De teamwerkvoorraad: ${await fout.innerText()}`);
  return (await leeg.isVisible()) ? [] : leesLijst(pagina, tabel);
};
