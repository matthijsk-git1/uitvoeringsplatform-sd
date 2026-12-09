import { idVanTeam, teamnaam } from '../../context.ts';
import { type Handeling, werkplek } from './browser.ts';

// Werk overdragen door de teamleider (R-010, C-R06; T3), op `/team/overdragen`: het team (een keuzelijst bij meer dan
// één eigen team), van wie en naar wie op naam, de reden en de toelichting, dan Overdragen. Het scherm toetst niets
// zelf (beslispunt D): een poging zonder reden gaat naar de API, die met 422 weigert. Alleen de pogingen die het scherm
// aanbiedt; de andere drie scenario's van `overdragen.feature` staan in ALLEEN_VIA_DE_API (tests/scenarios.ts).

const escape = (tekst: string): string => tekst.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Wat het scherm zegt bij een weigering die de API-driver ook "geweigerd" noemt: een invoerfout bij een veld (422),
 * geweigerd op toegang (404) of zonder de rol teamleider (403). Elke andere fout (bezet, geen antwoord, een fout die
 * het scherm niet kent) laat de handeling falen, net als in de API-driver.
 */
const GEWEIGERD =
  /Kijk bij het veld wat er mist\.|Overdragen is geweigerd:|Alleen een teamleider kan werk overdragen\./;

export const draagWerkOver: Handeling<'draagWerkOver'> = async (ingelogd, team, van, naar, reden, toelichting) => {
  const pagina = await ingelogd();
  await pagina.goto(werkplek('/team/overdragen'));
  const formulier = pagina.getByRole('form', { name: 'Werk overdragen' });
  const fout = pagina.getByRole('alert').first();
  const geen = pagina.getByText('Je bent van geen team teamleider.', { exact: false });
  await formulier.or(fout).or(geen).first().waitFor();
  if (await fout.isVisible()) {
    const tekst = await fout.innerText();
    if (GEWEIGERD.test(tekst)) return 'geweigerd';
    throw new Error(`Werk overdragen: ${tekst}`);
  }
  if (!(await formulier.isVisible())) throw new Error(`Werk overdragen biedt ${team} niet aan: geen eigen teams`);

  // Het team: met één eigen team staat het er als zin, met meer is het een keuze op het interne ID.
  const teamkeuze = formulier.getByRole('combobox', { name: 'Team' });
  if ((await teamkeuze.count()) > 0) {
    await teamkeuze.selectOption(idVanTeam(team));
  } else if (
    !(await formulier.getByText(`Het werk gaat over binnen ${teamnaam(team)}.`, { exact: true }).isVisible())
  ) {
    throw new Error(`Werk overdragen biedt ${team} niet aan`);
  }

  // Van en naar op naam, zoals de teamleider ze kiest: de testgegevens geven elk teamlid zijn synthetische naam.
  const kiesConsulent = async (veld: string, wie: string) => {
    const keuzelijst = formulier.getByRole('combobox', { name: veld });
    const opties = (await keuzelijst.getByRole('option').allInnerTexts()).filter((o) =>
      new RegExp(`^${escape(wie)}\\b`).test(o.trim()),
    );
    if (opties.length !== 1) throw new Error(`${veld} biedt ${wie} niet precies één keer aan: ${opties.join(', ')}`);
    await keuzelijst.selectOption({ label: opties[0]?.trim() ?? '' });
  };
  await kiesConsulent('Van consulent', van);
  await kiesConsulent('Naar consulent', naar);

  if (reden !== null) {
    const keuzelijst = formulier.getByRole('combobox', { name: 'Reden' });
    const label = (await keuzelijst.getByRole('option').allInnerTexts()).find(
      (o) => o.trim().toLowerCase() === reden.toLowerCase(),
    );
    if (!label) throw new Error(`De keuzelijst biedt de reden ${reden} niet aan`);
    await keuzelijst.selectOption({ label: label.trim() });
  }
  if (toelichting !== null) await formulier.getByRole('textbox', { name: 'Toelichting' }).fill(toelichting);
  await formulier.getByRole('button', { name: 'Overdragen' }).click();

  // De bevestiging noemt het aantal: "2 meldingen van … zijn overgedragen", of "Er is niets overgedragen: …".
  const bevestiging = pagina.getByRole('status').getByText(/overgedragen/);
  await bevestiging.or(fout).first().waitFor();
  if (await bevestiging.isVisible()) {
    const tekst = await bevestiging.innerText();
    if (tekst.startsWith('Er is niets overgedragen')) return { overgedragen: 0 };
    const aantal = /^(\d+) melding/.exec(tekst)?.[1];
    if (aantal === undefined) throw new Error(`Werk overdragen: onverwachte bevestiging "${tekst}"`);
    return { overgedragen: Number(aantal) };
  }
  const tekst = await fout.innerText();
  if (GEWEIGERD.test(tekst)) return 'geweigerd';
  throw new Error(`Werk overdragen: ${tekst}`);
};
