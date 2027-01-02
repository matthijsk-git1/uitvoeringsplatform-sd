import { AxeBuilder } from '@axe-core/playwright';
import type { Page, Request } from 'playwright';
import { legVast, nieuwScenario } from '../drivers/context.ts';
import { BeheerInkomenstestgegevensViaDeDatabase } from '../drivers/database/inkomenstestgegevens.ts';
import { BeheerJeugdtestgegevensViaDeDatabase } from '../drivers/database/jeugdtestgegevens.ts';
import { BeheerTestgegevensViaDeDatabase, sluitDatabases } from '../drivers/database/testgegevens-via-de-database.ts';
import {
  bewaarSporen,
  cspSchendingen,
  logIn,
  nieuweContext,
  sluitBrowser,
} from '../drivers/browser/werk-via-de-browser.ts';
import { formatenVoor } from './formaten.ts';
import { alleSchermen, type Gebruiker, TESTGEBRUIKERS } from './werkplek/scherm.ts';

// Geautomatiseerde toegankelijkheidscheck van de werkplek (PoC-plan week 2, ADR-0006): axe op
// elke pagina en toestand van de werkplek, met de regels voor WCAG 2.0, 2.1 en 2.2 op niveau A
// en AA. Elke overtreding laat de check falen. Een automatische check vindt maar een deel van
// de problemen; handmatig toetsen blijft nodig. Het Keycloak-formulier is niet van ons en valt
// erbuiten. Draait in de omgevingstest, terwijl de werkplek in vite preview draait.
// De schermen staan elk in een eigen bestand in `werkplek/` (zie `werkplek/scherm.ts`); de check loopt ze af
// op de volgorde van hun nummer, en per scherm de toestanden op volgorde.

const NORMEN = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const FORMATEN = formatenVoor(process.env['AXE_FORMATEN']);
// Een groene run zegt alleen iets over wat hij controleerde (LES-0003).
console.log(`Formaten: ${FORMATEN.map((formaat) => `${formaat.naam} (${formaat.breedte} pixels breed)`).join(' en ')}`);

let overtredingen = 0;

// #254, besluit B2 in docs/ontwerp/plan-achterstand-in-sporen.md: de doelbalk is een vaste tekst per scherm
// (`Doelbalk.tsx`), maar het doel in de audit zet de API. Per toestand merken we de audittrail van de gemeente vóór
// `zet`, en lezen daarna de nieuwe auditregels van deze gebruiker. Staat er een doelbalk op het scherm, dan moet de
// laatste auditregel, en elke andere die erbij kwam, een doel hebben dat de balk noemt: de code ("Doel: …") of de
// zin over de audit (zoals "werk verdelen" op de teamwerkvoorraad), ook als die nog dichtgeklapt is. Zonder balk of zonder nieuwe regel valt er niets
// te vergelijken. Verandert de API het doel van een route, dan faalt deze check in plaats van dat de balk stil fout is.
let doelbalkVergeleken = 0;

// Per pagina de verzoeken die nog lopen (zie `paginaVan`). Een verzameling en geen teller: de luisteraars komen
// pas na het inloggen, en een verzoek dat toen al liep en daarna klaar is, mag de stand niet onder nul brengen.
const openVerzoeken = new WeakMap<Page, Set<Request>>();

function telVerzoeken(pagina: Page): void {
  const lopend = new Set<Request>();
  openVerzoeken.set(pagina, lopend);
  const klaar = (verzoek: Request) => lopend.delete(verzoek);
  pagina.on('request', (verzoek) => lopend.add(verzoek));
  pagina.on('requestfinished', klaar);
  pagina.on('requestfailed', klaar);
}

/** Wacht tot er geen verzoek meer loopt, hoogstens vijf seconden; daarna gaat de vergelijking door met wat er staat. */
async function geenOpenVerzoeken(pagina: Page): Promise<void> {
  const tot = Date.now() + 5000;
  while ((openVerzoeken.get(pagina)?.size ?? 0) > 0 && Date.now() < tot) await pagina.waitForTimeout(50);
}

async function vergelijkDoelbalk(
  pagina: Page,
  naam: string,
  beheer: BeheerTestgegevensViaDeDatabase,
  wie: Gebruiker,
  merkteken: string | undefined,
): Promise<void> {
  if (wie === 'anoniem' || merkteken === undefined) return;
  const balk = pagina.locator('.doelbalk');
  if ((await balk.count()) === 0) return;
  const tekst = ((await balk.first().textContent()) ?? '').replace(/\s+/g, ' ');
  const code = /Doel: ([^.]+)\./.exec(tekst)?.[1];
  const { naam: medewerker, gemeente } = TESTGEBRUIKERS[wie];
  // Wacht tot de verzoeken van het scherm klaar zijn, zodat hun auditregels er staan en niet in de volgende toestand
  // vallen. Niet `networkidle`: een scherm dat blijft vragen haalt dat nooit.
  await geenOpenVerzoeken(pagina);
  const regels = await beheer.auditregelsSinds(gemeente, merkteken, medewerker);
  if (regels.length === 0) return;
  doelbalkVergeleken += 1;
  const laatste = regels.at(-1)?.doel;
  const vreemd = [...new Set(regels.map((r) => r.doel))].filter((doel) => !tekst.includes(doel));
  if (code !== undefined && laatste !== undefined && vreemd.length === 0) {
    console.log(`ok: ${naam}: doelbalk "${code}", laatste auditregel "${laatste}"`);
    return;
  }
  overtredingen += 1;
  console.log(
    `FOUT: ${naam}: de doelbalk noemt "${code ?? '(geen code)'}", maar de audit schrijft ook ${vreemd.map((d) => `"${d}"`).join(', ')} ` +
      `(laatste auditregel: "${laatste ?? '-'}"; #254)`,
  );
}

async function controleer(pagina: Page, naam: string): Promise<void> {
  for (const formaat of FORMATEN) {
    await pagina.setViewportSize({ width: formaat.breedte, height: formaat.hoogte });
    const { violations } = await new AxeBuilder({ page: pagina }).withTags(NORMEN).analyze();
    // Als tekst: de tests hebben geen DOM-typen; de browser voert het uit.
    const teBreed = (await pagina.evaluate('document.documentElement.scrollWidth > window.innerWidth')) === true;
    if (violations.length === 0 && !teBreed) {
      console.log(`ok: ${naam} (${formaat.naam})`);
      continue;
    }
    overtredingen += violations.length + (teBreed ? 1 : 0);
    console.log(
      `FOUT: ${naam} (${formaat.naam}): ${violations.length} overtreding(en)${teBreed ? ', breder dan het scherm' : ''}`,
    );
    for (const v of violations) {
      console.log(`  - ${v.id} (${v.impact ?? 'onbekend'}): ${v.help}`);
      for (const n of v.nodes) console.log(`      ${n.target.join(' ')}`);
    }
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
    telVerzoeken(pagina);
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
      const wie = toestand.wie ?? scherm.wie;
      const pagina = await paginaVan(wie, beheer);
      const merkteken = wie === 'anoniem' ? undefined : await beheer.merkAudittrail(TESTGEBRUIKERS[wie].gemeente);
      await toestand.zet(pagina);
      await controleer(pagina, toestand.naam);
      await vergelijkDoelbalk(pagina, toestand.naam, beheer, wie, merkteken);
    }
  }
  // Zonder één vergelijking toetst de check niets meer (bijvoorbeeld als de doelbalk een andere vorm krijgt).
  if (doelbalkVergeleken === 0) {
    overtredingen += 1;
    console.log('FOUT: geen enkele doelbalk vergeleken met de audittrail (#254)');
  } else console.log(`ok: ${doelbalkVergeleken} doelbalk(en) vergeleken met de audittrail`);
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
    await new BeheerInkomenstestgegevensViaDeDatabase().ruimOp();
    await new BeheerJeugdtestgegevensViaDeDatabase().ruimOp();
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
