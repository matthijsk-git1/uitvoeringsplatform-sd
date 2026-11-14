import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from 'playwright';
import { legVast, nieuwScenario } from '../drivers/context.ts';
import { BeheerTestgegevensViaDeDatabase, sluitDatabases } from '../drivers/database/testgegevens-via-de-database.ts';
import {
  bewaarSporen,
  cspSchendingen,
  logIn,
  nieuweContext,
  sluitBrowser,
} from '../drivers/browser/werk-via-de-browser.ts';
import { melding } from './werkplek/melding.ts';
import type { Scherm } from './werkplek/scherm.ts';
import { startscherm } from './werkplek/startscherm.ts';
import { werkvoorraad } from './werkplek/werkvoorraad.ts';

// Geautomatiseerde toegankelijkheidscheck van de werkplek (PoC-plan week 2, ADR-0006): axe op
// elke pagina en toestand van de werkplek, met de regels voor WCAG 2.0, 2.1 en 2.2 op niveau A
// en AA. Elke overtreding laat de check falen. Een automatische check vindt maar een deel van
// de problemen; handmatig toetsen blijft nodig. Het Keycloak-formulier is niet van ons en valt
// erbuiten. Draait in de omgevingstest, terwijl de werkplek in vite preview draait.
// Per scherm staan de toestanden in `werkplek/<scherm>.ts`; een nieuw scherm is een nieuw bestand en een
// regel in SCHERMEN. De check loopt de schermen in deze volgorde af, en per scherm de toestanden op volgorde.

const SCHERMEN: readonly Scherm[] = [startscherm, werkvoorraad, melding];

const NORMEN = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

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
  // Synthetische testgegevens voor Fatima; elk scherm zet klaar wat het nodig heeft.
  nieuwScenario();
  legVast('Fatima', 'Vlietdorp');
  const beheer = new BeheerTestgegevensViaDeDatabase();
  for (const scherm of SCHERMEN) await scherm.testgegevens?.(beheer);

  // Eén pagina zonder sessie en één ingelogd als Fatima, elk pas bij het eerste scherm dat hem nodig heeft.
  let anoniem: Page | undefined;
  let consulent: Page | undefined;
  for (const scherm of SCHERMEN) {
    const pagina =
      scherm.wie === 'anoniem'
        ? (anoniem ??= await (await nieuweContext()).newPage())
        : (consulent ??= await logIn(await nieuweContext(), 'Fatima'));
    for (const toestand of scherm.toestanden) {
      await toestand.zet(pagina);
      await controleer(pagina, toestand.naam);
    }
  }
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
