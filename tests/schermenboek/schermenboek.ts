// Als eerste: de haken waarmee Node de voorbeelden uit `apps/*/src/` kan laden.
import './apps-laden.ts';
import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer, type Server } from 'node:net';
import { dirname, join } from 'node:path';
import { setTimeout as wacht } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from 'playwright';
import { type Antwoord, type NagebootsteBff, PEILDATUM, type Scherm, type Toestand, type Wie } from './scherm.ts';

// Het schermenboek (docs/ontwerp/plan-schermenboek.md): bouwt de werkplek en het portaal, start ze in vite preview
// met de securityheaders van nginx, opent elk scherm in elke toestand met een nagebootste BFF (`page.route`) en
// legt een afbeelding vast in docs/ontwerp/schermen/, met een README erbij. Geen database, geen Keycloak, geen
// Docker. Een schending van de CSP laat het commando falen (LES-0006). De afbeeldingen zijn om naar te kijken; er
// is geen poort die op pixels vergelijkt. Met SCHERMENBOEK_CHROMIUM=<pad> een andere Chromium dan die van
// Playwright.

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const UITVOER = join(ROOT, 'docs/ontwerp/schermen');
const HIER = fileURLToPath(new URL('./', import.meta.url));

interface Formaat {
  /** In de bestandsnaam; zonder naam heeft de app maar één formaat. */
  naam?: string;
  breedte: number;
  hoogte: number;
}

interface App {
  naam: 'werkplek' | 'portaal';
  titel: string;
  pakket: string;
  /** Standaard voor `GET /auth/gemeenten`: de gemeenten op het startscherm. */
  gemeenten: unknown;
  formaten: readonly Formaat[];
}

// Dynamisch: een statische import wordt opgezocht voordat de haken van `./apps-laden.ts` er zijn.
const APPS: readonly App[] = [
  {
    naam: 'werkplek',
    titel: 'Werkplek',
    pakket: '@uitvoeringsplatform/werkplek',
    gemeenten: (await import('../../apps/werkplek/src/voorbeelden/gemeenten.ts')).gemeenten,
    formaten: [{ breedte: 1280, hoogte: 800 }],
  },
  {
    naam: 'portaal',
    titel: 'Portaal',
    pakket: '@uitvoeringsplatform/portaal',
    gemeenten: (await import('./portaal/voorbeelden.ts')).gemeenten,
    formaten: [
      { naam: 'telefoon', breedte: 390, hoogte: 844 },
      { naam: 'laptop', breedte: 1280, hoogte: 800 },
    ],
  },
];

/** Hoe lang een toestand mag duren voordat hij er staat. */
const TOESTAND_MS = 15_000;
/** Hoe lang vite preview mag doen over opstarten. */
const OPSTARTEN_MS = 60_000;

interface SchermBestand {
  naam: string;
  scherm: Scherm;
}

/** De schermbestanden van een app (`<nn>-<scherm>.ts`), op de volgorde van hun nummer. */
async function schermenVan(app: App['naam']): Promise<SchermBestand[]> {
  const map = join(HIER, app);
  const bestanden = readdirSync(map)
    .filter((bestand) => /^\d+-[a-z0-9-]+\.ts$/.test(bestand))
    // Op nummer; bij hetzelfde nummer op naam, niet op de taal van de machine.
    .sort((a, b) => Number.parseInt(a, 10) - Number.parseInt(b, 10) || (a < b ? -1 : a > b ? 1 : 0));
  const schermen: SchermBestand[] = [];
  for (const bestand of bestanden) {
    const module = (await import(join(map, bestand))) as { scherm?: Scherm };
    if (!module.scherm) throw new Error(`${app}/${bestand} exporteert geen scherm`);
    const namen = module.scherm.toestanden.map((t) => t.naam);
    const fout = namen.find((n, i) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(n) || namen.indexOf(n) !== i);
    if (fout !== undefined) throw new Error(`${app}/${bestand}: toestand "${fout}" is geen unieke naam (a-z, 0-9, -)`);
    schermen.push({ naam: bestand.replace(/^\d+-/, '').replace(/\.ts$/, ''), scherm: module.scherm });
  }
  const namen = schermen.map((s) => s.naam);
  const dubbel = namen.find((n, i) => namen.indexOf(n) !== i);
  if (dubbel) throw new Error(`${app}: twee schermen heten ${dubbel}`);
  return schermen;
}

// --- vite preview ------------------------------------------------------------------------------------------

const processen: ChildProcess[] = [];

/** Stopt een proces en zijn kinderen (een eigen procesgroep); SIGKILL als het na vijf seconden nog loopt. */
async function stop(proces: ChildProcess): Promise<void> {
  if (proces.pid === undefined || proces.exitCode !== null || proces.signalCode !== null) return;
  const gestopt = new Promise((klaar) => proces.once('exit', klaar));
  const signaal = (s: NodeJS.Signals) => {
    try {
      process.kill(-(proces.pid as number), s);
    } catch {
      // Al weg.
    }
  };
  signaal('SIGTERM');
  if ((await Promise.race([gestopt.then(() => true), wacht(5_000, false)])) === false) signaal('SIGKILL');
}

// Ook bij Ctrl+C: geen vite preview die blijft draaien.
for (const s of ['SIGINT', 'SIGTERM'] as const) {
  process.once(s, () => {
    for (const proces of processen) if (proces.pid !== undefined) process.kill(-proces.pid, 'SIGTERM');
    process.exit(130);
  });
}

/** Vrije poorten op 127.0.0.1, verschillend van elkaar (alle tegelijk open tot ze bekend zijn). */
async function vrijePoorten(aantal: number): Promise<number[]> {
  const servers: Server[] = [];
  for (let i = 0; i < aantal; i++) {
    const server = createServer();
    await new Promise<void>((klaar) => server.listen(0, '127.0.0.1', klaar));
    servers.push(server);
  }
  const poorten = servers.map((s) => (s.address() as { port: number }).port);
  await Promise.all(servers.map((s) => new Promise((klaar) => s.close(klaar))));
  return poorten;
}

/** Start vite preview voor een gebouwde app en wacht tot hij antwoordt (met een tijdsgrens, LES-0005). */
async function startPreview(app: App, poort: number): Promise<string> {
  const map = join(ROOT, 'apps', app.naam);
  const vite = join(dirname(createRequire(join(map, 'package.json')).resolve('vite/package.json')), 'bin/vite.js');
  const proces = spawn(
    process.execPath,
    [vite, 'preview', '--host', '127.0.0.1', '--port', String(poort), '--strictPort'],
    {
      cwd: map,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  processen.push(proces);
  let uitvoer = '';
  const lees = (stuk: Buffer) => (uitvoer = (uitvoer + stuk.toString()).slice(-4_000));
  proces.stdout?.on('data', lees);
  proces.stderr?.on('data', lees);

  const origin = `http://127.0.0.1:${poort}`;
  const tot = Date.now() + OPSTARTEN_MS;
  while (Date.now() < tot) {
    if (proces.exitCode !== null) throw new Error(`vite preview van de ${app.naam} stopte:\n${uitvoer}`);
    try {
      if ((await fetch(origin, { signal: AbortSignal.timeout(2_000) })).ok) return origin;
    } catch {
      // Nog niet bereikbaar.
    }
    await wacht(250);
  }
  throw new Error(
    `vite preview van de ${app.naam} was na ${OPSTARTEN_MS / 1000} seconden niet bereikbaar:\n${uitvoer}`,
  );
}

// --- één toestand ------------------------------------------------------------------------------------------

/** De antwoorden van de BFF in deze toestand: eerst de standaard, dan die van de toestand. */
function bffVoor(app: App, wie: Wie, toestand: Toestand): NagebootsteBff {
  return {
    'GET /auth/ik': wie === 'anoniem' ? { status: 401 } : { status: 200, lichaam: wie },
    'GET /auth/gemeenten': { status: 200, lichaam: app.gemeenten },
    ...toestand.bff,
  };
}

/** Wacht tot er nergens meer "Bezig met laden…" staat. */
async function totGeladen(pagina: Page): Promise<void> {
  const tot = Date.now() + TOESTAND_MS;
  while ((await pagina.getByText('Bezig met laden…').count()) > 0) {
    if (Date.now() > tot) throw new Error('na het wachten staat er nog "Bezig met laden…"');
    await wacht(50);
  }
}

/** Opent één toestand in één formaat en geeft de afbeelding; gooit met alles wat er mis was. */
async function leg(
  browser: Browser,
  app: App,
  origin: string,
  wie: Wie,
  toestand: Toestand,
  formaat: Formaat,
): Promise<Buffer> {
  const context = await browser.newContext({
    viewport: { width: formaat.breedte, height: formaat.hoogte },
    deviceScaleFactor: 2,
    locale: 'nl-NL',
    timezoneId: 'Europe/Amsterdam',
    reducedMotion: 'reduce',
  });
  const problemen: string[] = [];
  let afbeelding: Buffer | undefined;
  try {
    // De CSP van nginx staat ook in vite preview (apps/*/vite.config.ts); elke schending telt (LES-0006).
    await context.exposeBinding('meldCspSchending', ({ page }, melding: string) => {
      if (new URL(page.url()).origin === origin) problemen.push(`schending van de CSP: ${melding}`);
    });
    await context.addInitScript(
      `document.addEventListener('securitypolicyviolation', (e) => window.meldCspSchending(` +
        `e.effectiveDirective + ' geblokkeerd (' + (e.blockedURI || 'inline') + ', ' + e.sourceFile + ':' + e.lineNumber + ')'));`,
    );

    // De nagebootste BFF: elk verzoek naar /auth of /api, nooit door naar een echte BFF.
    const bff = bffVoor(app, wie, toestand);
    const eerder: string[] = [];
    await context.route(
      (url) => url.origin === origin && /^\/(auth|api)(\/|$)/.test(url.pathname),
      async (route) => {
        const sleutel = `${route.request().method()} ${new URL(route.request().url()).pathname}`;
        const keuze = bff[sleutel];
        if (keuze === undefined) problemen.push(`geen nagebootst antwoord op ${sleutel}`);
        const antwoord: Antwoord = typeof keuze === 'function' ? keuze(eerder) : (keuze ?? { status: 404 });
        eerder.push(sleutel);
        await route.fulfill({
          status: antwoord.status,
          contentType: 'application/json',
          ...(antwoord.headers ? { headers: antwoord.headers } : {}),
          body: antwoord.lichaam === undefined ? '' : JSON.stringify(antwoord.lichaam),
        });
      },
    );

    const pagina = await context.newPage();
    pagina.on('pageerror', (fout) => problemen.push(`fout in de pagina: ${fout.message}`));
    await pagina.goto(new URL(toestand.adres, origin).href);
    await toestand.handeling?.(pagina);
    await toestand.klaar(pagina).waitFor({ timeout: TOESTAND_MS });
    await totGeladen(pagina);
    await pagina.evaluate('document.fonts.ready');
    // Alleen synthetisch: geen BSN (negen cijfers) in een afbeelding.
    const tekst = String(await pagina.evaluate('document.body.innerText'));
    if (/(?<!\d)\d{9}(?!\d)/.test(tekst))
      problemen.push('negen cijfers op het scherm: een BSN hoort niet in een afbeelding');
    // De muis weg van wat de handeling aanklikte, zodat er geen hover in de afbeelding staat.
    await pagina.mouse.move(0, 0);
    afbeelding = await pagina.screenshot({ fullPage: true, animations: 'disabled', caret: 'hide' });
  } catch (fout) {
    problemen.unshift(fout instanceof Error ? fout.message : String(fout));
  } finally {
    await context.close();
  }
  if (problemen.length > 0 || afbeelding === undefined) throw new Error(problemen.join('\n  '));
  return afbeelding;
}

// --- de README ---------------------------------------------------------------------------------------------

interface Vastgelegd {
  app: App;
  schermen: { naam: string; scherm: Scherm; afbeeldingen: { toestand: Toestand; bestanden: [Formaat, string][] }[] }[];
}

function readme(alles: Vastgelegd[]): string {
  const regels = [
    '# Schermen',
    '',
    'Gemaakt door `pnpm schermenboek` (`tests/schermenboek/`); niet met de hand aanpassen. Elk scherm in elke',
    'toestand, met een nagebootste BFF en alleen synthetische gegevens. De werkplek op laptopformaat (1280 breed,',
    `peildatum ${PEILDATUM}), het portaal op een telefoon (390 breed) en een laptop (1280 breed). Een nieuw scherm`,
    'is een nieuw bestand in `tests/schermenboek/<app>/`; een nieuwe toestand een regel in dat bestand.',
  ];
  for (const { app, schermen } of alles) {
    regels.push('', `## ${app.titel}`);
    for (const { scherm, afbeeldingen } of schermen) {
      regels.push('', `### ${scherm.titel}`);
      for (const { toestand, bestanden } of afbeeldingen) {
        regels.push('', `#### ${toestand.beschrijving}`);
        for (const [formaat, bestand] of bestanden) {
          const alt = `${scherm.titel}, ${toestand.beschrijving}${formaat.naam ? ` (${formaat.naam})` : ''}`;
          regels.push('', ...(formaat.naam ? [`${formaat.naam[0]?.toUpperCase()}${formaat.naam.slice(1)}:`, ''] : []));
          regels.push(`![${alt}](${app.naam}/${bestand})`);
        }
      }
    }
  }
  return `${regels.join('\n')}\n`;
}

// --- het commando ------------------------------------------------------------------------------------------

/** Schrijft alleen als de inhoud anders is; geeft terug of het bestand nieuw of veranderd is. */
function schrijf(pad: string, inhoud: Buffer | string): 'nieuw' | 'veranderd' | 'gelijk' {
  const bestaat = existsSync(pad);
  if (bestaat && readFileSync(pad).equals(Buffer.from(inhoud))) return 'gelijk';
  mkdirSync(dirname(pad), { recursive: true });
  writeFileSync(pad, inhoud);
  return bestaat ? 'veranderd' : 'nieuw';
}

const begin = Date.now();
const schermen = new Map<App['naam'], SchermBestand[]>();
for (const app of APPS) schermen.set(app.naam, await schermenVan(app.naam));

console.log('== Werkplek en portaal bouwen');
const bouw = spawnSync('pnpm', APPS.flatMap((app) => ['--filter', app.pakket]).concat('build'), {
  cwd: ROOT,
  stdio: 'inherit',
});
if (bouw.status !== 0) {
  console.error('FOUT: het bouwen is mislukt.');
  process.exit(1);
}

let browser: Browser | undefined;
const fouten: string[] = [];
const alles: Vastgelegd[] = [];
const telling = { nieuw: 0, veranderd: 0, gelijk: 0, weg: 0 };
try {
  console.log('== vite preview starten');
  const poorten = await vrijePoorten(APPS.length);
  const origins = await Promise.all(APPS.map((app, i) => startPreview(app, poorten[i] as number)));
  APPS.forEach((app, i) => console.log(`${app.naam}: ${origins[i]}`));

  const pad = process.env['SCHERMENBOEK_CHROMIUM'];
  // De taal van de browser zelf, voor wat de pagina niet tekent (de knop van een bestandsveld): op Linux uit
  // LANGUAGE, elders uit --lang.
  browser = await chromium.launch({
    headless: true,
    args: ['--lang=nl-NL'],
    env: { ...process.env, LANGUAGE: 'nl' },
    ...(pad ? { executablePath: pad } : {}),
  });

  for (const [i, app] of APPS.entries()) {
    console.log(`== ${app.titel}`);
    const vastgelegd: Vastgelegd = { app, schermen: [] };
    for (const { naam, scherm } of schermen.get(app.naam) ?? []) {
      const afbeeldingen: Vastgelegd['schermen'][number]['afbeeldingen'] = [];
      for (const toestand of scherm.toestanden) {
        const bestanden: [Formaat, string][] = [];
        for (const formaat of app.formaten) {
          const bestand = `${naam}--${toestand.naam}${formaat.naam ? `--${formaat.naam}` : ''}.png`;
          try {
            const afbeelding = await leg(
              browser,
              app,
              origins[i] as string,
              toestand.wie ?? scherm.wie,
              toestand,
              formaat,
            );
            telling[schrijf(join(UITVOER, app.naam, bestand), afbeelding)]++;
            bestanden.push([formaat, bestand]);
            console.log(`ok: ${app.naam}/${bestand}`);
          } catch (fout) {
            fouten.push(`${app.naam}/${bestand}: ${fout instanceof Error ? fout.message : String(fout)}`);
            console.log(`FOUT: ${fouten.at(-1)}`);
          }
        }
        afbeeldingen.push({ toestand, bestanden });
      }
      vastgelegd.schermen.push({ naam, scherm, afbeeldingen });
    }
    alles.push(vastgelegd);
  }
} catch (fout) {
  fouten.push(fout instanceof Error ? fout.message : String(fout));
} finally {
  await browser?.close();
  await Promise.all(processen.map(stop));
}

if (fouten.length > 0) {
  console.error(`\nSchermenboek: ${fouten.length} fout(en); niets opgeruimd en de README niet bijgewerkt.`);
  for (const fout of fouten) console.error(`FOUT: ${fout}`);
  process.exit(1);
}

// Afbeeldingen van schermen of toestanden die er niet meer zijn, gaan weg.
for (const { app, schermen: lijst } of alles) {
  const gemaakt = new Set(lijst.flatMap((s) => s.afbeeldingen.flatMap((a) => a.bestanden.map(([, b]) => b))));
  for (const bestand of readdirSync(join(UITVOER, app.naam))) {
    if (bestand.endsWith('.png') && !gemaakt.has(bestand)) {
      rmSync(join(UITVOER, app.naam, bestand));
      telling.weg++;
      console.log(`weg: ${app.naam}/${bestand}`);
    }
  }
}
schrijf(join(UITVOER, 'README.md'), readme(alles));

const seconden = Math.round((Date.now() - begin) / 1000);
console.log(
  `\nSchermenboek in ${seconden} s: ${telling.nieuw} nieuw, ${telling.veranderd} veranderd, ` +
    `${telling.gelijk} gelijk, ${telling.weg} weg. Zie docs/ontwerp/schermen/README.md.`,
);
