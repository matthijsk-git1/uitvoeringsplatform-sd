import type { Locator, Page } from 'playwright';
import { apiId, teamnaam } from '../../context.ts';
import { type Handeling, type IngelogdePagina, nummerOpHetScherm, werkplek } from './browser.ts';

// Toewijzen en herverdelen door de teamleider (R-010; T2), op de teamwerkvoorraad (`/team`): per regel de knop, en
// onder de regel het formulier met de consulent (op naam, uit de consulenten van het team van de melding), de reden
// en de toelichting. Het scherm toetst niets zelf (beslispunt D): een poging zonder reden gaat naar de API, die met
// 422 weigert. Alleen de pogingen die het scherm aanbiedt; de andere drie scenario's van `herverdelen.feature` staan in
// ALLEEN_VIA_DE_API (tests/scenarios.ts). Met hetzelfde formulier gaat een melding naar een ander team (AUD-017).

const escape = (tekst: string): string => tekst.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Wat het scherm zegt bij een weigering die de API-driver ook "geweigerd" noemt: een invoerfout bij een veld (422)
 * of geweigerd op toegang (404). Elke andere fout (bezet, geen antwoord, een fout die het scherm niet kent) laat de
 * handeling falen, net als in de API-driver.
 */
const GEWEIGERD = /Kijk bij het veld wat er mist\.|is geweigerd:/;

/** Opent bij de melding het formulier op de teamwerkvoorraad. */
async function openFormulier(
  ingelogd: IngelogdePagina,
  melding: string,
): Promise<{ readonly pagina: Page; readonly formulier: Locator; readonly fout: Locator; readonly nummer: string }> {
  const pagina = await ingelogd();
  const nummer = await nummerOpHetScherm(pagina, apiId(melding));
  await pagina.goto(werkplek('/team'));

  // De knoppen staan er pas als de eigen teams binnen zijn; een fout of een lege lijst staat er dan al.
  const tabel = pagina.getByRole('table', { name: /^Teamwerkvoorraad/ });
  const fout = pagina.getByRole('alert').first();
  await tabel
    .getByRole('button', { name: /^(Toewijzen|Herverdelen) melding / })
    .first()
    .or(fout)
    .or(pagina.getByText('Er liggen geen meldingen bij jouw teams.'))
    .first()
    .waitFor();
  if (await fout.isVisible()) throw new Error(`De teamwerkvoorraad: ${await fout.innerText()}`);
  const knop = tabel.getByRole('button', { name: new RegExp(`^(Toewijzen|Herverdelen) melding ${nummer}$`) });
  await pagina.getByRole('searchbox', { name: 'Zoek op zaaknummer' }).fill(nummer);
  if ((await knop.count()) !== 1) throw new Error(`De teamwerkvoorraad biedt ${melding} niet aan om te herverdelen`);
  await knop.click();
  const formulier = pagina.getByRole('form', { name: new RegExp(`^Melding ${nummer} (toewijzen|herverdelen)$`) });
  return { pagina, formulier, fout, nummer };
}

async function kiesReden(formulier: Locator, reden: string): Promise<void> {
  const keuzelijst = formulier.getByRole('combobox', { name: 'Reden' });
  const label = (await keuzelijst.getByRole('option').allInnerTexts()).find(
    (o) => o.trim().toLowerCase() === reden.toLowerCase(),
  );
  if (!label) throw new Error(`De keuzelijst biedt de reden ${reden} niet aan`);
  await keuzelijst.selectOption({ label: label.trim() });
}

/** Bevestigt, en zegt of de bevestiging kwam of een weigering; elke andere fout laat de handeling falen. */
async function bevestig(formulier: Locator, bevestiging: Locator, fout: Locator, wat: string): Promise<boolean> {
  await formulier.getByRole('button', { name: 'Bevestigen' }).click();
  await bevestiging.or(fout).first().waitFor();
  if (await bevestiging.isVisible()) return true;
  const tekst = await fout.innerText();
  if (GEWEIGERD.test(tekst)) return false;
  throw new Error(`${wat}: ${tekst}`);
}

/** In het formulier staat waarom de melding bij dit team ligt (R-082). */
export const ligtDoorDeWijkBijHetTeam: Handeling<'ligtDoorDeWijkBijHetTeam'> = async (ingelogd, melding) => {
  const { formulier } = await openFormulier(ingelogd, melding);
  await formulier.waitFor();
  return formulier.getByText(/^Deze melding kwam bij dit team door de wijk/).isVisible();
};

export const herverdeel: Handeling<'herverdeel'> = async (ingelogd, melding, naar, reden, toelichting) => {
  const { pagina, formulier, fout, nummer } = await openFormulier(ingelogd, melding);
  const consulent = formulier.getByRole('combobox', { name: 'Consulent' });
  // De consulent op naam, zoals de teamleider hem kiest: de testgegevens geven elk teamlid zijn synthetische naam.
  const opties = (await consulent.getByRole('option').allInnerTexts()).filter((o) =>
    new RegExp(`^${escape(naar)}\\b`).test(o.trim()),
  );
  if (opties.length !== 1)
    throw new Error(`De keuzelijst biedt ${naar} niet precies één keer aan: ${opties.join(', ')}`);
  await consulent.selectOption({ label: opties[0]?.trim() ?? '' });

  if (reden !== null) await kiesReden(formulier, reden);
  if (toelichting !== null) await formulier.getByRole('textbox', { name: 'Toelichting' }).fill(toelichting);

  const bevestiging = pagina.getByRole('status').getByText(`Melding ${nummer} is toegewezen aan`);
  const gelukt = await bevestig(formulier, bevestiging, fout, `Herverdelen van ${melding}`);
  return gelukt ? 'herverdeeld' : 'geweigerd';
};

/** Naar een ander team: in hetzelfde formulier eerst "Naar een ander team", en dan het team op naam (AUD-017). */
export const draagAanAnderTeamOver: Handeling<'draagAanAnderTeamOver'> = async (ingelogd, melding, team, reden) => {
  const { pagina, formulier, fout, nummer } = await openFormulier(ingelogd, melding);
  await formulier.getByRole('radio', { name: 'Naar een ander team' }).check();
  await formulier.getByRole('combobox', { name: 'Team' }).selectOption({ label: teamnaam(team) });
  if (reden !== null) await kiesReden(formulier, reden);

  const bevestiging = pagina
    .getByRole('status')
    .getByText(`Melding ${nummer} ligt nu bij ${teamnaam(team)}.`, { exact: false });
  const gelukt = await bevestig(formulier, bevestiging, fout, `Overdragen van ${melding} aan ${team}`);
  return gelukt ? 'overgedragen' : 'geweigerd';
};
