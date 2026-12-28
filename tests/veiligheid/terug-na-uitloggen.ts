import type { Page } from 'playwright';
import { TESTINWONERS } from '../../apps/api/src/personen/adapters/testinwoners.ts';
import { legVast, nieuwScenario, omgeving, uniekId } from '../drivers/context.ts';
import { BeheerTestgegevensViaDeDatabase, sluitDatabases } from '../drivers/database/testgegevens-via-de-database.ts';
import { zaaknummerVan } from '../drivers/database/zaaknummers.ts';
import {
  bewaarSporen,
  cspSchendingen,
  logIn,
  logInInHetPortaal,
  nieuweContext,
  sluitBrowser,
} from '../drivers/browser/werk-via-de-browser.ts';

// Terug na uitloggen (dreigingsmodel I5, VS8). Op een gedeelde computer mag de volgende gebruiker na
// het uitloggen met de knop Terug geen persoonsgegevens meer zien. De browser kan de vorige pagina met
// alles wat de app in het geheugen had, terugzetten uit de back/forward-cache (bfcache). Deze toets
// draait in de volledige Chromium met de bfcache aan, onder de headers van nginx (vite preview zet
// dezelfde, LES-0006), voor de werkplek en het portaal. Twee dingen:
// - de HTML van een scherm met persoonsgegevens heeft `Cache-Control: no-store`: dan zet de browser de
//   pagina niet in de bfcache;
// - na uitloggen en Terug staat het startscherm er, zonder de gegevens van daarvoor.
// Kees is een testinwoner van Vlietdorp (ADR-0025; een persoon uit de testset van RvIG), Fatima een synthetische consulent. De
// melding voor Fatima zet de toets zelf klaar (LES-0011).

const PEILDATUM = '2026-11-16';
/** De naam zoals het portaal hem toont, uit de gesimuleerde BRP. */
const NAAM_VAN_KEES = `${TESTINWONERS.kees.voornamen} ${TESTINWONERS.kees.achternaam}`;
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
 * Logt uit met de knop, wacht tot het startscherm er staat en gaat dan Terug.
 * Bij een herstel uit de bfcache komt er geen load-gebeurtenis; daarom wachten tot de navigatie begint.
 */
async function uitloggenEnTerug(pagina: Page): Promise<void> {
  await pagina.getByRole('button', { name: 'Uitloggen' }).click();
  await pagina
    .getByRole('link', { name: /^Inloggen bij / })
    .first()
    .waitFor();
  await pagina.goBack({ waitUntil: 'commit' });
  // Wat er ook gebeurt (herladen of uit de bfcache), na Terug moet het startscherm er komen.
  await pagina
    .getByRole('link', { name: /^Inloggen bij / })
    .first()
    .waitFor({ timeout: 10_000 })
    .catch(() => undefined);
}

/** Het antwoord op de HTML van dit scherm, opnieuw geladen, met de header Cache-Control. */
async function cachebeleid(pagina: Page): Promise<string> {
  const antwoord = await pagina.reload();
  return antwoord?.headers()['cache-control'] ?? '';
}

let mislukt = true;
let schendingen: string[];
try {
  // Portaal: Kees opent het meldformulier; stap 1 toont zijn naam uit de BRP.
  legVast('Kees', 'Vlietdorp');
  const portaal = await logInInHetPortaal(await nieuweContext(true), 'Kees');
  await portaal.goto(new URL('/melden', omgeving('PORTAAL_URL')).href);
  await portaal.getByText(NAAM_VAN_KEES).waitFor();
  const portaalbeleid = await cachebeleid(portaal);
  await portaal.getByText(NAAM_VAN_KEES).waitFor();
  toets(
    /\bno-store\b/.test(portaalbeleid),
    'portaal: de HTML heeft Cache-Control: no-store',
    `Cache-Control is "${portaalbeleid}"`,
  );
  await uitloggenEnTerug(portaal);
  toets(
    (await portaal.getByText(NAAM_VAN_KEES).count()) === 0,
    'portaal: na uitloggen en Terug geen persoonsgegevens',
    'de naam uit de BRP staat nog op het scherm',
  );
  toets(
    (await portaal.getByRole('button', { name: 'Uitloggen' }).count()) === 0,
    'portaal: na uitloggen en Terug niet meer ingelogd',
  );

  // Werkplek: Fatima opent een melding die aan haar is toegewezen.
  nieuwScenario();
  legVast('Fatima', 'Vlietdorp');
  await new BeheerTestgegevensViaDeDatabase().wijsMeldingToe('Vlietdorp', 'T-terug', '2026-11-02', 'Fatima');
  const id = uniekId('T-terug');
  const werkplek = await logIn(await nieuweContext(true), 'Fatima');
  await werkplek.goto(new URL(`/meldingen/${id}?peildatum=${PEILDATUM}`, omgeving('WERKPLEK_URL')).href);
  // De knop noemt het zaaknummer en niet het ID (R-051 van wmo-melding).
  const oppakken = werkplek.getByRole('button', { name: `Oppakken melding ${await zaaknummerVan('vlietdorp', id)}` });
  await oppakken.waitFor();
  const werkplekbeleid = await cachebeleid(werkplek);
  await oppakken.waitFor();
  toets(
    /\bno-store\b/.test(werkplekbeleid),
    'werkplek: de HTML heeft Cache-Control: no-store',
    `Cache-Control is "${werkplekbeleid}"`,
  );
  await uitloggenEnTerug(werkplek);
  toets(
    (await oppakken.count()) === 0,
    'werkplek: na uitloggen en Terug geen gegevens van de melding',
    'de melding staat nog op het scherm',
  );
  toets(
    (await werkplek.getByRole('button', { name: 'Uitloggen' }).count()) === 0,
    'werkplek: na uitloggen en Terug niet meer ingelogd',
  );
  mislukt = false;
} finally {
  schendingen = cspSchendingen();
  await bewaarSporen('terug-na-uitloggen', mislukt || fouten > 0 || schendingen.length > 0);
  await sluitBrowser();
  await sluitDatabases();
}

for (const schending of schendingen) console.log(`FOUT: schending van de CSP: ${schending}`);
fouten += schendingen.length;

if (fouten > 0) {
  console.log(`Terug na uitloggen: ${fouten} fout(en).`);
  process.exit(1);
}
console.log('Terug na uitloggen: geen persoonsgegevens meer te zien.');
