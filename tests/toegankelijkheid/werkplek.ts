import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from 'playwright';
import { omgeving, legVast, nieuwScenario, uniekId } from '../drivers/context.ts';
import { BeheerTestgegevensViaDeDatabase, sluitDatabases } from '../drivers/database/testgegevens-via-de-database.ts';
import {
  bewaarSporen,
  cspSchendingen,
  logIn,
  nieuweContext,
  sluitBrowser,
} from '../drivers/browser/werk-via-de-browser.ts';

// Geautomatiseerde toegankelijkheidscheck van de werkplek (PoC-plan week 2, ADR-0006): axe op
// elke pagina en toestand van de werkplek, met de regels voor WCAG 2.0, 2.1 en 2.2 op niveau A
// en AA. Elke overtreding laat de check falen. Een automatische check vindt maar een deel van
// de problemen; handmatig toetsen blijft nodig. Het Keycloak-formulier is niet van ons en valt
// erbuiten. Draait in de omgevingstest, terwijl de werkplek in vite preview draait.

const NORMEN = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const PEILDATUM = '2026-11-16';

const url = (pad: string): string => new URL(pad, omgeving('WERKPLEK_URL')).href;
let overtredingen = 0;

async function controleer(pagina: Page, naam: string): Promise<void> {
  const { violations } = await new AxeBuilder({ page: pagina }).withTags(NORMEN).analyze();
  if (violations.length === 0) {
    console.log(`ok: ${naam}`);
    return;
  }
  overtredingen += violations.length;
  console.log(`FOUT: ${naam}: ${violations.length} overtreding(en)`);
  for (const v of violations) {
    console.log(`  - ${v.id} (${v.impact ?? 'onbekend'}): ${v.help}`);
    for (const n of v.nodes) console.log(`      ${n.target.join(' ')}`);
  }
}

// Ook de CSP: een pagina die alleen zonder de securityheaders werkt, is niet af (LES-0006).
let schendingen: string[];
let mislukt = true;
try {
  // Synthetische meldingen voor Fatima, zo gekozen dat op de peildatum alle vier de
  // termijnstatussen (R-002) op het scherm staan.
  nieuwScenario();
  legVast('Fatima', 'Vlietdorp');
  const beheer = new BeheerTestgegevensViaDeDatabase();
  await beheer.wijsMeldingToe('Vlietdorp', 'T-ruim', '2026-11-02', 'Fatima');
  await beheer.wijsMeldingToe('Vlietdorp', 'T-let-op', '2026-10-12', 'Fatima');
  await beheer.wijsMeldingToe('Vlietdorp', 'T-vandaag', '2026-10-05', 'Fatima');
  await beheer.wijsMeldingToe('Vlietdorp', 'T-verstreken', '2026-09-28', 'Fatima');

  const anoniem = await (await nieuweContext()).newPage();
  await anoniem.goto(url('/'));
  await anoniem
    .getByRole('link', { name: /^Inloggen bij / })
    .first()
    .waitFor();
  await controleer(anoniem, 'startscherm');
  await anoniem.goto(url('/?inloggen=mislukt'));
  await anoniem.getByText('Inloggen is niet gelukt').waitFor();
  await controleer(anoniem, 'startscherm na een mislukte inlog');

  const pagina = await logIn(await nieuweContext(), 'Fatima');
  await pagina.goto(url(`/?peildatum=${PEILDATUM}`));
  await pagina.getByRole('table', { name: /Werkvoorraad/ }).waitFor();
  await controleer(pagina, 'werkvoorraad met alle termijnstatussen');

  const id = uniekId('T-let-op');
  await pagina.goto(url(`/meldingen/${id}?peildatum=${PEILDATUM}`));
  await pagina.getByRole('button', { name: `Oppakken melding ${id}` }).waitFor();
  await controleer(pagina, 'pagina van een melding');

  await pagina.getByRole('button', { name: `Oppakken melding ${id}` }).click();
  await pagina.getByRole('status').getByText('is opgepakt').waitFor();
  await controleer(pagina, 'melding na oppakken, met bevestiging');

  await pagina.goto(url('/meldingen/bestaat-niet'));
  await pagina.getByRole('alert').waitFor();
  await controleer(pagina, 'melding niet gevonden');
  mislukt = false;
} finally {
  schendingen = cspSchendingen();
  // Bij een fout de trace en schermafdrukken van de browser bewaren (BROWSER_SPOREN).
  await bewaarSporen('toegankelijkheid', mislukt || overtredingen > 0 || schendingen.length > 0);
  await sluitBrowser();
  await sluitDatabases();
}

for (const schending of schendingen) console.log(`FOUT: schending van de CSP: ${schending}`);
overtredingen += schendingen.length;

if (overtredingen > 0) {
  console.log(`Toegankelijkheid: ${overtredingen} overtreding(en) van WCAG A/AA gevonden.`);
  process.exit(1);
}
console.log('Toegankelijkheid: geen overtredingen van WCAG A/AA gevonden door axe.');
