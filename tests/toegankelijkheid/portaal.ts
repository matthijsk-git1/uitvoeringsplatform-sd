import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from 'playwright';
import { TESTINWONERS } from '../../apps/api/src/personen/adapters/testinwoners.ts';
import { legVast, omgeving } from '../drivers/context.ts';
import {
  deelDocumentAlsTestgegeven,
  sluitDatabases,
  vraagVoorkeurOpnieuwAlsTestgegeven,
  verstrekVerslagAlsTestgegeven,
} from '../drivers/database/testgegevens-via-de-database.ts';
import {
  bewaarSporen,
  cspSchendingen,
  logInInHetPortaal,
  nieuweContext,
  sluitBrowser,
} from '../drivers/browser/werk-via-de-browser.ts';

// Toegankelijkheid van het portaal (ADR-0026): axe op elk scherm en elke toestand, met de regels
// voor WCAG 2.0, 2.1 en 2.2 op niveau A en AA, op het formaat van een telefoon (lo-fi: telefoon eerst)
// en van een laptop. Elke overtreding en elke schending van de CSP laat de check falen (LES-0006).
// Een automatische check vindt maar een deel van de problemen; handmatig toetsen blijft nodig. Het
// Keycloak-formulier valt erbuiten. Draait in de omgevingstest, met het portaal in vite preview.
// Kees is een testinwoner van Vlietdorp (ADR-0025; een persoon uit de testset van RvIG); elke run maakt een nieuwe melding. Het
// verslag en een gedeeld document bij die melding zet de databasedriver klaar als testgegeven
// (verstrekken en toevoegen vragen een consulent, en een tweede inlog zou tegen de inloglimiet van de BFF
// kunnen lopen). Het document heeft geen object in de objectopslag; de check volgt die link niet.

/** De naam zoals het portaal hem toont, uit de gesimuleerde BRP. */
const NAAM_VAN_KEES = `${TESTINWONERS.kees.voornamen} ${TESTINWONERS.kees.achternaam}`;
const NORMEN = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const FORMATEN = [
  { naam: 'telefoon', breedte: 375, hoogte: 812 },
  { naam: 'laptop', breedte: 1280, hoogte: 800 },
];

const url = (pad: string): string => new URL(pad, omgeving('PORTAAL_URL')).href;
let overtredingen = 0;

async function controleer(pagina: Page, naam: string): Promise<void> {
  for (const formaat of FORMATEN) {
    await pagina.setViewportSize({ width: formaat.breedte, height: formaat.hoogte });
    const { violations } = await new AxeBuilder({ page: pagina }).withTags(NORMEN).analyze();
    // Geen horizontaal scrollen op een smal scherm (WCAG 1.4.10, reflow).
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

let schendingen: string[];
let mislukt = true;
try {
  legVast('Kees', 'Vlietdorp');

  const anoniem = await (await nieuweContext()).newPage();
  await anoniem.goto(url('/'));
  await anoniem
    .getByRole('link', { name: /^Inloggen bij / })
    .first()
    .waitFor();
  await controleer(anoniem, 'startscherm');
  await anoniem.goto(url('/?inloggen=geweigerd'));
  await anoniem.getByText('Het portaal is voor inwoners').waitFor();
  await controleer(anoniem, 'startscherm na een geweigerde inlog');

  const pagina = await logInInHetPortaal(await nieuweContext(), 'Kees');
  await pagina.getByRole('heading', { name: 'Mijn zaken' }).waitFor();
  await pagina.getByText(/Bezig met laden/).waitFor({ state: 'detached' });
  await controleer(pagina, 'mijn zaken');

  await pagina.getByRole('link', { name: 'Een nieuwe melding doen' }).click();
  await pagina.getByText('Stap 1 van 3').waitFor();
  await pagina.getByText(NAAM_VAN_KEES).waitFor();
  await controleer(pagina, 'melden, stap 1: uw gegevens');

  await pagina.getByRole('button', { name: 'Volgende stap' }).click();
  await pagina.getByText('Stap 2 van 3').waitFor();
  await controleer(pagina, 'melden, stap 2: uw hulpvraag');
  await pagina.getByRole('button', { name: 'Volgende stap' }).click();
  await pagina.getByText('Beschrijf waar u hulp bij nodig heeft.').waitFor();
  await controleer(pagina, 'melden, stap 2 met een foutmelding');

  await pagina
    .getByRole('textbox', { name: 'Waar heeft u hulp bij nodig?' })
    .fill('Synthetische hulpvraag voor de toegankelijkheidscheck');
  await pagina.getByRole('button', { name: 'Volgende stap' }).click();
  await pagina.getByText('Stap 3 van 3').waitFor();
  await controleer(pagina, 'melden, stap 3: nakijken');

  // Met instemming, zodat de ontvangstbevestiging ook als bericht in het portaal komt (R-021).
  await pagina.getByLabel('Ik ontvang berichten van de gemeente via dit portaal').check();
  await pagina.getByRole('button', { name: 'Melding versturen' }).click();
  await pagina.getByRole('heading', { name: 'Uw melding is ontvangen' }).waitFor();
  await controleer(pagina, 'ontvangstbevestiging');

  await pagina.getByRole('link', { name: 'Bekijk uw melding' }).click();
  await pagina.getByRole('heading', { name: /^Melding van / }).waitFor();
  await controleer(pagina, 'een eigen melding');

  // Het verslag, de reactie en de correctie (R-014, R-015, R-017).
  const melding = decodeURIComponent(new URL(pagina.url()).pathname.split('/')[2] ?? '');
  await verstrekVerslagAlsTestgegeven('Vlietdorp', melding);
  await deelDocumentAlsTestgegeven('Vlietdorp', melding);
  await pagina.reload();
  await pagina.getByRole('link', { name: 'Offerte: traplift' }).waitFor();
  await controleer(pagina, 'een eigen melding met een verslag en een gedeeld document');
  await pagina.getByRole('button', { name: 'Plan versturen' }).click();
  await pagina.getByText('Kies eerst een bestand.').waitFor();
  await controleer(pagina, 'een eigen melding, persoonlijk plan zonder bestand');
  await pagina.getByRole('link', { name: 'Bekijk het verslag van het onderzoek' }).click();
  await pagina.getByRole('heading', { name: 'Verslag van het onderzoek' }).waitFor();
  await controleer(pagina, 'het verslag');
  await pagina.getByRole('button', { name: 'Reactie versturen' }).click();
  await pagina.getByText('Geef aan of het verslag klopt.').waitFor();
  await controleer(pagina, 'het verslag, reageren zonder antwoord');
  await pagina.getByRole('button', { name: 'Correctie vragen' }).click();
  await pagina.getByText('Schrijf op wat er anders moet.').waitFor();
  await controleer(pagina, 'het verslag, correctie vragen zonder tekst');
  await pagina
    .getByRole('textbox', { name: 'Wat moet er anders in het verslag?' })
    .fill('Synthetisch: ik woon niet alleen, ik woon samen.');
  await pagina.getByRole('button', { name: 'Correctie vragen' }).click();
  await pagina.getByText('Uw correctieverzoek is verstuurd.').waitFor();
  await controleer(pagina, 'het verslag na een correctieverzoek');
  await pagina.getByRole('link', { name: /^Uw correctieverzoek van / }).click();
  await pagina.getByRole('heading', { name: 'Uw correctieverzoek' }).waitFor();
  await controleer(pagina, 'een correctieverzoek');
  await pagina.goto(url(`/meldingen/${encodeURIComponent(melding)}/correcties/bestaat-niet`));
  await pagina.getByRole('alert').waitFor();
  await controleer(pagina, 'correctieverzoek niet gevonden');

  // Na een herstel uit een back-up: het bericht en de melding bij de keuze voor e-mail (KG9). De markering gaat
  // daarna weer weg, zodat Kees geen blijvende toestand houdt (LES-0011).
  const ruimMarkeringOp = await vraagVoorkeurOpnieuwAlsTestgegeven('Vlietdorp', melding);
  try {
    await pagina.goto(url('/berichten'));
    await pagina.getByText('Uw keuze voor e-mail is misschien niet meer juist.').waitFor();
    await controleer(pagina, 'berichten, keuze voor e-mail opnieuw instellen');
    await pagina.goto(url(`/berichten/${encodeURIComponent(`B-HERSTEL-${melding}`)}`));
    await pagina.getByRole('heading', { level: 1, name: 'Stel uw keuze voor e-mail opnieuw in' }).waitFor();
    await controleer(pagina, 'een bericht na een herstel');
  } finally {
    await ruimMarkeringOp();
  }

  // Berichten en de kennisgeving per e-mail (R-021, ADR-0031).
  await pagina.goto(url('/berichten'));
  // Kees heeft meer berichten (ook uit andere tests); het nieuwste staat bovenaan.
  await pagina
    .getByRole('link', { name: /^Ontvangstbevestiging van / })
    .first()
    .waitFor();
  await controleer(pagina, 'berichten');
  // Een e-mail willen zonder adres, ongeacht wat Kees eerder koos (ook in andere tests): de foutmelding.
  await pagina.getByLabel('Ik wil een e-mail als er een bericht klaarstaat').check();
  await pagina.getByLabel('Uw e-mailadres').fill('');
  await pagina.getByRole('button', { name: 'Opslaan' }).click();
  await pagina.getByText('Vul een geldig e-mailadres in, of vink de e-mail uit.').waitFor();
  await controleer(pagina, 'berichten, e-mail zonder adres');
  await pagina
    .getByRole('link', { name: /^Ontvangstbevestiging van / })
    .first()
    .click();
  await pagina.getByRole('heading', { level: 1, name: 'Uw melding is ontvangen' }).waitFor();
  await controleer(pagina, 'een bericht');

  await pagina.goto(url('/meldingen/bestaat-niet'));
  await pagina.getByRole('alert').waitFor();
  await controleer(pagina, 'melding niet gevonden');
  mislukt = false;
} finally {
  schendingen = cspSchendingen();
  await bewaarSporen('toegankelijkheid-portaal', mislukt || overtredingen > 0 || schendingen.length > 0);
  await sluitBrowser();
  await sluitDatabases();
}

for (const schending of schendingen) console.log(`FOUT: schending van de CSP: ${schending}`);
overtredingen += schendingen.length;

if (overtredingen > 0) {
  console.log(`Toegankelijkheid portaal: ${overtredingen} overtreding(en) gevonden.`);
  process.exit(1);
}
console.log('Toegankelijkheid portaal: geen overtredingen van WCAG A/AA gevonden door axe.');
