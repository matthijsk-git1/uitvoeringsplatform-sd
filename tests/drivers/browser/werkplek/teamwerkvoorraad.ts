import type { Werkvoorraadregel } from '../../../dsl/poorten.ts';
import { idUitSpecificatie, isVanDitScenario } from '../../context.ts';
import { kalenderdatum } from '../datum.ts';
import { type Handeling, idsBijNummers, werkplek } from './browser.ts';

// Het scherm Teamwerkvoorraad van de teamleider (`/team`, T1). Rechtstreeks op het adres, zoals de werkvoorraad:
// voor wie ook consulent is, is `/` de eigen werkvoorraad (plan van aanpak, keuze 5).

// Met een aanvraag loopt de beslistermijn (R-027): de badge begint dan met "beslistermijn: ".
const TERMIJNSTATUS = /^(beslistermijn: )?(ruim|let op|vandaag|verstreken)\b/;

export const teamwerkvoorraad: Handeling<'teamwerkvoorraad'> = async (ingelogd, peildatum) => {
  const pagina = await ingelogd();
  await pagina.goto(werkplek(peildatum ? `/team?peildatum=${peildatum}` : '/team'));
  const tabel = pagina.getByRole('table', { name: /^Teamwerkvoorraad/ });
  const leeg = pagina.getByText('Er liggen geen meldingen bij jouw teams.');
  const fout = pagina.getByRole('alert');
  await tabel.or(leeg).or(fout).first().waitFor();
  if (await fout.isVisible()) throw new Error(`De teamwerkvoorraad: ${await fout.innerText()}`);
  if (await leeg.isVisible()) return [];

  // De teamleider ziet ook meldingen van eerdere scenario's en van de demo: alle cellen in twee keer lezen, en dan
  // alleen die van dit scenario. De kolommen op hun kop, niet op hun plek.
  const koppen = (await tabel.getByRole('columnheader').allInnerTexts()).map((k) => k.trim());

  const kolom = (kop: string): number => {
    const index = koppen.indexOf(kop);
    if (index < 0) throw new Error(`De teamwerkvoorraad heeft geen kolom ${kop}`);
    return index;
  };
  const [nummer, einde, termijn] = [kolom('Melding'), kolom('Einde termijn'), kolom('Termijn')];

  const regels: Werkvoorraadregel[] = [];
  const volgende = pagina.getByRole('button', { name: 'Volgende', exact: true });
  let meer: boolean;
  do {
    const cellen = await tabel.getByRole('cell').allInnerTexts();
    const ids = await idsBijNummers(
      pagina,
      cellen.filter((_, i) => i % koppen.length === nummer).map((c) => c.trim()),
    );
    for (let start = 0; start < cellen.length; start += koppen.length) {
      const rij = cellen.slice(start, start + koppen.length).map((c) => c.trim());
      const melding = ids.get(rij[nummer] ?? '') ?? '';
      if (!isVanDitScenario(melding)) continue;
      const cel = tabel.getByRole('cell').nth(start + termijn);
      await cel.locator('summary').click();
      const tekst = (await cel.innerText()).trim();
      rij[termijn] = tekst;
      regels.push({
        melding: idUitSpecificatie(melding),
        termijnstatus: TERMIJNSTATUS.exec(tekst)?.[2] ?? null,
        uitleg: tekst,
        einddatum: rij[einde] === 'onbekend' || rij[einde] === 'Geen termijn' ? null : kalenderdatum(rij[einde] ?? ''),
        termijn: TERMIJNSTATUS.exec(tekst)?.[1] ? 'beslistermijn' : null,
        tekst: rij.join('\n'),
      });
    }
    meer = (await volgende.isVisible()) && (await volgende.isEnabled());
    if (meer) await volgende.click();
  } while (meer);
  return regels;
};
