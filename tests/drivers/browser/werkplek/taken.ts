import { apiId } from '../../context.ts';
import { type Handeling, werkplek } from './browser.ts';

// Mijn taken van de consulent (W7; ADR-0029, aanvulling 2026-12-05), op `/taken`: per open taak een regel, en bij een
// overdracht de knop "Overdracht van melding … van … afhandelen". De API raadpleegt alleen de meldingen die de lijst
// toont.

const escape = (tekst: string): string => tekst.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const openOverdrachtenInMijnTaken: Handeling<'openOverdrachtenInMijnTaken'> = async (ingelogd, melding) => {
  const pagina = await ingelogd();
  await pagina.goto(werkplek('/taken'));
  const tabel = pagina.getByRole('table', { name: /^Mijn taken/ });
  const geen = pagina.getByText('Er zijn geen open taken bij de meldingen die aan jou zijn toegewezen.');
  const fout = pagina.getByRole('alert').first();
  await tabel.or(geen).or(fout).first().waitFor();
  if (await fout.isVisible()) throw new Error(`Mijn taken: ${await fout.innerText()}`);
  if (await geen.isVisible()) return 0;
  return tabel
    .getByRole('button', { name: new RegExp(`^Overdracht van melding ${escape(apiId(melding))} van .* afhandelen$`) })
    .count();
};
