import type { Page } from 'playwright';
import { legVast, omgeving, uniekId } from '../drivers/context.ts';
import { BeheerTestgegevensViaDeDatabase, sluitDatabases } from '../drivers/database/testgegevens-via-de-database.ts';
import {
  bewaarSporen,
  cspSchendingen,
  logIn,
  nieuweContext,
  sluitBrowser,
} from '../drivers/browser/werk-via-de-browser.ts';

// Een vol verslag achter het echte nginx (#258; dreigingsmodel verslag.md D2 en VS4). nginx laat op `/api/` de
// standaard van 1 MB toe, de BFF en de API op het concept `VERSLAG_JSON_LIMIET` (1 MB); elders 100 kB. Twee dingen:
// - Fatima vult in de werkplek alle zeven onderwerpen met 10.000 tekens, vooral van 3 bytes, met accenten en
//   regeleinden, en slaat op. Het verzoek is groter dan 100 kB, komt door nginx, BFF en API, en na herladen staat
//   elk onderwerp er precies zo;
// - de grootste body die Zod op het concept doorlaat (7 x 22.408 tekens als `\uXXXX`, ruim 940 kB) komt door nginx
//   en de BFF: de API weigert hem om de inhoud (400 of 422), niet nginx of de BFF om de grootte (413). Het concept
//   verandert daardoor niet.
// Fatima is een synthetische consulent; de melding zet de toets zelf klaar (LES-0011). Alle tekst is synthetisch.

/** De grens van het domein per onderwerp (`MAX_INHOUD` in `verslag.ts`), in UTF-16-tekens zoals `length`. */
const MAX_INHOUD = 10_000;
const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const;
/** De standaardgrens van de BFF en de API buiten de grote routes. */
const STANDAARDGRENS = 100 * 1024;

let fouten = 0;

function toets(goed: boolean, naam: string, uitleg = ''): void {
  if (goed) {
    console.log(`ok: ${naam}`);
    return;
  }
  fouten += 1;
  console.log(`FOUT: ${naam}${uitleg ? `: ${uitleg}` : ''}`);
}

/**
 * 10.000 tekens voor onderwerp `letter`: vooral tekens van 3 bytes, met accenten en regeleinden. Eindigt op een punt:
 * het domein haalt witruimte aan begin en eind weg (`leeg` in `verslag.ts`).
 */
function volleInhoud(letter: string): string {
  const regel = `Synthetisch onderwerp ${letter}: ${'€—…'.repeat(30)} één café\n`;
  return `${regel.repeat(Math.ceil(MAX_INHOUD / regel.length)).slice(0, MAX_INHOUD - 1)}.`;
}

const onderwerp = (pagina: Page, letter: string) => pagina.getByRole('region', { name: `Onderwerp ${letter}` });
const inhoudVan = (pagina: Page, letter: string) =>
  onderwerp(pagina, letter).getByRole('textbox', { name: `Inhoud onderwerp ${letter}` });

/** Opent het verslag en wacht tot het laatste onderwerp er staat. */
async function openVerslag(pagina: Page, url: string): Promise<void> {
  await pagina.goto(url);
  await onderwerp(pagina, 'g').waitFor();
}

/** De onderwerpen waarvan de inhoud op het scherm niet gelijk is aan wat is ingevuld. */
async function afwijkend(pagina: Page): Promise<string[]> {
  const anders: string[] = [];
  for (const letter of LETTERS) {
    if ((await inhoudVan(pagina, letter).inputValue()) !== volleInhoud(letter)) anders.push(letter);
  }
  return anders;
}

/**
 * Stuurt vanuit de pagina de grootste body die Zod op het concept doorlaat: per onderwerp 8 + 20.000 + 2.000 + 400
 * tekens die JSON als `\uXXXX` schrijft (6 bytes per teken). Met de CSRF-header, zoals de werkplek. Geeft de status
 * en het aantal bytes van de body.
 */
async function stuurGrootsteBody(pagina: Page, pad: string): Promise<{ status: number; bytes: number }> {
  return pagina.evaluate(async (pad) => {
    const teken = '\u0001';
    const { conceptversie } = (await (await fetch(pad)).json()) as { conceptversie: number };
    const body = JSON.stringify({
      conceptversie,
      onderwerpen: Array.from({ length: 7 }, () => ({
        letter: teken.repeat(8),
        inhoud: teken.repeat(20_000),
        nietVanToepassing: { reden: teken.repeat(2_000) },
        herkomst: teken.repeat(400),
      })),
    });
    const antwoord = await fetch(pad, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Werkplek': '1' },
      body,
    });
    return { status: antwoord.status, bytes: new TextEncoder().encode(body).length };
  }, pad);
}

let mislukt = true;
let schendingen: string[];
try {
  legVast('Fatima', 'Vlietdorp');
  await new BeheerTestgegevensViaDeDatabase().wijsMeldingToe('Vlietdorp', 'T-vol-verslag', '2026-11-02', 'Fatima');
  const id = uniekId('T-vol-verslag');
  const pad = `/api/meldingen/${encodeURIComponent(id)}/verslag`;
  const pagina = await logIn(await nieuweContext(), 'Fatima');
  const url = new URL(`/meldingen/${encodeURIComponent(id)}/verslag`, omgeving('WERKPLEK_URL')).href;
  await openVerslag(pagina, url);

  // Alle zeven vol, met een herkomst, en opslaan.
  for (const letter of LETTERS) {
    await inhoudVan(pagina, letter).fill(volleInhoud(letter));
    await onderwerp(pagina, letter)
      .getByRole('textbox', { name: `Herkomst onderwerp ${letter}` })
      .fill('gesprek');
  }
  const [verzoek] = await Promise.all([
    pagina.waitForRequest((r) => r.method() === 'PUT' && new URL(r.url()).pathname === pad),
    pagina.getByRole('button', { name: 'Opslaan' }).click(),
  ]);
  const antwoord = await verzoek.response();
  const bytes = Buffer.byteLength(verzoek.postData() ?? '');
  toets(
    bytes > STANDAARDGRENS,
    'vol verslag: het verzoek is groter dan de standaardgrens van 100 kB',
    `${bytes} bytes`,
  );
  toets(antwoord?.status() === 200, 'vol verslag: opgeslagen door nginx, BFF en API', `status ${antwoord?.status()}`);
  const opgeslagen = pagina.getByRole('status').getByText('Het concept is opgeslagen.');
  const alert = pagina.getByRole('alert');
  await opgeslagen.or(alert).first().waitFor();
  toets(await opgeslagen.isVisible(), 'vol verslag: het scherm meldt dat het concept is opgeslagen');
  console.log(`   (${bytes} bytes)`);

  await openVerslag(pagina, url);
  const naHerladen = await afwijkend(pagina);
  toets(
    naHerladen.length === 0,
    'vol verslag: na herladen elk onderwerp precies zo',
    `anders: ${naHerladen.join(', ')}`,
  );

  // De grootste body die Zod doorlaat: niet 413, maar een weigering om de inhoud.
  const grootste = await stuurGrootsteBody(pagina, pad);
  toets(grootste.bytes > 940_000, 'grootste body: ruim 940 kB', `${grootste.bytes} bytes`);
  toets(
    grootste.status === 400 || grootste.status === 422,
    'grootste body: door nginx en de BFF, door de API geweigerd om de inhoud (400 of 422, niet 413)',
    `status ${grootste.status}`,
  );
  console.log(`   (${grootste.bytes} bytes, status ${grootste.status})`);

  await openVerslag(pagina, url);
  const naWeigering = await afwijkend(pagina);
  toets(naWeigering.length === 0, 'grootste body: het concept is niet veranderd', `anders: ${naWeigering.join(', ')}`);
  mislukt = false;
} finally {
  schendingen = cspSchendingen();
  await bewaarSporen('vol-verslag', mislukt || fouten > 0 || schendingen.length > 0);
  await sluitBrowser();
  await sluitDatabases();
}

for (const schending of schendingen) console.log(`FOUT: schending van de CSP: ${schending}`);
fouten += schendingen.length;

if (fouten > 0) {
  console.log(`Vol verslag: ${fouten} fout(en).`);
  process.exit(1);
}
console.log('Vol verslag: past achter nginx, en de grootste body komt tot de API.');
