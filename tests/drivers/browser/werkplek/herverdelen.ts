import { uniekId } from '../../context.ts';
import { type Handeling, werkplek } from './browser.ts';

// Toewijzen en herverdelen door de teamleider (R-010; T2), op de teamwerkvoorraad (`/team`): per regel de knop, en
// onder de regel het formulier met de consulent (op naam, uit de consulenten van het team van de melding), de reden
// en de toelichting. Het scherm toetst niets zelf (beslispunt D): een poging zonder reden gaat naar de API, die met
// 422 weigert. Alleen de pogingen die het scherm aanbiedt; de andere drie scenario's van `herverdelen.feature` staan in
// ALLEEN_VIA_DE_API (tests/scenarios.ts).

const escape = (tekst: string): string => tekst.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Wat het scherm zegt bij een weigering die de API-driver ook "geweigerd" noemt: een invoerfout bij een veld (422)
 * of geweigerd op toegang (404). Elke andere fout (bezet, geen antwoord, een fout die het scherm niet kent) laat de
 * handeling falen, net als in de API-driver.
 */
const GEWEIGERD = /Kijk bij het veld wat er mist\.|is geweigerd:/;

export const herverdeel: Handeling<'herverdeel'> = async (ingelogd, melding, naar, reden, toelichting) => {
  const pagina = await ingelogd();
  await pagina.goto(werkplek('/team'));
  const id = uniekId(melding);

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
  const knop = tabel.getByRole('button', { name: new RegExp(`^(Toewijzen|Herverdelen) melding ${escape(id)}$`) });
  const volgende = pagina.getByRole('button', { name: 'Volgende', exact: true });
  while (!(await knop.count()) && (await volgende.isVisible()) && (await volgende.isEnabled())) await volgende.click();
  if ((await knop.count()) !== 1) throw new Error(`De teamwerkvoorraad biedt ${melding} niet aan om te herverdelen`);
  await knop.click();

  const formulier = pagina.getByRole('form', { name: new RegExp(`^Melding ${escape(id)} (toewijzen|herverdelen)$`) });
  const consulent = formulier.getByRole('combobox', { name: 'Consulent' });
  // De consulent op naam, zoals de teamleider hem kiest: de testgegevens geven elk teamlid zijn synthetische naam.
  const opties = (await consulent.getByRole('option').allInnerTexts()).filter((o) =>
    new RegExp(`^${escape(naar)}\\b`).test(o.trim()),
  );
  if (opties.length !== 1)
    throw new Error(`De keuzelijst biedt ${naar} niet precies één keer aan: ${opties.join(', ')}`);
  await consulent.selectOption({ label: opties[0]?.trim() ?? '' });

  if (reden !== null) {
    const keuzelijst = formulier.getByRole('combobox', { name: 'Reden' });
    const label = (await keuzelijst.getByRole('option').allInnerTexts()).find(
      (o) => o.trim().toLowerCase() === reden.toLowerCase(),
    );
    if (!label) throw new Error(`De keuzelijst biedt de reden ${reden} niet aan`);
    await keuzelijst.selectOption({ label: label.trim() });
  }
  if (toelichting !== null) await formulier.getByRole('textbox', { name: 'Toelichting' }).fill(toelichting);
  await formulier.getByRole('button', { name: 'Bevestigen' }).click();

  const bevestiging = pagina.getByRole('status').getByText(`Melding ${id} is toegewezen aan`);
  await bevestiging.or(fout).first().waitFor();
  if (await bevestiging.isVisible()) return 'herverdeeld';
  const tekst = await fout.innerText();
  if (GEWEIGERD.test(tekst)) return 'geweigerd';
  throw new Error(`Herverdelen van ${melding}: ${tekst}`);
};
