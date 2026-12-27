import type { Page } from 'playwright';
import { BESLUIT_VAN_DE_RAAD, INGEVULD } from '../../drivers/api/inkomen-via-de-api.ts';
import { vraagOmStukkenAlsTestgegeven } from '../../drivers/database/inkomenstestgegevens.ts';
import { zetAfwijzingBekendgemaakt } from '../bijstandsbesluit.ts';

// Bijzondere bijstand (R-060 tot en met R-063 en R-068 van inkomen) in de toegankelijkheidscheck van het portaal (`../portaal.ts`), in een eigen bestand.
// Elke run voegt een aanvraag van Kees toe en rekent niet op een lege lijst (LES-0011). De andere fouten staan in het schermenboek.

type Controleer = (pagina: Page, naam: string) => Promise<void>;

export async function controleerBijstand(
  kees: Page,
  url: (pad: string) => string,
  controleer: Controleer,
): Promise<void> {
  await kees.goto(url('/'));
  await kees.getByRole('link', { name: 'Bijzondere bijstand aanvragen' }).click();
  await kees.getByRole('group', { name: 'Met wie woont u?' }).waitFor();
  await controleer(kees, 'bijzondere bijstand aanvragen');
  await kees.getByRole('button', { name: 'Aanvraag versturen' }).click();
  await kees.getByText('Kies met wie u woont.').waitFor();
  await controleer(kees, 'bijzondere bijstand aanvragen, zonder antwoorden');

  await kees.getByRole('radio', { name: 'Met mijn partner' }).check();
  await kees.getByRole('textbox', { name: /^Wat was uw inkomen in / }).fill(INGEVULD.maandinkomen);
  await kees.getByRole('radio', { name: 'Ja' }).check();
  await kees.getByRole('textbox', { name: 'Hoe hoog is uw vermogen?' }).fill('9000000');
  await kees.getByRole('textbox', { name: /^Op welk rekeningnummer / }).fill(INGEVULD.rekeningnummer);
  await kees.getByRole('checkbox', { name: 'Ik ontvang berichten over deze aanvraag via dit portaal' }).check();
  await controleer(kees, 'bijzondere bijstand aanvragen, ingevuld met een vermogen');
  await kees.getByRole('button', { name: 'Aanvraag versturen' }).click();
  await kees.getByRole('heading', { level: 1, name: 'Uw aanvraag is ontvangen' }).waitFor();
  await controleer(kees, 'bijzondere bijstand aangevraagd');

  await kees.getByRole('button', { name: 'Besluit versturen' }).click();
  await kees.getByText('Kies eerst een bestand.').waitFor();
  await controleer(kees, 'het besluit van de Raad, zonder bestand');
  await kees
    .getByLabel('Kies het besluit')
    .setInputFiles({ name: 'besluit.pdf', mimeType: 'application/pdf', buffer: BESLUIT_VAN_DE_RAAD });
  await kees.getByRole('button', { name: 'Besluit versturen' }).click();
  await kees.getByRole('status').getByText('Uw besluit is verstuurd.').waitFor();
  await controleer(kees, 'het besluit van de Raad verstuurd');

  await kees.getByRole('link', { name: 'Bekijk uw aanvraag' }).click();
  await kees.getByRole('heading', { level: 1, name: 'Bijzondere bijstand' }).waitFor();
  await controleer(kees, 'een aanvraag voor bijzondere bijstand');

  const aanvraag = decodeURIComponent(new URL(kees.url()).pathname.split('/').at(-1) ?? '');
  await vraagOmStukkenAlsTestgegeven('Vlietdorp', aanvraag);
  await kees.reload();
  await kees.getByRole('region', { name: 'De gemeente vraagt om stukken' }).waitFor();
  await kees.getByRole('button', { name: 'Bewijs van inkomen versturen' }).click();
  await kees.getByText('Kies eerst een bestand.').waitFor();
  await controleer(kees, 'de gemeente vraagt om stukken, zonder bestand');
  await kees.getByRole('link', { name: 'Terug naar mijn zaken' }).click();
  await kees.getByRole('list', { name: 'Uw aanvragen voor bijzondere bijstand' }).waitFor();
  await controleer(kees, 'mijn zaken met een aanvraag voor bijzondere bijstand');

  await kees.goto(url('/berichten'));
  await kees
    .getByRole('link', { name: /^Ontvangstbevestiging van uw aanvraag voor bijzondere bijstand van / })
    .first()
    .click();
  await kees.getByRole('heading', { level: 1, name: 'Uw aanvraag voor bijzondere bijstand is ontvangen' }).waitFor();
  await controleer(kees, 'een bericht over bijzondere bijstand');

  const besloten = await zetAfwijzingBekendgemaakt();
  await kees.goto(url(`/bijstand/aanvragen/${encodeURIComponent(besloten)}`));
  await kees.getByRole('heading', { level: 2, name: 'Het besluit van de gemeente' }).waitFor();
  await controleer(kees, 'het besluit over bijzondere bijstand');
  await kees.goto(url('/berichten'));
  await kees
    .getByRole('link', { name: /^Besluit op uw aanvraag voor bijzondere bijstand van / })
    .first()
    .click();
  await kees.getByText(/^Bezwaar maken kan tot en met /).waitFor();
  await controleer(kees, 'het bericht met het besluit over bijzondere bijstand');

  await kees.goto(url('/bijstand/aanvragen/bestaat-niet'));
  await kees.getByRole('alert').waitFor();
  await controleer(kees, 'aanvraag voor bijzondere bijstand niet gevonden');
}
