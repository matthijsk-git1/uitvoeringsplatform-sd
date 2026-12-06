import type { Dialog, Page } from 'playwright';
import { legVast, nieuwScenario, omgeving, uniekId } from '../drivers/context.ts';
import { BeheerTestgegevensViaDeDatabase, sluitDatabases } from '../drivers/database/testgegevens-via-de-database.ts';
import {
  bewaarSporen,
  cspSchendingen,
  logIn,
  nieuweContext,
  sluitBrowser,
} from '../drivers/browser/werk-via-de-browser.ts';

// Wegklikken uit het verslag met wijzigingen die nog niet zijn opgeslagen (#272): de browser vraagt of je de pagina
// wilt verlaten. `VerslagScherm.tsx` luistert daarvoor op `beforeunload`; de componenttests toetsen die luisteraar in
// jsdom, deze toets wat een consulent in een echte browser ziet. In de volledige Chromium, zoals Terug na uitloggen;
// Chromium vraagt het alleen na een handeling van de gebruiker op de pagina, dus de toets klikt en typt zoals een
// mens. Elke link in de kop laadt een nieuwe pagina (App.tsx heeft geen router), dus een link volgen is wegklikken.
// - niets gewijzigd: geen vraag;
// - een wijziging en dan een link in de kop: de vraag; blijven houdt de invoer op het scherm, verlaten gaat weg;
// - een wijziging en opslaan: daarna geen vraag meer.
// Fatima is een synthetische consulent; de melding zet de toets zelf klaar (LES-0011). Alle tekst is synthetisch.

const PEILDATUM = '2026-11-16';
const TEKST = 'Synthetisch: de inwoner wil weer zelf naar de markt.';
let fouten = 0;

function toets(goed: boolean, naam: string, uitleg = ''): void {
  if (goed) {
    console.log(`ok: ${naam}`);
    return;
  }
  fouten += 1;
  console.log(`FOUT: ${naam}${uitleg ? `: ${uitleg}` : ''}`);
}

const inhoudA = (pagina: Page) => pagina.getByRole('textbox', { name: 'Inhoud onderwerp a' });
const naarDeWerkvoorraad = (pagina: Page) =>
  pagina.getByRole('navigation', { name: 'Werkplek' }).getByRole('link', { name: 'Mijn werkvoorraad' });

/** Opent het verslag en wacht tot het laatste onderwerp er staat. */
async function openVerslag(pagina: Page, adres: string): Promise<void> {
  await pagina.goto(adres);
  await pagina.getByRole('region', { name: 'Onderwerp g' }).waitFor();
}

/** Typt in onderwerp a zoals een mens: klikken en dan toetsen, zodat de pagina een handeling van de gebruiker kent. */
async function typ(pagina: Page, tekst: string): Promise<void> {
  await inhoudA(pagina).click();
  await pagina.keyboard.type(tekst);
}

/**
 * Klikt de link naar de werkvoorraad en geeft de vraag van de browser als die kwam. `antwoord` zegt wat de gebruiker
 * kiest: blijven of verlaten. Zonder vraag wacht hij tot de werkvoorraad er staat.
 */
async function klikWeg(pagina: Page, antwoord: 'blijven' | 'verlaten'): Promise<Dialog | undefined> {
  let vraag: Dialog | undefined;
  const opVraag = (dialog: Dialog) => {
    vraag = dialog;
    void (antwoord === 'verlaten' ? dialog.accept() : dialog.dismiss());
  };
  pagina.on('dialog', opVraag);
  try {
    await naarDeWerkvoorraad(pagina).click({ noWaitAfter: true });
    if (antwoord === 'verlaten') {
      await pagina.getByRole('heading', { level: 1, name: 'Werkvoorraad' }).waitFor();
    } else {
      // Blijven: de pagina laadt niet opnieuw. Wacht hoogstens vijf seconden op de vraag; komt die niet, dan gaat de
      // pagina gewoon weg en zegt de toets dat.
      const tot = Date.now() + 5000;
      while (vraag === undefined && Date.now() < tot) await pagina.waitForTimeout(50);
      await pagina.getByRole('heading', { level: 1 }).first().waitFor();
    }
  } finally {
    pagina.off('dialog', opVraag);
  }
  return vraag;
}

let mislukt = true;
let schendingen: string[];
try {
  nieuwScenario();
  legVast('Fatima', 'Vlietdorp');
  await new BeheerTestgegevensViaDeDatabase().wijsMeldingToe('Vlietdorp', 'T-wegklikken', '2026-11-02', 'Fatima');
  const adres = new URL(
    `/meldingen/${uniekId('T-wegklikken')}/verslag?peildatum=${PEILDATUM}`,
    omgeving('WERKPLEK_URL'),
  ).href;
  const pagina = await logIn(await nieuweContext(true), 'Fatima');

  // Niets gewijzigd: wegklikken zonder vraag.
  await openVerslag(pagina, adres);
  await inhoudA(pagina).click();
  const zonder = await klikWeg(pagina, 'verlaten');
  toets(
    zonder === undefined,
    'niets gewijzigd: wegklikken zonder vraag',
    `de browser vroeg het toch (${zonder?.type()})`,
  );

  // Een wijziging: de vraag. Blijven houdt de invoer; verlaten gaat naar de werkvoorraad.
  await openVerslag(pagina, adres);
  await typ(pagina, TEKST);
  const blijven = await klikWeg(pagina, 'blijven');
  toets(
    blijven?.type() === 'beforeunload',
    'een wijziging: de browser vraagt of je de pagina wilt verlaten',
    blijven === undefined ? 'geen vraag' : `een vraag van de soort ${blijven.type()}`,
  );
  toets(
    pagina.url() === adres && (await inhoudA(pagina).inputValue()) === TEKST,
    'blijven: het verslag staat er nog, met de invoer',
    `op ${pagina.url()}`,
  );
  const verlaten = await klikWeg(pagina, 'verlaten');
  toets(
    verlaten?.type() === 'beforeunload' && new URL(pagina.url()).pathname === '/',
    'verlaten: na de vraag naar de werkvoorraad',
    `op ${pagina.url()}`,
  );

  // Een wijziging en opslaan: daarna geen vraag meer.
  await openVerslag(pagina, adres);
  await typ(pagina, TEKST);
  await pagina.getByRole('button', { name: 'Opslaan' }).click();
  await pagina.getByRole('status').getByText('Het concept is opgeslagen.').waitFor();
  const naOpslaan = await klikWeg(pagina, 'verlaten');
  toets(
    naOpslaan === undefined,
    'opgeslagen: wegklikken zonder vraag',
    `de browser vroeg het toch (${naOpslaan?.type()})`,
  );
  mislukt = false;
} finally {
  schendingen = cspSchendingen();
  await bewaarSporen('wegklikken-verslag', mislukt || fouten > 0 || schendingen.length > 0);
  await sluitBrowser();
  await sluitDatabases();
}

for (const schending of schendingen) console.log(`FOUT: schending van de CSP: ${schending}`);
fouten += schendingen.length;

if (fouten > 0) {
  console.log(`Wegklikken uit het verslag: ${fouten} fout(en).`);
  process.exit(1);
}
console.log('Wegklikken uit het verslag: de browser vraagt het alleen bij wijzigingen die nog niet zijn opgeslagen.');
