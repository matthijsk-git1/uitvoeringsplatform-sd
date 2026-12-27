import { mkdirSync } from 'node:fs';
import { type Browser, type BrowserContext, chromium, type Page } from 'playwright';
import type { WerkMetHetPlatform } from '../../../dsl/poorten.ts';
import { wachtwoord } from '../../api/aanmelden.ts';
import { gebruikersnaam, gemeenteVan, omgeving } from '../../context.ts';
import { idsBij, zaaknummerVan } from '../../database/zaaknummers.ts';

// Wat elke browserdriver deelt: de browser, een context met de CSP-controle en sporen, en inloggen in de
// werkplek of het portaal. Zoeken op rol en toegankelijke naam (testen.md); alleen het inlogformulier van
// Keycloak gebruikt de veld-ID's van Keycloak.

// Tegen het lokale cluster (scripts/cluster/specificaties.sh) zijn de certificaten van een eigen
// CA. VERTROUWDE_SPKI noemt de SHA-256 (base64, met komma's) van de publieke sleutels van precies
// die servercertificaten: Chromium vertrouwt die, en blijft alle andere gewoon controleren.
const vertrouwd = process.env['VERTROUWDE_SPKI'];
const args = vertrouwd ? [`--ignore-certificate-errors-spki-list=${vertrouwd}`] : [];
let browser: Promise<Browser> | undefined;
export const deBrowser = (): Promise<Browser> => (browser ??= chromium.launch({ headless: true, args }));

// Playwright zet de back/forward-cache (bfcache) van Chromium standaard uit, en de headless shell kent
// hem niet. Wat een gebruiker met de knop Terug ziet, toetst alleen de volledige Chromium met de bfcache
// aan (dreigingsmodel VS8). Alleen voor die toets: elders zou Terug anders werken dan de drivers verwachten.
let browserMetTerugcache: Promise<Browser> | undefined;
export const deBrowserMetTerugcache = (): Promise<Browser> =>
  (browserMetTerugcache ??= chromium.launch({
    channel: 'chromium',
    headless: true,
    args,
    ignoreDefaultArgs: ['--disable-back-forward-cache'],
  }));

// De werkplek en het portaal moeten werken onder de securityheaders van nginx (dreigingsmodel M3);
// vite preview zet dezelfde (apps/*/vite.config.ts). Elke schending van de CSP op de werkplek of het
// portaal wordt vastgelegd en laat het scenario falen (LES-0006). Het Keycloak-formulier valt erbuiten.
const schendingen: string[] = [];

// Met BROWSER_SPOREN=<map> legt elke context een Playwright-trace vast (schermen, DOM, netwerk).
// bewaarSporen() bewaart die bij een fout als zip, met een schermafdruk per pagina, en gooit ze
// anders weg. In CI uploadt de workflow die map als de job faalt.
const sporenMap = process.env['BROWSER_SPOREN'];
let openSporen: BrowserContext[] = [];
// Elke context sinds de vorige sluitContexten(): een actor krijgt per scenario een eigen context, en zonder sluiten
// blijven die allemaal open tot het eind van de run. Met ruim honderd scenario's raakte het geheugen van de runner op,
// en vielen in de job cluster de pods om op hun gezondheidscontrole (PR 457).
let openContexten: BrowserContext[] = [];

/** Een nieuwe browsercontext die schendingen van de CSP op de werkplek en het portaal vastlegt. */
export async function nieuweContext(metTerugcache = false): Promise<BrowserContext> {
  const context = await (await (metTerugcache ? deBrowserMetTerugcache() : deBrowser())).newContext();
  openContexten.push(context);
  if (sporenMap) {
    await context.tracing.start({ screenshots: true, snapshots: true });
    openSporen.push(context);
  }
  const origins = [omgeving('WERKPLEK_URL'), process.env['PORTAAL_URL']]
    .filter((url): url is string => Boolean(url))
    .map((url) => new URL(url).origin);
  await context.exposeBinding('meldCspSchending', ({ page }, melding: string) => {
    if (origins.includes(new URL(page.url()).origin)) schendingen.push(`${page.url()}: ${melding}`);
  });
  await context.addInitScript(
    `document.addEventListener('securitypolicyviolation', (e) => window.meldCspSchending(` +
      `e.effectiveDirective + ' geblokkeerd (' + (e.blockedURI || 'inline') + ', ' + e.sourceFile + ':' + e.lineNumber + ')'));`,
  );
  return context;
}

/** De schendingen van de CSP sinds de vorige aanroep; daarna is de lijst leeg. */
export const cspSchendingen = (): string[] => schendingen.splice(0);

/** Stopt de traces van de contexten sinds de vorige aanroep; bewaart ze alleen bij een fout. */
export async function bewaarSporen(naam: string, bewaren: boolean): Promise<void> {
  if (!sporenMap) return;
  const contexten = openSporen;
  openSporen = [];
  if (bewaren) mkdirSync(sporenMap, { recursive: true });
  const veilig = naam.replace(/[^\p{L}\p{N}-]+/gu, '-').slice(0, 80);
  for (const [i, context] of contexten.entries()) {
    try {
      if (!bewaren) {
        await context.tracing.stop();
        continue;
      }
      for (const [j, pagina] of context.pages().entries()) {
        await pagina.screenshot({ path: `${sporenMap}/${veilig}-${i + 1}-${j + 1}.png`, fullPage: true });
      }
      await context.tracing.stop({ path: `${sporenMap}/${veilig}-${i + 1}.zip` });
    } catch {
      // Een gesloten context of pagina heeft geen spoor meer; de fout zelf staat al in de uitvoer.
    }
  }
}

/**
 * Sluit de contexten sinds de vorige aanroep, met hun pagina's. Na elk scenario, na bewaarSporen(): een gesloten
 * context heeft geen spoor en geen schermafdruk meer.
 */
export async function sluitContexten(): Promise<void> {
  const contexten = openContexten;
  openContexten = [];
  // Een context die al dicht is (de browser viel weg), hoeft niet nog eens.
  await Promise.all(contexten.map((context) => context.close().catch(() => undefined)));
}

export async function sluitBrowser(): Promise<void> {
  if (browser) await (await browser).close();
  if (browserMetTerugcache) await (await browserMetTerugcache).close();
  browser = undefined;
  browserMetTerugcache = undefined;
}

/** "vlietdorp" -> "Vlietdorp", zoals op het startscherm. */
export const weergavenaam = (gemeente: string): string =>
  gemeente.charAt(0).toUpperCase() + gemeente.slice(1).replace(/_/g, ' ');

/** De pagina van een ingelogde actor; logt bij de eerste aanroep in. Wat de schermmodules krijgen. */
export type IngelogdePagina = () => Promise<Page>;

/**
 * Een handeling uit de DSL (`WerkMetHetPlatform` in `tests/dsl/poorten.ts`) zoals een schermmodule hem
 * uitvoert: met de ingelogde pagina ervoor, daarna precies de parameters en het resultaat van de DSL.
 */
export type Handeling<N extends keyof WerkMetHetPlatform> = WerkMetHetPlatform[N] extends (...args: infer A) => infer R
  ? (ingelogd: IngelogdePagina, ...args: A) => R
  : never;

/** Bij welke gemeente de actor van deze pagina is ingelogd. */
const gemeenteVanPagina = new WeakMap<Page, string>();
function gemeenteBij(pagina: Page): string {
  const gemeente = gemeenteVanPagina.get(pagina);
  if (!gemeente) throw new Error('Op deze pagina is niemand ingelogd');
  return gemeente;
}

/** Hoe het scherm de zaak met dit ID noemt: haar zaaknummer (R-051 van wmo-melding). */
export const nummerOpHetScherm = (pagina: Page, id: string): Promise<string> => zaaknummerVan(gemeenteBij(pagina), id);

/** De ID's bij de zaaknummers die het scherm noemt. */
export const idsBijNummers = (pagina: Page, nummers: readonly string[]): Promise<ReadonlyMap<string, string>> =>
  idsBij(gemeenteBij(pagina), nummers);

/** Het volledige adres van een pad in de werkplek. */
export const werkplek = (pad: string): string => new URL(pad, omgeving('WERKPLEK_URL')).href;

/** Logt de consulent in via het startscherm en het Keycloak-formulier, in een eigen context. */
export async function logIn(context: BrowserContext, consulent: string): Promise<Page> {
  return logInOp(context, werkplek('/'), consulent);
}

/** Logt een inwoner in via het startscherm van het portaal (ADR-0026) en het Keycloak-formulier. */
export async function logInInHetPortaal(context: BrowserContext, inwoner: string): Promise<Page> {
  return logInOp(context, new URL('/', omgeving('PORTAAL_URL')).href, inwoner);
}

/**
 * Stuurt het Keycloak-formulier voor het portaal, met dezelfde omgang met de inloglimiet als `logInInHetPortaal`, maar
 * wacht niet op het ingelogde scherm: de BFF van het portaal kan de inlog nog weigeren (geen inwoner, ADR-0026). Wat
 * er daarna staat, toetst de aanroeper.
 */
export async function stuurInlogInHetPortaal(context: BrowserContext, gebruiker: string): Promise<Page> {
  return stuurInlog(context, new URL('/', omgeving('PORTAAL_URL')).href, gebruiker);
}

// De BFF laat per adres 20 inlogpogingen per minuut toe, in een vast venster van een minuut (M4). Een eerdere stap
// kan die al hebben opgebruikt: dan wachten zoals Retry-After zegt, in plaats van te rekenen op een vers venster
// (LES-0011). Na één keer wachten is het venster vers; een tweede keer wachten vangt een venster op dat een ander
// proces tegelijk gebruikte. Elk scenario dat naar de browser gaat, logt in en telt mee (LES-0016).
const INLOGPOGINGEN = 3;
/** Het venster van de BFF is een minuut; Retry-After is dus hoogstens 60 seconden, plus een seconde marge. */
const LANGSTE_WACHT_MS = 61_000;

/**
 * Hoe lang inloggen hoogstens wacht op de inloglimiet: elke poging behalve de laatste één venster. Een stap die
 * inlogt, moet dat binnen zijn time-out kunnen (`tests/stappen/serenity.ts`, LES-0016).
 */
export const LANGSTE_WACHT_OP_INLOGLIMIET_MS = (INLOGPOGINGEN - 1) * LANGSTE_WACHT_MS;

async function logInOp(context: BrowserContext, startscherm: string, gebruiker: string): Promise<Page> {
  const pagina = await stuurInlog(context, startscherm, gebruiker);
  await pagina.getByRole('button', { name: 'Uitloggen' }).waitFor();
  return pagina;
}

/** Inloggen tot en met het versturen van het Keycloak-formulier; wacht zo nodig op de inloglimiet. */
async function stuurInlog(context: BrowserContext, startscherm: string, gebruiker: string): Promise<Page> {
  const pagina = await context.newPage();
  const gemeente = gemeenteVan(gebruiker);
  gemeenteVanPagina.set(pagina, gemeente);
  for (let poging = 1; ; poging++) {
    await pagina.goto(startscherm);
    const [antwoord] = await Promise.all([
      pagina.waitForResponse((r) => new URL(r.url()).pathname.startsWith('/auth/inloggen/')),
      pagina.getByRole('link', { name: `Inloggen bij ${weergavenaam(gemeente)}` }).click(),
    ]);
    if (antwoord.status() !== 429) break;
    if (poging === INLOGPOGINGEN) {
      throw new Error(`Inloggen als ${gebruiker}: na ${INLOGPOGINGEN} pogingen nog steeds de inloglimiet van de BFF`);
    }
    const seconden = Number(antwoord.headers()['retry-after'] ?? '60');
    const wacht = Number.isFinite(seconden) ? (seconden + 1) * 1000 : LANGSTE_WACHT_MS;
    await pagina.waitForTimeout(Math.min(wacht, LANGSTE_WACHT_MS));
  }
  await pagina.locator('#username').fill(gebruikersnaam(gebruiker));
  await pagina.locator('#password').fill(await wachtwoord(gemeente, gebruikersnaam(gebruiker)));
  await pagina.locator('#kc-login').click();
  return pagina;
}
