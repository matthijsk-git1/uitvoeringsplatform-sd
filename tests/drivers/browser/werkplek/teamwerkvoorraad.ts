import { type Handeling, werkplek } from './browser.ts';
import { teamnaam } from '../../context.ts';
import { VERDEELWOORDEN } from './inrichting.ts';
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

/** Boven de lijst staat per eigen team hoe het vandaag verdeelt (R-076). */
export const verdelingVanEigenTeam: Handeling<'verdelingVanEigenTeam'> = async (ingelogd, team) => {
  const pagina = await ingelogd();
  await pagina.goto(werkplek('/team'));
  const zin = `${teamnaam(team)} verdeelt nieuwe meldingen `;
  const tekst = (await pagina.getByText(zin).innerText()).slice(zin.length);
  const woord = VERDEELWOORDEN.find((w) => tekst.startsWith(w));
  if (woord === undefined) throw new Error(`De teamwerkvoorraad noemt een onbekende verdeling: ${tekst}`);
  return woord;
};
