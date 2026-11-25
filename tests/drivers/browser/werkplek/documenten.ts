import type { Locator, Page } from 'playwright';
import type { DocumentBijDeMelding, Documentsoort, Herkomst, UitkomstVrijgeven } from '../../../dsl/poorten.ts';
import { legIdVast } from '../../context.ts';
import { type Handeling, type IngelogdePagina, werkplek } from './browser.ts';

// De documenten bij een melding (R-018; W5, plan-werkplek-documenten.md), op `/meldingen/:id/documenten`: de lijst,
// toevoegen en vrijgeven aan de inwoner. Het ID van een document staat niet als tekst op het scherm; de driver leest het
// uit de link naar de inhoud (`/api/meldingen/:id/documenten/:doc`), zoals de portaaldriver het melding-ID uit een link
// leest. Elk ID legt hij vast, zodat de auditvragen het vinden.

/** De soort en herkomst zoals het scherm ze noemt, terug naar de waarde van de API. */
const SOORT: Readonly<Record<string, Documentsoort>> = {
  'Medisch advies': 'medisch advies',
  Offerte: 'offerte',
  'Persoonlijk plan': 'persoonlijk plan',
  Overig: 'overig',
};
const SOORT_OP_HET_SCHERM = Object.fromEntries(Object.entries(SOORT).map(([tekst, soort]) => [soort, tekst])) as Record<
  Documentsoort,
  string
>;
const HERKOMST: Readonly<Record<string, Herkomst>> = {
  Inwoner: 'inwoner',
  Consulent: 'consulent',
  'Externe partij': 'externe partij',
};
const HERKOMST_OP_HET_SCHERM = Object.fromEntries(
  Object.entries(HERKOMST).map(([tekst, herkomst]) => [herkomst, tekst]),
) as Record<Herkomst, string>;

/** De fout aan het veld Bestand als de API de inhoud weigert (`apps/werkplek/src/documenteisen.ts`). */
const GEEN_PDF_JPEG_OF_PNG = 'De inhoud van dit bestand is geen PDF, JPEG of PNG.';

/** Het laatste deel van een link naar de inhoud van een document. */
const documentUitLink = (href: string | null): string => {
  const id = /\/documenten\/([^/?#]+)$/.exec(href ?? '')?.[1];
  if (!id) throw new Error(`Geen link naar een document: ${href}`);
  return decodeURIComponent(id);
};

/**
 * Opent de documenten van de melding (bij haar ID van de API) en wacht tot de lijst er staat; `geweigerd` als het scherm
 * zegt dat de melding niet gevonden of niet toegewezen is (de API gaf 404). Een andere fout laat de driver falen.
 */
async function openDocumenten(ingelogd: IngelogdePagina, melding: string): Promise<Page | 'geweigerd'> {
  const pagina = await ingelogd();
  await pagina.goto(werkplek(`/meldingen/${encodeURIComponent(melding)}/documenten`));
  const kaart = pagina.getByRole('region', { name: 'Documenten', exact: true });
  const lijst = kaart.getByRole('table').or(kaart.getByText('Er zijn nog geen documenten bij deze melding.'));
  const alert = pagina.getByRole('alert');
  await lijst.or(alert).first().waitFor();
  if (await alert.filter({ hasText: 'niet gevonden of niet aan jou toegewezen' }).isVisible()) return 'geweigerd';
  if (await alert.first().isVisible()) {
    throw new Error(`De documenten zijn niet te openen: ${await alert.first().innerText()}`);
  }
  return pagina;
}

/** De links naar de documenten in de lijst. */
const links = (pagina: Page): Locator =>
  pagina.getByRole('region', { name: 'Documenten', exact: true }).getByRole('table').getByRole('link');

const idsInDeLijst = async (pagina: Page): Promise<Set<string>> =>
  new Set(
    await Promise.all((await links(pagina).all()).map(async (l) => documentUitLink(await l.getAttribute('href')))),
  );

/**
 * Per rij: de omschrijving (de link), de soort, de herkomst, de dag, het bestand en of de inwoner het ziet. De rij met de
 * kolomkoppen heeft geen cellen.
 */
export const documentenBij: Handeling<'documentenBij'> = async (ingelogd, melding) => {
  const pagina = await openDocumenten(ingelogd, melding);
  if (pagina === 'geweigerd') return 'geweigerd';
  const tabel = pagina.getByRole('region', { name: 'Documenten', exact: true }).getByRole('table');
  if ((await tabel.count()) === 0) return [];

  const documenten: DocumentBijDeMelding[] = [];
  for (const rij of await tabel.getByRole('row').all()) {
    const cellen = rij.getByRole('cell');
    if ((await cellen.count()) === 0) continue;
    const [, soort, herkomst, , , zichtbaar] = (await cellen.allInnerTexts()).map((t) => t.trim());
    const document = documentUitLink(await cellen.first().getByRole('link').getAttribute('href'));
    const gevondenSoort = SOORT[soort ?? ''];
    const gevondenHerkomst = HERKOMST[herkomst ?? ''];
    if (!gevondenSoort || !gevondenHerkomst) throw new Error(`Een onbekende soort of herkomst: ${soort}, ${herkomst}`);
    if (zichtbaar !== 'ja' && zichtbaar !== 'nee') throw new Error(`Ziet de inwoner het? Onbekend: ${zichtbaar}`);
    legIdVast(document);
    documenten.push({
      document,
      soort: gevondenSoort,
      herkomst: gevondenHerkomst,
      zichtbaarVoorDeInwoner: zichtbaar === 'ja',
    });
  }
  return documenten;
};

/**
 * Vult het formulier en voegt toe. Het nieuwe document is de link die erbij komt, naast de links die er al stonden; zo
 * rekent de driver niet op "het enige" document (LES-0011). Een weigering leest hij van het scherm: de fout aan het veld
 * Bestand (de API keurde de inhoud af), of "niet gevonden".
 */
export const voegDocumentToe: Handeling<'voegDocumentToe'> = async (ingelogd, melding, document) => {
  const pagina = await openDocumenten(ingelogd, melding);
  if (pagina === 'geweigerd') return { geweigerd: 'geen toegang' };
  const eerder = await idsInDeLijst(pagina);

  const formulier = pagina.getByRole('region', { name: 'Document toevoegen' });
  // Het type geeft de driver mee als PDF: wat het bestand is, beslist de API aan de inhoud, niet aan de naam (R-018).
  // Zonder dat zou het scherm een bestand met een ander type vooraf tegenhouden, en dan komt er geen auditregel.
  await formulier.getByLabel('Bestand', { exact: true }).setInputFiles({
    name: document.bestand.naam,
    mimeType: 'application/pdf',
    buffer: Buffer.from(document.bestand.inhoud),
  });
  await formulier
    .getByRole('group', { name: 'Soort' })
    .getByRole('radio', { name: SOORT_OP_HET_SCHERM[document.soort], exact: true })
    .check();
  await formulier
    .getByRole('group', { name: 'Herkomst' })
    .getByRole('radio', { name: HERKOMST_OP_HET_SCHERM[document.herkomst], exact: true })
    .check();
  await formulier.getByRole('textbox', { name: 'Omschrijving van het document' }).fill(document.omschrijving);
  await formulier.getByRole('button', { name: 'Document toevoegen' }).click();

  const toegevoegd = pagina.getByRole('status').getByText(/^Het document ".*" is toegevoegd\./);
  const geenType = formulier.getByText(GEEN_PDF_JPEG_OF_PNG);
  const alert = pagina.getByRole('alert');
  await toegevoegd.or(geenType).or(alert).first().waitFor();
  if (await geenType.isVisible()) return { geweigerd: 'geen PDF, JPEG of PNG' };
  if (await alert.filter({ hasText: 'niet gevonden of niet aan jou toegewezen' }).isVisible()) {
    return { geweigerd: 'geen toegang' };
  }
  if (!(await toegevoegd.isVisible())) {
    // De tekst is van het scherm en noemt geen inhoud van het document.
    throw new Error(`Toevoegen is niet gelukt: ${await alert.first().innerText()}`);
  }

  const nieuw = [...(await idsInDeLijst(pagina))].filter((id) => !eerder.has(id));
  if (nieuw.length !== 1 || !nieuw[0]) throw new Error('Na het toevoegen staat er geen nieuwe link naar het document');
  legIdVast(nieuw[0]);
  return { document: nieuw[0] };
};

/**
 * Geeft het document vrij: de knop in zijn rij, dan de bevestiging. Staat er geen knop, dan ziet de inwoner het al: het
 * scherm biedt geen tweede vrijgave aan, en dat is `geweigerd`. De 409 van de API zelf toetst de API-run.
 */
export const geefDocumentVrij: Handeling<'geefDocumentVrij'> = async (ingelogd, melding, document) => {
  const pagina = await openDocumenten(ingelogd, melding);
  if (pagina === 'geweigerd') return 'geweigerd';
  const rij = pagina
    .getByRole('row')
    .filter({ has: pagina.locator(`a[href$="/documenten/${encodeURIComponent(document)}"]`) });
  if ((await rij.count()) !== 1) throw new Error('Het document staat niet in de lijst');
  const knop = rij.getByRole('button', { name: /^Vrijgeven: / });
  if (!(await knop.isVisible())) return 'geweigerd';

  await knop.click();
  await pagina.getByRole('button', { name: 'Ja, vrijgeven' }).click();
  return vrijgegeven(pagina);
};

/** Wat het scherm na de bevestiging zegt. Al vrijgegeven (409) is een weigering, zoals bij de API-driver. */
async function vrijgegeven(pagina: Page): Promise<UitkomstVrijgeven> {
  const status = pagina.getByRole('status');
  const gelukt = status.getByText(/^Het document ".*" is vrijgegeven aan de inwoner\./);
  const al = status.getByText(/^Het document ".*" was al vrijgegeven aan de inwoner\./);
  const alert = pagina.getByRole('alert');
  await gelukt.or(al).or(alert).first().waitFor();
  if (await gelukt.isVisible()) return 'vrijgegeven';
  if (await al.isVisible()) return 'geweigerd';
  if (await alert.filter({ hasText: 'niet gevonden of niet aan jou toegewezen' }).isVisible()) return 'geweigerd';
  throw new Error(`Vrijgeven is niet gelukt: ${await alert.first().innerText()}`);
}
