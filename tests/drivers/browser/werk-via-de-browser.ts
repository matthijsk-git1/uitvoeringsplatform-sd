import { mkdirSync } from 'node:fs';
import { type Browser, type BrowserContext, chromium, type Page } from 'playwright';
import {
  type Taak,
  type UitkomstAfhandelen,
  type UitkomstHerverdelen,
  type UitkomstInzien,
  type UitkomstOppakken,
  type UitkomstVerstrekken,
  WerkMetHetPlatform,
  type Werkvoorraadregel,
} from '../../dsl/poorten.ts';
import { wachtwoord } from '../api/aanmelden.ts';
import { kalenderdatum } from './datum.ts';
import { gebruikersnaam, gemeenteVan, idUitSpecificatie, isVanDitScenario, omgeving, uniekId } from '../context.ts';

// Browserdriver (ADR-0006): dezelfde handelingen als de API-driver, maar via de werkplek in
// Chromium, door de BFF heen (ADR-0018). Zoeken op rol en toegankelijke naam (testen.md); alleen
// het inlogformulier van Keycloak gebruikt de veld-ID's van Keycloak.

const GEEN_SCHERM_VOOR_HET_VERSLAG = 'De werkplek heeft nog geen scherm voor het verslag (ALLEEN_VIA_DE_API)';

const TERMIJNSTATUS = /^(ruim|let op|vandaag|verstreken)\b/;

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

/** Een nieuwe browsercontext die schendingen van de CSP op de werkplek en het portaal vastlegt. */
export async function nieuweContext(metTerugcache = false): Promise<BrowserContext> {
  const context = await (await (metTerugcache ? deBrowserMetTerugcache() : deBrowser())).newContext();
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

export async function sluitBrowser(): Promise<void> {
  if (browser) await (await browser).close();
  if (browserMetTerugcache) await (await browserMetTerugcache).close();
  browser = undefined;
  browserMetTerugcache = undefined;
}

/** "vlietdorp" -> "Vlietdorp", zoals op het startscherm. */
export const weergavenaam = (gemeente: string): string =>
  gemeente.charAt(0).toUpperCase() + gemeente.slice(1).replace(/_/g, ' ');

const werkplek = (pad: string): string => new URL(pad, omgeving('WERKPLEK_URL')).href;

/** Logt de consulent in via het startscherm en het Keycloak-formulier, in een eigen context. */
export async function logIn(context: BrowserContext, consulent: string): Promise<Page> {
  return logInOp(context, werkplek('/'), consulent);
}

/** Logt een inwoner in via het startscherm van het portaal (ADR-0026) en het Keycloak-formulier. */
export async function logInInHetPortaal(context: BrowserContext, inwoner: string): Promise<Page> {
  return logInOp(context, new URL('/', omgeving('PORTAAL_URL')).href, inwoner);
}

async function logInOp(context: BrowserContext, startscherm: string, gebruiker: string): Promise<Page> {
  const pagina = await context.newPage();
  const gemeente = gemeenteVan(gebruiker);
  // De BFF laat per adres maar een paar inlogpogingen per minuut toe (M4). Een eerdere stap kan die al
  // hebben opgebruikt: dan wachten zoals Retry-After zegt, in plaats van te rekenen op een vers venster (LES-0011).
  for (let poging = 1; ; poging++) {
    await pagina.goto(startscherm);
    const [antwoord] = await Promise.all([
      pagina.waitForResponse((r) => new URL(r.url()).pathname.startsWith('/auth/inloggen/')),
      pagina.getByRole('link', { name: `Inloggen bij ${weergavenaam(gemeente)}` }).click(),
    ]);
    if (antwoord.status() !== 429 || poging === 3) break;
    await pagina.waitForTimeout((Number(antwoord.headers()['retry-after'] ?? '60') + 1) * 1000);
  }
  await pagina.locator('#username').fill(gebruikersnaam(gebruiker));
  await pagina.locator('#password').fill(await wachtwoord(gemeente, gebruikersnaam(gebruiker)));
  await pagina.locator('#kc-login').click();
  await pagina.getByRole('button', { name: 'Uitloggen' }).waitFor();
  return pagina;
}

export class WerkMetHetPlatformViaDeBrowser extends WerkMetHetPlatform {
  readonly #consulent: string;
  #pagina: Promise<Page> | undefined;
  #context: BrowserContext | undefined;

  constructor(consulent: string) {
    super();
    this.#consulent = consulent;
  }

  /** Een eigen browsercontext per actor, ingelogd via het startscherm en Keycloak. */
  #ingelogd(): Promise<Page> {
    this.#pagina ??= (async () => {
      this.#context = await nieuweContext();
      return logIn(this.#context, this.#consulent);
    })();
    return this.#pagina;
  }

  #url(pad: string): string {
    return werkplek(pad);
  }

  async werkvoorraad(peildatum: string | undefined): Promise<readonly Werkvoorraadregel[]> {
    const pagina = await this.#ingelogd();
    await pagina.goto(this.#url(peildatum ? `/?peildatum=${peildatum}` : '/'));
    const tabel = pagina.getByRole('table', { name: /Werkvoorraad/ });
    const leeg = pagina.getByText('Er zijn geen meldingen aan jou toegewezen.');
    await tabel.or(leeg).waitFor();
    if (await leeg.isVisible()) return [];

    const regels: Werkvoorraadregel[] = [];
    for (const rij of await tabel.getByRole('row').all()) {
      const cellen = rij.getByRole('cell');
      if ((await cellen.count()) === 0) continue; // de kopregel
      const id = (await cellen.nth(0).innerText()).trim();
      if (!isVanDitScenario(id)) continue;
      const termijn = (await cellen.nth(3).innerText()).trim();
      const einde = (await cellen.nth(2).innerText()).trim();
      regels.push({
        melding: idUitSpecificatie(id),
        termijnstatus: TERMIJNSTATUS.exec(termijn)?.[1] ?? null,
        uitleg: termijn,
        einddatum: einde === 'onbekend' ? null : kalenderdatum(einde),
      });
    }
    return regels;
  }

  async teamwerkvoorraad(): Promise<readonly Werkvoorraadregel[]> {
    // Staat zo'n scenario in ALLEEN_VIA_DE_API (tests/scenarios.ts), dan komt de browserrun hier niet.
    throw new Error('De werkplek heeft nog geen scherm voor de teamleider (besluiten-teamleider T7)');
  }

  async bekijkMelding(melding: string): Promise<UitkomstInzien> {
    const pagina = await this.#openMelding(melding);
    return (await pagina.getByRole('alert').isVisible()) ? 'geweigerd' : 'getoond';
  }

  async pakOp(melding: string): Promise<UitkomstOppakken> {
    const pagina = await this.#openMelding(melding);
    const knop = pagina.getByRole('button', { name: `Oppakken melding ${uniekId(melding)}` });
    if (!(await knop.isVisible())) return 'geweigerd';
    await knop.click();
    const status = pagina.getByRole('status');
    await status.filter({ hasText: /\S/ }).waitFor();
    return (await status.innerText()).includes('is opgepakt') ? 'opgepakt' : 'geweigerd';
  }

  async statusVan(melding: string): Promise<string> {
    const pagina = await this.#openMelding(melding);
    // De waarde naast het begrip "Status" in de gegevenslijst van de melding.
    const status = pagina
      .getByRole('term')
      .filter({ hasText: /^Status$/ })
      .locator('xpath=following-sibling::dd[1]');
    return (await status.innerText()).trim();
  }

  // Het verslag (R-012, R-014, R-017): de werkplek heeft er nog geen scherm voor. Zo'n scenario staat in
  // ALLEEN_VIA_DE_API (tests/scenarios.ts); komt de browserrun hier toch, dan faalt hij hardop.
  vulVerslagIn(): Promise<void> {
    throw new Error(GEEN_SCHERM_VOOR_HET_VERSLAG);
  }

  verstrekVerslag(): Promise<UitkomstVerstrekken> {
    throw new Error(GEEN_SCHERM_VOOR_HET_VERSLAG);
  }

  verwerkCorrectie(): Promise<UitkomstAfhandelen> {
    throw new Error(GEEN_SCHERM_VOOR_HET_VERSLAG);
  }

  neemCorrectieNietOver(): Promise<UitkomstAfhandelen> {
    throw new Error(GEEN_SCHERM_VOOR_HET_VERSLAG);
  }

  takenBij(): Promise<readonly Taak[]> {
    throw new Error(GEEN_SCHERM_VOOR_HET_VERSLAG);
  }

  herverdeel(): Promise<UitkomstHerverdelen> {
    // Staat zo'n scenario in ALLEEN_VIA_DE_API (tests/scenarios.ts), dan komt de browserrun hier niet.
    throw new Error('De werkplek heeft nog geen scherm voor de teamleider (besluiten-teamleider T7)');
  }

  /** Opent /meldingen/:id en wacht tot de melding of de weigering er staat. */
  async #openMelding(melding: string): Promise<Page> {
    const pagina = await this.#ingelogd();
    await pagina.goto(this.#url(`/meldingen/${encodeURIComponent(uniekId(melding))}`));
    await pagina
      .getByRole('term')
      .filter({ hasText: /^Status$/ })
      .or(pagina.getByRole('alert'))
      .first()
      .waitFor();
    return pagina;
  }
}
