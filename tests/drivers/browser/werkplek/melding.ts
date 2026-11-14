import type { Page } from 'playwright';
import type { UitkomstInzien, UitkomstOppakken } from '../../../dsl/poorten.ts';
import { uniekId } from '../../context.ts';
import { type IngelogdePagina, werkplek } from './browser.ts';

// Het scherm van één melding (`/meldingen/:id`): bekijken, oppakken en de status.

export async function bekijkMelding(ingelogd: IngelogdePagina, melding: string): Promise<UitkomstInzien> {
  const pagina = await openMelding(ingelogd, melding);
  return (await pagina.getByRole('alert').isVisible()) ? 'geweigerd' : 'getoond';
}

export async function pakOp(ingelogd: IngelogdePagina, melding: string): Promise<UitkomstOppakken> {
  const pagina = await openMelding(ingelogd, melding);
  const knop = pagina.getByRole('button', { name: `Oppakken melding ${uniekId(melding)}` });
  if (!(await knop.isVisible())) return 'geweigerd';
  await knop.click();
  const status = pagina.getByRole('status');
  await status.filter({ hasText: /\S/ }).waitFor();
  return (await status.innerText()).includes('is opgepakt') ? 'opgepakt' : 'geweigerd';
}

export async function statusVan(ingelogd: IngelogdePagina, melding: string): Promise<string> {
  const pagina = await openMelding(ingelogd, melding);
  // De waarde naast het begrip "Status" in de gegevenslijst van de melding.
  const status = pagina
    .getByRole('term')
    .filter({ hasText: /^Status$/ })
    .locator('xpath=following-sibling::dd[1]');
  return (await status.innerText()).trim();
}

/** Opent /meldingen/:id en wacht tot de melding of de weigering er staat. */
export async function openMelding(ingelogd: IngelogdePagina, melding: string): Promise<Page> {
  const pagina = await ingelogd();
  await pagina.goto(werkplek(`/meldingen/${encodeURIComponent(uniekId(melding))}`));
  await pagina
    .getByRole('term')
    .filter({ hasText: /^Status$/ })
    .or(pagina.getByRole('alert'))
    .first()
    .waitFor();
  return pagina;
}
