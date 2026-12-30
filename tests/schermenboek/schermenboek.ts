import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer, type Server } from 'node:net';
import { dirname, join } from 'node:path';
import { setTimeout as wacht } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from 'playwright';
import { gemeenten as werkplekGemeenten } from '../../apps/werkplek/src/voorbeelden/gemeenten.ts';
import { gemeenten as portaalGemeenten } from '../../apps/portaal/src/voorbeelden/gemeenten.ts';
import { type Antwoord, type NagebootsteBff, PEILDATUM, type Scherm, type Toestand, type Wie } from './scherm.ts';

// Het schermenboek (docs/ontwerp/plan-schermenboek.md): bouwt de werkplek en het portaal, start ze in vite preview
// met de securityheaders van nginx, opent elk scherm in elke toestand met een nagebootste BFF (`page.route`) en
// legt een afbeelding vast in docs/ontwerp/schermen/, met een README erbij. Geen database, geen Keycloak, geen
// Docker. Een schending van de CSP laat het commando falen (LES-0006). De afbeeldingen zijn om naar te kijken; er
// is geen poort die op pixels vergelijkt. Met SCHERMENBOEK_CHROMIUM=<pad> een andere Chromium dan die van
// Playwright. Start via `./start.mjs`: die toetst de versie van Node en zet de haken neer die dit bestand laden.

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const UITVOER = join(ROOT, 'docs/ontwerp/schermen');
const HIER = fileURLToPath(new URL('./', import.meta.url));

interface Formaat {
  /** In de bestandsnaam; zonder naam heeft de app maar één formaat. */
  naam?: string;
  breedte: number;
  hoogte: number;
  /**
   * Pixels per CSS-pixel in de afbeelding. Een laptop op 1: groot genoeg om op te lezen, en zo blijven de afbeeldingen
   * en de git-geschiedenis klein (#268, besluit B6; voor het portaal besluit Matthijs 2026-12-04). Een telefoon op 2:
   * daar is de tekst anders te klein om te lezen.
   */
  schaal: 1 | 2;
}

interface App {
  naam: 'werkplek' | 'portaal' | 'bouwstenen';
  titel: string;
  /** De map met de vite-config, vanaf de root. */
  map: string;
  /**
   * Een app bouwt met `pnpm --filter <pakket> build`. Zonder pakket bouwt het schermenboek zelf, met de vite van de
   * werkplek en de config uit `config` (het overzicht van de bouwstenen: geen app, geen eigen vite).
   */
  pakket?: string;
  config?: string;
  /** Standaard voor `GET /auth/gemeenten`: de gemeenten op het startscherm. */
  gemeenten: unknown;
  formaten: readonly Formaat[];
}

const APPS: readonly App[] = [
  {
    naam: 'werkplek',
    titel: 'Werkplek',
    map: 'apps/werkplek',
    pakket: '@uitvoeringsplatform/werkplek',
    gemeenten: werkplekGemeenten,
    formaten: [{ breedte: 1280, hoogte: 800, schaal: 1 }],
  },
  {
    naam: 'portaal',
    titel: 'Portaal',
    map: 'apps/portaal',
    pakket: '@uitvoeringsplatform/portaal',
    gemeenten: portaalGemeenten,
    formaten: [
      { naam: 'telefoon', breedte: 390, hoogte: 844, schaal: 2 },
      { naam: 'laptop', breedte: 1280, hoogte: 800, schaal: 1 },
    ],
  },
  {
    // De bouwstenen van packages/design-system/ op één pagina (ADR-0007). Geen BFF: de pagina doet geen verzoeken.
    naam: 'bouwstenen',
    titel: 'Bouwstenen',
    map: 'packages/design-system/overzicht',
    config: 'vite.config.mjs',
    gemeenten: [],
    formaten: [
      { naam: 'telefoon', breedte: 390, hoogte: 844, schaal: 2 },
      { naam: 'laptop', breedte: 1280, hoogte: 800, schaal: 1 },
    ],
  },
];

/** De vite van de werkplek, ook voor het overzicht van de bouwstenen. */
const VITE = join(
  dirname(createRequire(join(ROOT, 'apps/werkplek/package.json')).resolve('vite/package.json')),
  'bin/vite.js',
);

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
  const bestanden = readdirSync(map).filter((bestand) => /^\d+-.*\.ts$/.test(bestand));
  // Geen `--` in de naam: daaraan herkent het opruimen welke afbeeldingen bij welk scherm horen.
  const ongeldig = bestanden.find((bestand) => !/^\d+-[a-z0-9]+(-[a-z0-9]+)*\.ts$/.test(bestand));
  if (ongeldig) throw new Error(`${app}/${ongeldig}: een schermnaam is a-z, 0-9 en losse streepjes`);
  // Op nummer; bij hetzelfde nummer op naam, niet op de taal van de machine.
  bestanden.sort((a, b) => Number.parseInt(a, 10) - Number.parseInt(b, 10) || (a < b ? -1 : a > b ? 1 : 0));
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

/** Stuurt elke vite preview die nog loopt SIGTERM; synchroon, dus ook bruikbaar bij `exit`. */
function stopAlles(): void {
  for (const proces of processen) {
    if (proces.pid === undefined || proces.exitCode !== null || proces.signalCode !== null) continue;
    try {
      process.kill(-proces.pid, 'SIGTERM');
    } catch {
      // Al weg.
    }
  }
}

// Geen vite preview die blijft draaien, hoe het commando ook stopt: netjes, met process.exit, na een fout die
// niemand opving, of met Ctrl+C, een kill of een terminal die sluit.
process.on('exit', stopAlles);
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
  process.once(s, () => {
    stopAlles();
    process.exit(130);
  });
}

/**
 * Fouten die niet uit `leg` komen: een belofte die niemand opving (bijvoorbeeld een handeling zonder `await`) of een
 * verzoek in de valkuil. Terwijl een toestand loopt, telt de fout voor die toestand: die faalt en zijn afbeelding
 * wordt niet geschreven. Daarbuiten faalt het commando aan het eind. Het loopt in beide gevallen door, zodat de
 * `finally` opruimt.
 */
let lopend: string | undefined;
const foutenVanDeToestand: string[] = [];
const losseFouten: string[] = [];
function meldFout(melding: string): void {
  if (lopend !== undefined) {
    foutenVanDeToestand.push(melding);
  } else {
    losseFouten.push(melding);
    console.error(`FOUT: ${melding}`);
  }
}
process.on('unhandledRejection', (reden) =>
  meldFout(`een fout die niemand opving: ${reden instanceof Error ? reden.message : String(reden)}`),
);
// Na een exceptie die niemand opving, is de toestand van het proces onbekend: stoppen. `exit` ruimt op.
process.on('uncaughtException', (fout) => {
  console.error(`FOUT: een exceptie die niemand opving: ${fout.stack ?? fout.message}`);
  process.exit(1);
});

/**
 * De valkuil: een poort die het schermenboek zelf bezet houdt en waar elke verbinding meteen dicht gaat. vite preview
 * zet /auth en /api daarheen door in plaats van naar een BFF. De nagebootste BFF vangt alles af; komt hier toch
 * een verbinding binnen, dan glipte er een verzoek langs en faalt het commando.
 */
async function valkuil(): Promise<Server> {
  const server = createServer((socket) => {
    meldFout('een verzoek ging langs de nagebootste BFF naar vite preview');
    socket.destroy();
  });
  await new Promise<void>((klaar) => server.listen(0, '127.0.0.1', klaar));
  server.unref();
  return server;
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
async function startPreview(app: App, poort: number, bffPoort: number): Promise<string> {
  const map = join(ROOT, app.map);
  const proces = spawn(
    process.execPath,
    [
      VITE,
      'preview',
      ...(app.config ? ['--config', app.config] : []),
      '--host',
      '127.0.0.1',
      '--port',
      String(poort),
      '--strictPort',
    ],
    {
      cwd: map,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      // vite preview zet /auth en /api door naar de BFF op BFF_PORT (apps/*/vite.config.ts): hier de valkuil,
      // nooit de echte BFF van `pnpm lokaal`.
      env: { ...process.env, BFF_PORT: String(bffPoort) },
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
    // Of de gemeente telt welke schermen gebruikt worden (R-087): standaard niet.
    'GET /api/gebruik': { status: 200, lichaam: { tellen: false } },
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

/**
 * Een BSN in een afbeelding: negen cijfers, ook met punten of spaties ertussen (1234.56.782, 123 456 782). Geen
 * elfproef: ook een ongeldig nummer hoort er niet in.
 */
const BSN = /(?<!\d)\d(?:[ .]?\d){8}(?!\d)/;

/** De tekst op het scherm en de waarden van de formuliervelden; die laatste staan niet in `innerText`. */
const ZICHTBARE_TEKST =
  `[document.body.innerText, ...Array.from(document.querySelectorAll('input, textarea, select'), (e) => [e.value, e.placeholder].join('\\n'))]` +
  `.join('\\n')`;

/**
 * Zo smal is een venster van 1280 pixels bij 400% vergroten. Daarop past elk scherm in de breedte, zonder zijwaarts schuiven
 * (WCAG 1.4.10, AUD-062).
 */
const SMALSTE_BREEDTE = 320;

/** De balk onder een formulier plakt onderin het venster; in een afbeelding van de hele pagina bedekt hij dan de velden. */
const BALK_OP_ZIJN_PLEK =
  "document.querySelectorAll('.opslagbalk').forEach((balk) => { balk.style.position = 'static'; })";

/** Leeg als de pagina past; anders haar breedte en hoogstens drie elementen die het venster uit steken. Als tekst: geen DOM-typen. */
const BREDER_DAN_HET_VENSTER = `(() => {
  const breedte = document.documentElement.scrollWidth;
  if (breedte <= window.innerWidth) return '';
  const binnenste = Array.from(document.body.querySelectorAll('*')).filter(
    (e) => e.getBoundingClientRect().right > window.innerWidth + 0.5 &&
      !Array.from(e.children).some((kind) => kind.getBoundingClientRect().right > window.innerWidth + 0.5));
  const namen = binnenste.slice(0, 3).map((e) => e.tagName.toLowerCase() + (e.className ? '.' + String(e.className).split(' ')[0] : ''));
  return breedte + ' pixels (' + namen.join(', ') + ')';
})()`;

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
    deviceScaleFactor: formaat.schaal,
    locale: 'nl-NL',
    timezoneId: 'Europe/Amsterdam',
    reducedMotion: 'reduce',
  });
  const problemen: string[] = [];
  // Een verzoek zonder nagebootst antwoord breekt de toestand meteen af, niet pas na de time-out van `klaar`.
  let breekAf: (fout: Error) => void = () => undefined;
  const afgebroken = new Promise<never>((_, weiger) => (breekAf = weiger));
  afgebroken.catch(() => undefined);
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
        if (keuze === undefined) {
          problemen.push(`geen nagebootst antwoord op ${sleutel}`);
          breekAf(new Error(`geen nagebootst antwoord op ${sleutel}`));
        }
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
    const stappen = (async () => {
      await pagina.goto(new URL(toestand.adres, origin).href);
      await toestand.handeling?.(pagina);
      await toestand.klaar(pagina).waitFor({ timeout: TOESTAND_MS });
      await totGeladen(pagina);
      await pagina.evaluate('document.fonts.ready');
      // Alleen synthetisch: geen BSN in een afbeelding, ook niet in een ingevuld veld.
      if (BSN.test(String(await pagina.evaluate(ZICHTBARE_TEKST))))
        problemen.push('negen cijfers op het scherm: een BSN hoort niet in een afbeelding');
      // De muis weg van wat de handeling aanklikte, zodat er geen hover in de afbeelding staat.
      await pagina.mouse.move(0, 0);
      await pagina.evaluate(BALK_OP_ZIJN_PLEK);
      const vastgelegd = await pagina.screenshot({ fullPage: true, animations: 'disabled', caret: 'hide' });
      // Daarna pas smal: de afbeelding houdt haar eigen formaat.
      await pagina.setViewportSize({ width: SMALSTE_BREEDTE, height: formaat.hoogte });
      const teBreed = String(await pagina.evaluate(BREDER_DAN_HET_VENSTER));
      if (teBreed !== '') problemen.push(`op ${SMALSTE_BREEDTE} pixels breder dan het venster: ${teBreed}`);
      return vastgelegd;
    })();
    // Na het afbreken loopt `stappen` nog tot de context dicht is; die fout is dan geen nieuws.
    stappen.catch(() => undefined);
    afbeelding = await Promise.race([stappen, afgebroken]);
  } catch (fout) {
    // De oorzaak (een verzoek zonder antwoord, een CSP-schending) eerst, de fout die daarop volgde erna.
    const melding = fout instanceof Error ? fout.message : String(fout);
    if (!problemen.includes(melding)) problemen.push(melding);
  } finally {
    await context.close();
  }
  if (problemen.length > 0 || afbeelding === undefined) throw new Error(problemen.join('\n  '));
  return afbeelding;
}

// --- de README ---------------------------------------------------------------------------------------------

/** Het bestand van een toestand in een formaat, zonder map. */
const bestandsnaam = (scherm: string, toestand: Toestand, formaat: Formaat): string =>
  `${scherm}--${toestand.naam}${formaat.naam ? `--${formaat.naam}` : ''}.png`;

/** Uit alle schermbestanden, ook als een filter er maar een paar vastlegde. */
function readme(schermen: Map<App['naam'], SchermBestand[]>): string {
  const regels = [
    '# Schermen',
    '',
    'Gemaakt door `pnpm schermenboek` (`tests/schermenboek/`); niet met de hand aanpassen. Elk scherm in elke',
    'toestand, met een nagebootste BFF en alleen synthetische gegevens. De werkplek op laptopformaat (1280 breed,',
    `peildatum ${PEILDATUM}), het portaal en de bouwstenen uit \`packages/design-system/\` op een telefoon (390 breed)`,
    'en een laptop (1280 breed). Een laptop op schaal 1; een telefoon op schaal 2, want anders is de tekst te klein.',
    'Een nieuw scherm is een nieuw bestand in `tests/schermenboek/<app>/`; een nieuwe toestand een regel in dat',
    'bestand.',
    '',
    'Een pull request legt alleen de eigen schermen vast, met `pnpm schermenboek <app>/<scherm>`: het lettertype',
    'verschilt per machine, en een volledige run maakt dan elke afbeelding opnieuw. Alle schermen alleen als de kop',
    'of een gedeelde bouwsteen verandert. De afbeeldingen hier komen van Linux met de Chromium van Playwright, zoals',
    'in de cloudomgeving; een volledige run hoort daar ook, anders wisselt een scherm bij elke PR van lettertype.',
    'Is de Chromium van Playwright daar een andere versie dan het pakket vraagt, kies dan de volledige Chromium met',
    '`SCHERMENBOEK_CHROMIUM`, niet de headless shell: die negeert de taal, en dan staat er "Choose File".',
  ];
  for (const app of APPS) {
    regels.push('', `## ${app.titel}`);
    for (const { naam, scherm } of schermen.get(app.naam) ?? []) {
      regels.push('', `### ${scherm.titel}`);
      for (const toestand of scherm.toestanden) {
        regels.push('', `#### ${toestand.beschrijving}`);
        for (const formaat of app.formaten) {
          const alt = `${scherm.titel}, ${toestand.beschrijving}${formaat.naam ? ` (${formaat.naam})` : ''}`;
          regels.push('', ...(formaat.naam ? [`${formaat.naam[0]?.toUpperCase()}${formaat.naam.slice(1)}:`, ''] : []));
          regels.push(`![${alt}](${app.naam}/${bestandsnaam(naam, toestand, formaat)})`);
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

// Het filter: `pnpm schermenboek [--controle] [<app> | <app>/<scherm>]...`. Zonder filter alle schermen.
// `pnpm schermenboek -- werkplek/zaak` geeft de `--` door; die telt niet mee.
// Met `--controle` (CI, #266): elk scherm in elke toestand, met dezelfde toetsen (CSP, een verzoek zonder nagebootst
// antwoord, een BSN, de tijdsgrens), maar het schrijft en ruimt niets op. Geen vergelijking op pixels: het lettertype
// verschilt per machine. Zo bewaakt CI dat het commando blijft werken, niet hoe de schermen eruitzien.
const argumenten = process.argv.slice(2).filter((argument) => argument !== '--');
const controle = argumenten.includes('--controle');
const filter = argumenten.filter((argument) => argument !== '--controle');
const bekend = APPS.flatMap((app) => [app.naam, ...(schermen.get(app.naam) ?? []).map((s) => `${app.naam}/${s.naam}`)]);
const onbekend = filter.filter((f) => !bekend.includes(f));
if (onbekend.length > 0) {
  console.error(`FOUT: onbekend scherm: ${onbekend.join(', ')}. Wel bekend: ${bekend.join(', ')}.`);
  process.exit(1);
}
const gekozen = (app: App, scherm: string): boolean =>
  filter.length === 0 || filter.includes(app.naam) || filter.includes(`${app.naam}/${scherm}`);
const apps = APPS.filter((app) => (schermen.get(app.naam) ?? []).some((s) => gekozen(app, s.naam)));

console.log(`== ${apps.map((app) => app.titel).join(' en ')} bouwen`);
const pakketten = apps.flatMap((app) => (app.pakket ? ['--filter', app.pakket] : []));
const bouw = [
  ...(pakketten.length > 0 ? [spawnSync('pnpm', [...pakketten, 'build'], { cwd: ROOT, stdio: 'inherit' })] : []),
  ...apps
    .filter((app) => !app.pakket)
    .map((app) =>
      spawnSync(process.execPath, [VITE, 'build', ...(app.config ? ['--config', app.config] : [])], {
        cwd: join(ROOT, app.map),
        stdio: 'inherit',
      }),
    ),
];
if (bouw.some((b) => b.status !== 0)) {
  console.error('FOUT: het bouwen is mislukt.');
  process.exit(1);
}

let browser: Browser | undefined;
let bffValkuil: Server | undefined;
const fouten: string[] = [];
const telling = { nieuw: 0, veranderd: 0, gelijk: 0, weg: 0, gecontroleerd: 0 };
try {
  console.log('== vite preview starten');
  bffValkuil = await valkuil();
  const bffPoort = (bffValkuil.address() as { port: number }).port;
  const poorten = await vrijePoorten(apps.length);
  const origins = await Promise.all(apps.map((app, i) => startPreview(app, poorten[i] as number, bffPoort)));
  apps.forEach((app, i) => console.log(`${app.naam}: ${origins[i]}`));

  const pad = process.env['SCHERMENBOEK_CHROMIUM'];
  // De taal van de browser zelf, voor wat de pagina niet tekent (de knop van een bestandsveld): op Linux uit
  // LANGUAGE, elders uit --lang.
  browser = await chromium.launch({
    headless: true,
    args: ['--lang=nl-NL'],
    env: { ...process.env, LANGUAGE: 'nl' },
    ...(pad ? { executablePath: pad } : {}),
  });

  for (const [i, app] of apps.entries()) {
    console.log(`== ${app.titel}`);
    for (const { naam, scherm } of schermen.get(app.naam) ?? []) {
      if (!gekozen(app, naam)) continue;
      for (const toestand of scherm.toestanden) {
        for (const formaat of app.formaten) {
          const bestand = bestandsnaam(naam, toestand, formaat);
          lopend = `${app.naam}/${bestand}`;
          foutenVanDeToestand.length = 0;
          try {
            const wie = toestand.wie ?? scherm.wie;
            const afbeelding = await leg(browser, app, origins[i] as string, wie, toestand, formaat);
            // Een fout die buiten `leg` om binnenkwam (zie `meldFout`): dan geen afbeelding.
            if (foutenVanDeToestand.length > 0) throw new Error(foutenVanDeToestand.join('\n  '));
            if (controle) telling.gecontroleerd++;
            else telling[schrijf(join(UITVOER, app.naam, bestand), afbeelding)]++;
            console.log(`ok: ${lopend}`);
          } catch (fout) {
            const melding = fout instanceof Error ? fout.message : String(fout);
            const erbij = foutenVanDeToestand.filter((m) => !melding.includes(m));
            fouten.push(`${lopend}: ${[melding, ...erbij].join('\n  ')}`);
            console.log(`FOUT: ${fouten.at(-1)}`);
          } finally {
            lopend = undefined;
          }
        }
      }
    }
  }
} catch (fout) {
  fouten.push(fout instanceof Error ? fout.message : String(fout));
} finally {
  await browser?.close();
  await Promise.all(processen.map(stop));
  bffValkuil?.close();
}
fouten.push(...new Set(losseFouten));

if (fouten.length > 0) {
  console.error(`\nSchermenboek: ${fouten.length} fout(en); niets opgeruimd en de README niet bijgewerkt.`);
  for (const fout of fouten) console.error(`FOUT: ${fout}`);
  process.exit(1);
}

if (controle) {
  const seconden = Math.round((Date.now() - begin) / 1000);
  console.log(
    `\nSchermenboek gecontroleerd in ${seconden} s: ${telling.gecontroleerd} afbeeldingen gemaakt, niets geschreven.`,
  );
  process.exit(0);
}

// Opruimen. Een afbeelding van een scherm dat er niet meer is, gaat altijd weg: die hoort bij geen enkel scherm.
// Van een gekozen scherm gaan de toestanden weg die er niet meer zijn. Andere schermen blijven zoals ze zijn.
for (const app of APPS) {
  const lijst = schermen.get(app.naam) ?? [];
  const verwacht = new Set(
    lijst.flatMap(({ naam, scherm }) =>
      scherm.toestanden.flatMap((toestand) => app.formaten.map((formaat) => bestandsnaam(naam, toestand, formaat))),
    ),
  );
  const map = join(UITVOER, app.naam);
  if (!existsSync(map)) continue;
  for (const bestand of readdirSync(map)) {
    if (!bestand.endsWith('.png') || verwacht.has(bestand)) continue;
    const scherm = lijst.find((s) => bestand.startsWith(`${s.naam}--`));
    if (scherm && !gekozen(app, scherm.naam)) continue;
    rmSync(join(map, bestand));
    telling.weg++;
    console.log(`weg: ${app.naam}/${bestand}`);
  }
}
schrijf(join(UITVOER, 'README.md'), readme(schermen));

const seconden = Math.round((Date.now() - begin) / 1000);
console.log(
  `\nSchermenboek in ${seconden} s: ${telling.nieuw} nieuw, ${telling.veranderd} veranderd, ` +
    `${telling.gelijk} gelijk, ${telling.weg} weg. Zie docs/ontwerp/schermen/README.md.`,
);
