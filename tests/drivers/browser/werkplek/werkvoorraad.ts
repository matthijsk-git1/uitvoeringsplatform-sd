import type { Werkvoorraadregel } from '../../../dsl/poorten.ts';
import { idUitSpecificatie, isVanDitScenario } from '../../context.ts';
import { kalenderdatum } from '../datum.ts';
import { idsBijNummers, type IngelogdePagina, werkplek } from './browser.ts';

// Het scherm Werkvoorraad van de consulent (`/`).

// Met een aanvraag loopt de beslistermijn (R-027): de badge begint dan met "beslistermijn: ".
const TERMIJNSTATUS = /^(beslistermijn: )?(ruim|let op|vandaag|verstreken)\b/;

export async function werkvoorraad(
  ingelogd: IngelogdePagina,
  peildatum: string | undefined,
): Promise<readonly Werkvoorraadregel[]> {
  const pagina = await ingelogd();
  await pagina.goto(werkplek(peildatum ? `/?peildatum=${peildatum}` : '/'));
  const tabel = pagina.getByRole('table', { name: /Werkvoorraad/ });
  const leeg = pagina.getByText('Er zijn geen open meldingen aan jou toegewezen.');
  await tabel.or(leeg).waitFor();
  if (await leeg.isVisible()) return [];

  const regels: Werkvoorraadregel[] = [];
  for (const rij of await tabel.getByRole('row').all()) {
    const cellen = rij.getByRole('cell');
    if ((await cellen.count()) === 0) continue; // de kopregel
    const nummer = (await cellen.nth(0).innerText()).trim();
    const id = (await idsBijNummers(pagina, [nummer])).get(nummer) ?? '';
    if (!isVanDitScenario(id)) continue;
    const termijn = (await cellen.nth(3).innerText()).trim();
    const einde = (await cellen.nth(2).innerText()).trim();
    regels.push({
      melding: idUitSpecificatie(id),
      termijnstatus: TERMIJNSTATUS.exec(termijn)?.[2] ?? null,
      uitleg: termijn,
      einddatum: einde === 'onbekend' ? null : kalenderdatum(einde),
      termijn: TERMIJNSTATUS.exec(termijn)?.[1] ? 'beslistermijn' : null,
      tekst: (await cellen.allInnerTexts()).join('\n'),
    });
  }
  return regels;
}
