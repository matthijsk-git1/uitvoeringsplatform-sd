import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from 'playwright';
import { TESTINWONERS } from '../../apps/api/src/personen/adapters/testinwoners.ts';
import { maakTijdelijkeInwoner, verwijderTijdelijkeGebruikers } from '../drivers/api/aanmelden.ts';
import { ONBEKEND_BSN } from '../drivers/bsn.ts';
import { legVast, omgeving, uniekId } from '../drivers/context.ts';
import {
  BeheerInkomenstestgegevensViaDeDatabase,
  laatAanvragenVoorBijstandToeAlsTestgegeven,
} from '../drivers/database/inkomenstestgegevens.ts';
import {
  berichtBijVerslagAlsTestgegeven,
  deelDocumentAlsTestgegeven,
  handelCorrectieAfAlsTestgegeven,
  sluitDatabases,
  stelJeugdteamInAlsTestgegeven,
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
import { controleerBijstand } from './portaal/bijstand.ts';
import { controleerJeugdhulp } from './portaal/jeugdhulp.ts';
import { controleerRaadplegingen } from './portaal/raadplegingen.ts';

// Toegankelijkheid van het portaal (ADR-0026): axe op elk scherm en elke toestand, met de regels
// voor WCAG 2.0, 2.1 en 2.2 op niveau A en AA, op het formaat van een telefoon (lo-fi: telefoon eerst)
// en van een laptop. Elke overtreding en elke schending van de CSP laat de check falen (LES-0006).
// Een automatische check vindt maar een deel van de problemen; handmatig toetsen blijft nodig. Het
// Keycloak-formulier valt erbuiten. Draait in de omgevingstest, met het portaal in vite preview.
// Kees is een testinwoner van Vlietdorp (ADR-0025; een persoon uit de testset van RvIG); elke run maakt een nieuwe melding. Het
// verslag en een gedeeld document bij die melding zet de databasedriver klaar als testgegeven
// (verstrekken en toevoegen vragen een consulent, en een tweede inlog zou tegen de inloglimiet van de BFF
// kunnen lopen). Het document heeft geen object in de objectopslag; de check volgt die link niet.
// De afhandeling van de correctieverzoeken van Kees (verwerkt, en niet overgenomen) zet de databasedriver ook klaar,
// om dezelfde reden. De bevestigingen laten niets achter dat een andere test uitsluit (LES-0011): een reactie en een
// plan bij de melding van deze run, en de voorkeur voor e-mail opgeslagen zoals die al stond.
// Lege lijsten en een inwoner die de BRP niet kent: een tijdelijke inwoner per run, met een gereserveerd testnummer
// zonder persoon (B-031) dat geen gemeente en niet de gesimuleerde BRP kent. Hij heeft dus nog geen meldingen en
// berichten, en melden stopt bij stap 1 (`GET /portaal/mijn-gegevens` geeft 404). Na de check gaat hij weer weg.

/** Een synthetisch plan: de eerste bytes van een PDF en verzonnen tekst, geen persoonsgegevens. */
const PLAN = Buffer.from('%PDF-1.4\n% Synthetisch persoonlijk plan voor de toegankelijkheidscheck\n%%EOF\n');
/** De tijdelijke inwoner: een unieke gebruikersnaam per run, alleen kleine letters en cijfers. */
const NIEMAND = uniekId('axe-inwoner')
  .toLowerCase()
  .replace(/[^a-z0-9-]/g, '');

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
  legVast('Karolien', 'Vlietdorp');
  legVast(NIEMAND, 'Vlietdorp');
  await stelJeugdteamInAlsTestgegeven('Vlietdorp');
  await laatAanvragenVoorBijstandToeAlsTestgegeven('Vlietdorp');
  await maakTijdelijkeInwoner('vlietdorp', NIEMAND, ONBEKEND_BSN);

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
  await pagina
    .getByText(/Bezig met laden/)
    .first()
    .waitFor({ state: 'detached' });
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
  await pagina
    .getByLabel('Kies uw plan')
    .setInputFiles({ name: 'plan.pdf', mimeType: 'application/pdf', buffer: PLAN });
  await pagina.getByRole('button', { name: 'Plan versturen' }).click();
  await pagina.getByRole('status').getByText('Uw persoonlijk plan is verstuurd.').waitFor();
  await controleer(pagina, 'een eigen melding, persoonlijk plan verstuurd');
  await pagina.getByRole('link', { name: 'Bekijk het verslag van het onderzoek' }).click();
  await pagina.getByRole('heading', { name: 'Verslag van het onderzoek' }).waitFor();
  await controleer(pagina, 'het verslag');
  await pagina.getByRole('button', { name: 'Reactie versturen' }).click();
  await pagina.getByText('Geef aan of het verslag klopt.').waitFor();
  await controleer(pagina, 'het verslag, reageren zonder antwoord');
  for (const antwoord of ['Nee, het verslag klopt niet', 'Nee, ik ben het niet eens', 'Nee, ik doe geen aanvraag']) {
    await pagina.getByRole('radio', { name: antwoord }).check();
  }
  await pagina.getByRole('button', { name: 'Reactie versturen' }).click();
  await pagina.getByRole('status').getByText('Uw reactie is opgeslagen.').waitFor();
  await controleer(pagina, 'het verslag na een reactie');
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

  // Verwerkt in een nieuwe versie, en een tweede verzoek dat niet is overgenomen (R-017).
  const correctieVan = (adres: string) => decodeURIComponent(new URL(adres).pathname.split('/')[4] ?? '');
  await handelCorrectieAfAlsTestgegeven('Vlietdorp', correctieVan(pagina.url()), { uitkomst: 'verwerkt' });
  await pagina.reload();
  await pagina.getByText(/^De consulent heeft het verslag aangepast/).waitFor();
  await controleer(pagina, 'een correctieverzoek, verwerkt in een nieuwe versie');
  await pagina.getByRole('link', { name: 'verslag', exact: true }).click();
  await pagina.getByRole('heading', { name: 'Verslag van het onderzoek' }).waitFor();
  await pagina
    .getByRole('textbox', { name: 'Wat moet er anders in het verslag?' })
    .fill('Synthetisch: de winkel is niet om de hoek.');
  await pagina.getByRole('button', { name: 'Correctie vragen' }).click();
  await pagina.getByText('Uw correctieverzoek is verstuurd.').waitFor();
  await pagina
    .getByRole('listitem')
    .filter({ hasText: /^Uw correctieverzoek van / })
    .filter({ hasNotText: 'verwerkt' })
    .getByRole('link')
    .click();
  await pagina.getByRole('heading', { name: 'Uw correctieverzoek' }).waitFor();
  await handelCorrectieAfAlsTestgegeven('Vlietdorp', correctieVan(pagina.url()), {
    uitkomst: 'niet overgenomen',
    uitleg: 'Synthetisch: in het gesprek ging het over de winkel in het dorp.',
  });
  await pagina.reload();
  await pagina.getByRole('heading', { name: 'Uitleg van de consulent' }).waitFor();
  await controleer(pagina, 'een correctieverzoek, niet overgenomen met de uitleg');
  await pagina.goto(url(`/meldingen/${encodeURIComponent(melding)}/correcties/bestaat-niet`));
  await pagina.getByRole('alert').waitFor();
  await controleer(pagina, 'correctieverzoek niet gevonden');

  // Het bericht bij elke verstrekte versie van het verslag (R-014, R-021): versie 1, intussen vervangen, en versie 2.
  const bijVersie1 = await berichtBijVerslagAlsTestgegeven('Vlietdorp', melding, 1);
  const bijVersie2 = await berichtBijVerslagAlsTestgegeven('Vlietdorp', melding, 2);
  await pagina.goto(url(`/berichten/${encodeURIComponent(bijVersie1)}`));
  await pagina
    .getByText('Er is intussen een nieuwere versie van het verslag. U ziet altijd de laatste versie.')
    .waitFor();
  await controleer(pagina, 'een bericht bij het verslag, intussen vervangen');
  await pagina.goto(url(`/berichten/${encodeURIComponent(bijVersie2)}`));
  await pagina.getByRole('heading', { level: 1, name: 'Er is een nieuwe versie van het verslag' }).waitFor();
  await controleer(pagina, 'een bericht bij het verslag, nieuwe versie');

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
  // Kees heeft meer berichten (ook uit andere tests); het nieuwste staat bovenaan. Niet de ontvangstbevestiging van een
  // aanvraag (R-025): die begint met dezelfde woorden en heeft een andere kop.
  await pagina
    .getByRole('link', { name: /^Ontvangstbevestiging van (?!uw aanvraag )/ })
    .first()
    .waitFor();
  await controleer(pagina, 'berichten');
  // Een e-mail willen zonder adres, ongeacht wat Kees eerder koos (ook in andere tests): de foutmelding.
  await pagina.getByLabel('Ik wil een e-mail als er een bericht klaarstaat').check();
  await pagina.getByLabel('Uw e-mailadres').fill('');
  await pagina.getByRole('button', { name: 'Opslaan' }).click();
  await pagina.getByText('Vul een geldig e-mailadres in, of vink de e-mail uit.').waitFor();
  await controleer(pagina, 'berichten, e-mail zonder adres');
  // Opslaan zoals het stond: na herladen staat de voorkeur van Kees er weer, uit welke test ook (LES-0011). Gaf Kees
  // nog nooit een voorkeur op, dan staat er e-mail aan zonder adres (`GEEN_VOORKEUR`), en dat weigert de API. Dan slaat
  // de check e-mail uit op: zonder adres stuurt de kennisgever ook nu niets, dus voor Kees verandert er niets aan wat hij
  // krijgt; alleen het vinkje staat daarna uit. Een voorkeur weghalen kan niet (alleen toevoegen).
  await pagina.reload();
  await pagina.getByRole('button', { name: 'Opslaan' }).waitFor();
  const email = pagina.getByLabel('Ik wil een e-mail als er een bericht klaarstaat');
  if ((await email.isChecked()) && (await pagina.getByLabel('Uw e-mailadres').inputValue()).trim() === '') {
    await email.uncheck();
  }
  await pagina.getByRole('button', { name: 'Opslaan' }).click();
  await pagina.getByRole('status').getByText('Uw voorkeur is opgeslagen.').waitFor();
  await controleer(pagina, 'berichten, voorkeur opgeslagen');
  await pagina
    .getByRole('link', { name: /^Ontvangstbevestiging van (?!uw aanvraag )/ })
    .first()
    .click();
  await pagina.getByRole('heading', { level: 1, name: 'Uw melding is ontvangen' }).waitFor();
  await controleer(pagina, 'een bericht');

  // De aanvraag (R-025): het formulier, de fout zonder keuze, de ontvangstbevestiging, het blok bij de melding en het
  // bericht. Het verslag is hierboven verstrekt, dus aanvragen kan (R-016). Eén aanvraag bij de melding van deze run.
  await pagina.goto(url(`/meldingen/${encodeURIComponent(melding)}`));
  await pagina.getByRole('link', { name: 'Aanvraag doen' }).click();
  await pagina.getByRole('heading', { level: 1, name: 'Aanvraag doen' }).waitFor();
  await controleer(pagina, 'aanvraag doen');
  await pagina.getByRole('button', { name: 'Aanvraag bevestigen' }).click();
  await pagina.getByText('Kies wat u aanvraagt.').waitFor();
  await controleer(pagina, 'aanvraag doen, zonder keuze');
  await pagina.getByRole('radio', { name: 'hulp bij het huishouden' }).check();
  await pagina.getByRole('button', { name: 'Aanvraag bevestigen' }).click();
  await pagina.getByRole('heading', { level: 1, name: 'Uw aanvraag is ontvangen' }).waitFor();
  await controleer(pagina, 'aanvraag ontvangen');
  await pagina.getByRole('link', { name: 'Terug naar de melding' }).click();
  await pagina.getByText(/^U heeft op .+ hulp bij het huishouden aangevraagd\.$/).waitFor();
  await controleer(pagina, 'een eigen melding met een aanvraag');
  await pagina.goto(url('/berichten'));
  await pagina
    .getByRole('link', { name: /^Ontvangstbevestiging van uw aanvraag van / })
    .first()
    .click();
  await pagina.getByRole('heading', { level: 1, name: 'Uw aanvraag is ontvangen' }).waitFor();
  await controleer(pagina, 'een bericht bij de aanvraag');

  await pagina.goto(url('/meldingen/bestaat-niet'));
  await pagina.getByRole('alert').waitFor();
  await controleer(pagina, 'melding niet gevonden');

  // Een inwoner die de BRP niet kent en nog niets heeft.
  const niemand = await logInInHetPortaal(await nieuweContext(), NIEMAND);
  await niemand.getByText('U heeft nog geen meldingen.').waitFor();
  await controleer(niemand, 'mijn zaken, nog geen meldingen');
  await niemand.goto(url('/berichten'));
  await niemand.getByText('Er zijn nog geen berichten.').waitFor();
  await controleer(niemand, 'berichten, nog geen');
  await niemand.goto(url('/melden'));
  await niemand.getByText(/^Uw gegevens zijn niet gevonden in de Basisregistratie Personen/).waitFor();
  await controleer(niemand, 'melden, stap 1: de BRP kent u niet');
  // Wie zag mijn gegevens (R-024), in een eigen bestand.
  await controleerRaadplegingen(pagina, niemand, url, controleer);
  // Bijzondere bijstand (R-060 tot en met R-062 van inkomen), ook in een eigen bestand.
  await controleerBijstand(pagina, url, controleer);
  // Jeugdhulp voor een kind (R-037 tot en met R-039 van jeugd), ook in een eigen bestand.
  const karolien = await logInInHetPortaal(await nieuweContext(), 'Karolien');
  await controleerJeugdhulp(karolien, niemand, url, controleer);
  mislukt = false;
} finally {
  schendingen = cspSchendingen();
  await bewaarSporen('toegankelijkheid-portaal', mislukt || overtredingen > 0 || schendingen.length > 0);
  await sluitBrowser();
  try {
    await verwijderTijdelijkeGebruikers();
    // De leden van het team van Inkomen (LES-0011), zoals bij de werkplek.
    await new BeheerInkomenstestgegevensViaDeDatabase().ruimOp();
  } finally {
    await sluitDatabases();
  }
}

for (const schending of schendingen) console.log(`FOUT: schending van de CSP: ${schending}`);
overtredingen += schendingen.length;

if (overtredingen > 0) {
  console.log(`Toegankelijkheid portaal: ${overtredingen} overtreding(en) gevonden.`);
  process.exit(1);
}
console.log('Toegankelijkheid portaal: geen overtredingen van WCAG A/AA gevonden door axe.');
