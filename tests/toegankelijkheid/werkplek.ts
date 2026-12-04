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
import { alleSchermen, type Gebruiker, TESTGEBRUIKERS } from './werkplek/scherm.ts';

// Geautomatiseerde toegankelijkheidscheck van de werkplek (PoC-plan week 2, ADR-0006): axe op
// elke pagina en toestand van de werkplek, met de regels voor WCAG 2.0, 2.1 en 2.2 op niveau A
// en AA. Elke overtreding laat de check falen. Een automatische check vindt maar een deel van
// de problemen; handmatig toetsen blijft nodig. Het Keycloak-formulier is niet van ons en valt
// erbuiten. Draait in de omgevingstest, terwijl de werkplek in vite preview draait.
// De schermen staan elk in een eigen bestand in `werkplek/` (zie `werkplek/scherm.ts`); de check loopt ze af
// op de volgorde van hun nummer, en per scherm de toestanden op volgorde.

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

// Per gebruiker één pagina, pas gemaakt bij de eerste toestand die hem nodig heeft: zonder sessie een nieuwe
// context, anders ingelogd als de testgebruiker van die gebruiker.
const paginas = new Map<Gebruiker, Page>();
async function paginaVan(wie: Gebruiker, beheer: BeheerTestgegevensViaDeDatabase): Promise<Page> {
  let pagina = paginas.get(wie);
  if (!pagina) {
    if (wie === 'anoniem') pagina = await (await nieuweContext()).newPage();
    else {
      const testgebruiker: { naam: string; ookConsulent?: boolean } = TESTGEBRUIKERS[wie];
      if (testgebruiker.ookConsulent) await beheer.werktOokAlsConsulent(testgebruiker.naam);
      pagina = await logIn(await nieuweContext(), testgebruiker.naam);
    }
    paginas.set(wie, pagina);
  }
  return pagina;
}

// Ook de CSP: een pagina die alleen zonder de securityheaders werkt, is niet af (LES-0006).
let schendingen: string[];
let mislukt = true;
const beheer = new BeheerTestgegevensViaDeDatabase();
try {
  const schermen = await alleSchermen();
  // Synthetische testgegevens; elk scherm zet klaar wat het nodig heeft.
  nieuwScenario();
  for (const { naam, gemeente } of Object.values(TESTGEBRUIKERS)) legVast(naam, gemeente);
  for (const scherm of schermen) await scherm.testgegevens?.(beheer);

  for (const scherm of schermen) {
    for (const toestand of scherm.toestanden) {
      const pagina = await paginaVan(toestand.wie ?? scherm.wie, beheer);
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
  // Wat de schermen klaarzetten, gaat er weer af (LES-0011): een rol die een testgebruiker voor deze check kreeg, en
  // de lidmaatschappen van de testteams, zodat de teamwerkvoorraad van Tara niet groeit (#275).
  try {
    await beheer.ruimOp();
  } finally {
    await sluitDatabases();
  }
}

for (const schending of schendingen) console.log(`FOUT: schending van de CSP: ${schending}`);
overtredingen += schendingen.length;

if (overtredingen > 0) {
  console.log(`Toegankelijkheid: ${overtredingen} overtreding(en) van WCAG A/AA gevonden.`);
  process.exit(1);
}
console.log('Toegankelijkheid: geen overtredingen van WCAG A/AA gevonden door axe.');
