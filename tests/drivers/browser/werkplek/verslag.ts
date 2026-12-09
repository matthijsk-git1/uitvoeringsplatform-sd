import type { Locator, Page } from 'playwright';
import type {
  ReactieOpHetVerslag,
  UitkomstAfhandelen,
  UitkomstVerstrekken,
  VerschilInEenOnderwerp,
} from '../../../dsl/poorten.ts';
import { correctieverzoekAnker } from '../../../../apps/werkplek/src/anker.ts';
import { legIdVast } from '../../context.ts';
import { type Handeling, type IngelogdePagina, werkplek } from './browser.ts';

// Het verslag (R-012, R-014, R-017), op `/meldingen/:id/verslag`: het concept invullen en opslaan (stap 2), delen met
// de inwoner (stap 3) en een correctieverzoek afhandelen (stap 4, plan-werkplek-zaak-en-verslag.md). De taken bij de
// melding leest de driver van de zaak (`melding.ts`).

const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const;

/** De fout die het scherm aan het veld van een leeg onderwerp zet na een weigering bij delen. */
const LEEG = 'Dit onderwerp is leeg.';

/**
 * Opent het verslag van de melding (bij haar ID van de API) en wacht tot de onderwerpen er staan; `geweigerd` als het
 * scherm zegt dat de melding niet gevonden of niet toegewezen is (de API gaf 404). Een andere fout, zoals een 500, is
 * geen weigering: dan faalt de driver hardop, zoals `leesVerslag` in het portaal (review #247, K2).
 */
async function openVerslag(ingelogd: IngelogdePagina, melding: string): Promise<Page | 'geweigerd'> {
  const pagina = await ingelogd();
  await pagina.goto(werkplek(`/meldingen/${encodeURIComponent(melding)}/verslag`));
  const alert = pagina.getByRole('alert');
  const geweigerd = alert.filter({ hasText: 'niet gevonden of niet aan jou toegewezen' });
  await pagina.getByRole('region', { name: 'Onderwerp g' }).or(alert).first().waitFor();
  if (await geweigerd.isVisible()) return 'geweigerd';
  if (await alert.first().isVisible())
    throw new Error(`Het verslag is niet te openen: ${await alert.first().innerText()}`);
  return pagina;
}

/**
 * Vult de genoemde onderwerpen in en maakt de andere leeg, en slaat op: hetzelfde als de API-driver, waar `PUT` het
 * hele concept vervangt. Dezelfde tekst en herkomst als de API-driver. De melding heet bij haar ID van de API.
 */
export const vulVerslagIn: Handeling<'vulVerslagIn'> = async (ingelogd, melding, letters) => {
  const pagina = await openVerslag(ingelogd, melding);
  if (pagina === 'geweigerd') throw new Error('Het verslag is niet te zien: niet gevonden of niet toegewezen');

  for (const letter of LETTERS) {
    const ingevuld = letters.includes(letter);
    const onderwerp = pagina.getByRole('region', { name: `Onderwerp ${letter}` });
    await onderwerp
      .getByRole('textbox', { name: `Inhoud onderwerp ${letter}` })
      .fill(ingevuld ? `Synthetisch: de uitkomst van het onderzoek voor onderwerp ${letter}.` : '');
    await onderwerp.getByRole('checkbox', { name: `Niet van toepassing onderwerp ${letter}` }).uncheck();
    await onderwerp.getByRole('textbox', { name: `Herkomst onderwerp ${letter}` }).fill(ingevuld ? 'gesprek' : '');
  }
  await pagina.getByRole('button', { name: 'Opslaan' }).click();
  const geweigerd = pagina.getByRole('alert');
  const opgeslagen = pagina.getByRole('status').getByText('Het concept is opgeslagen.');
  await opgeslagen.or(geweigerd).first().waitFor();
  // De tekst van een weigering is van het scherm en noemt geen inhoud van het verslag.
  if (!(await opgeslagen.isVisible())) throw new Error(`Opslaan is niet gelukt: ${await geweigerd.innerText()}`);
};

/**
 * Deelt het opgeslagen verslag met de inwoner: de knop, dan de bevestiging. Het ID van het verslag en het tijdstip
 * staan niet op het scherm; de stap zoekt er de auditregel mee. De driver leest ze uit het antwoord van de API ([P] in
 * het plan, "Het ID van het verslag en het tijdstip"). Een weigering leest hij van het scherm: de fout aan het veld van
 * elk leeg onderwerp, of de zin over de instemming.
 */
export const verstrekVerslag: Handeling<'verstrekVerslag'> = async (ingelogd, melding) => {
  const pagina = await openVerslag(ingelogd, melding);
  if (pagina === 'geweigerd') return { geweigerd: 'geen toegang' };
  const delen = pagina.getByRole('button', { name: 'Delen met de inwoner' });
  if (!(await delen.isVisible())) throw new Error('Het verslag is al gedeeld: het scherm biedt geen knop om te delen');

  await delen.click();
  const verstrekken = `/api/meldingen/${encodeURIComponent(melding)}/verslag/verstrekken`;
  const [antwoord] = await Promise.all([
    pagina.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === verstrekken),
    pagina.getByRole('button', { name: 'Ja, delen' }).click(),
  ]);

  const gedeeld = pagina.getByRole('status').getByText(/^Het verslag is gedeeld met de inwoner/);
  const alGedeeld = pagina.getByRole('status').getByText(/^Het verslag was al gedeeld met de inwoner/);
  const geweigerd = pagina.getByRole('alert');
  await gedeeld.or(alGedeeld).or(geweigerd).first().waitFor();
  if (await gedeeld.isVisible()) return gelukt(await antwoord.json());
  // Al gedeeld kent de DSL niet als uitkomst; de API-driver faalt dan ook (409).
  if (await alGedeeld.isVisible()) throw new Error('Het verslag was al gedeeld met de inwoner');
  return weigering(pagina, geweigerd);
};

/** Het ID van het verslag en het tijdstip uit het antwoord van de API; het ID legt de driver vast voor de audit. */
function gelukt(lichaam: unknown): UitkomstVerstrekken {
  const { verslag, verstrektOp } = (lichaam ?? {}) as { verslag?: unknown; verstrektOp?: unknown };
  if (typeof verslag !== 'string' || typeof verstrektOp !== 'string') {
    throw new Error('Gedeeld, maar het antwoord van de API heeft geen verslag en tijdstip');
  }
  legIdVast(verslag);
  return { verslag, verstrektOp };
}

/** Waarom delen werd geweigerd, zoals het scherm het zegt. */
async function weigering(pagina: Page, melding: ReturnType<Page['getByRole']>): Promise<UitkomstVerstrekken> {
  const tekst = await melding.innerText();
  if (tekst.includes('niet ingestemd met berichten via het portaal')) return { geweigerd: 'geen instemming' };
  if (tekst.includes('niet gevonden of niet (meer) aan jou toegewezen')) return { geweigerd: 'geen toegang' };
  const leeg: string[] = [];
  for (const letter of LETTERS) {
    const onderwerp = pagina.getByRole('region', { name: `Onderwerp ${letter}` });
    if (await onderwerp.getByText(LEEG).isVisible()) leeg.push(letter);
  }
  if (leeg.length > 0) return { geweigerd: 'leeg onderwerp', leeg };
  // De tekst is van het scherm en noemt geen inhoud van het verslag.
  throw new Error(`Delen is niet gelukt: ${tekst}`);
}

// Een correctieverzoek afhandelen (R-017; stap 4). Het scherm zet elk verzoek in een eigen blok met als ID het anker
// waar de taak op de zaak naar linkt (`/meldingen/:id/verslag#correctieverzoek-<id>`). Dat anker is het adres van het
// verzoek, geen test-id: het ID van een verzoek staat nergens als tekst op het scherm, en de driver heeft het uit
// `vraagCorrectie`. Binnen het blok zoekt de driver op rol en naam. Hij laadt het verslag zonder anker: met alleen een
// ander anker laadt de browser de pagina niet opnieuw.

/** Dezelfde aanpassing als de API-driver: onderwerp a, aangepast na de correctie. */
const AANGEPAST = 'Synthetisch: de uitkomst van het onderzoek voor onderwerp a, aangepast na de correctie.';

/**
 * Het blok van het verzoek op het verslagscherm, en of het nog open is (de dt/dd "Status" in het blok). Staat het blok
 * er niet, dan faalt de driver: een verzoek dat van het scherm verdwijnt, is geen weigering (review #251, K1).
 */
async function verzoekOp(pagina: Page, correctie: string): Promise<{ blok: Locator; open: boolean }> {
  const blok = pagina.locator(`section[id="${correctieverzoekAnker(correctie).replaceAll('"', '\\"')}"]`);
  if ((await blok.count()) !== 1) throw new Error('Het correctieverzoek staat niet op het verslagscherm');
  const status = blok
    .getByRole('term')
    .filter({ hasText: /^Status$/ })
    .locator('xpath=following-sibling::dd[1]');
  return { blok, open: (await status.innerText()).trim() === 'open' };
}

/**
 * Verwerkt het verzoek: onderwerp a aangepast, dan "Verwerken in een nieuwe versie" en de bevestiging. Is het verzoek al
 * afgehandeld (de status is niet meer open), dan `geweigerd` ([P] in het plan, scenario 8); de 409 van de API toetst de
 * API-run. Is het open maar zonder knop, dan faalt de driver.
 */
export const verwerkCorrectie: Handeling<'verwerkCorrectie'> = async (ingelogd, melding, correctie) => {
  const pagina = await openVerslag(ingelogd, melding);
  if (pagina === 'geweigerd') return 'geweigerd';
  const { blok: verzoek, open } = await verzoekOp(pagina, correctie);
  if (!open) return 'geweigerd';
  const knop = verzoek.getByRole('button', { name: 'Verwerken in een nieuwe versie' });

  await pagina
    .getByRole('region', { name: 'Onderwerp a' })
    .getByRole('textbox', { name: 'Inhoud onderwerp a' })
    .fill(AANGEPAST);
  await knop.click();
  await verzoek.getByRole('button', { name: 'Ja, verwerken' }).click();
  return afgehandeld(pagina, verzoek);
};

/** Neemt het verzoek niet over, met de uitleg; al afgehandeld is `geweigerd`, zoals bij verwerken. */
export const neemCorrectieNietOver: Handeling<'neemCorrectieNietOver'> = async (
  ingelogd,
  melding,
  correctie,
  uitleg,
) => {
  const pagina = await openVerslag(ingelogd, melding);
  if (pagina === 'geweigerd') return 'geweigerd';
  const { blok: verzoek, open } = await verzoekOp(pagina, correctie);
  if (!open) return 'geweigerd';

  await verzoek.getByRole('button', { name: 'Niet overnemen', exact: true }).click();
  await verzoek.getByRole('textbox', { name: 'Uitleg aan de inwoner' }).fill(uitleg);
  await verzoek.getByRole('button', { name: 'Niet overnemen, met deze uitleg' }).click();
  return afgehandeld(pagina, verzoek);
};

/**
 * Wat het scherm na het afhandelen zegt. Gelukt staat in het live-gebied, ook na geen duidelijk antwoord als het
 * opnieuw opgehaalde verslag het verzoek afgehandeld toont; al afgehandeld (409) staat er ook, en dat is een weigering,
 * zoals bij de API-driver. Niet gevonden, een invoerfout en een te groot verzoek (404, 422, 400, 413) zijn een weigering
 * in een alert, of bij de uitleg een fout aan het veld. Al het andere (even bezet, een verlopen sessie, niet zeker, een
 * serverfout) laat de driver hardop falen.
 */
async function afgehandeld(pagina: Page, verzoek: Locator): Promise<UitkomstAfhandelen> {
  const status = pagina.getByRole('status');
  const gelukt = status.getByText(
    /^(Het correctieverzoek is (verwerkt|niet overgenomen)|Er kwam geen duidelijk antwoord, maar het correctieverzoek is afgehandeld)/,
  );
  const alAfgehandeld = status.getByText(/^Dit correctieverzoek was al afgehandeld/);
  const alert = pagina.getByRole('alert');
  const uitlegFout = verzoek.getByText(/^Schrijf een uitleg voor de inwoner/);
  await gelukt.or(alAfgehandeld).or(alert).or(uitlegFout).first().waitFor();
  if (await gelukt.isVisible()) return 'afgehandeld';
  if ((await alAfgehandeld.isVisible()) || (await uitlegFout.isVisible())) return 'geweigerd';
  // De tekst is van het scherm en noemt geen inhoud van het verslag of het verzoek.
  const tekst = await alert.first().innerText();
  if (/^Het correctieverzoek is niet (verwerkt|afgehandeld):/.test(tekst)) return 'geweigerd';
  throw new Error(`Een correctie afhandelen is niet gelukt: ${tekst}`);
}

// De reactie van de inwoner in de werkplek (R-015, ADR-0029): de tabel "Versies van het verslag" in het blok "Met de
// inwoner", nieuwste versie bovenaan, met in de laatste kolom de laatste reactie op die versie in woorden
// (VerslagCorrecties.tsx).
const OVER_HET_VERSLAG = { 'Het verslag klopt': 'klopt', 'Het verslag klopt niet': 'klopt niet' } as const;
const OVER_DE_OPLOSSING = {
  'eens met de oplossing': 'eens',
  'niet eens met de oplossing': 'niet eens',
  'oplossing niet opgegeven': 'niet opgegeven',
} as const;
const OVER_DE_AANVRAAG = {
  'wil een aanvraag doen': 'wil aanvragen',
  'ziet af van een aanvraag': 'ziet af',
  'aanvraag niet opgegeven': 'niet opgegeven',
} as const;
const lees = <T extends Record<string, string>>(woorden: T, tekst: string | undefined): T[keyof T] => {
  const antwoord = tekst === undefined ? undefined : woorden[tekst];
  if (antwoord === undefined) throw new Error(`Een onbekend deel van de reactie: ${tekst}`);
  return antwoord as T[keyof T];
};

export const reactieOpDeNieuwsteVersie: Handeling<'reactieOpDeNieuwsteVersie'> = async (ingelogd, melding) => {
  const pagina = await openVerslag(ingelogd, melding);
  if (pagina === 'geweigerd') throw new Error(`Het verslag bij ${melding} is niet te openen`);
  const tabel = pagina
    .getByRole('region', { name: 'Met de inwoner' })
    .getByRole('table', { name: 'Versies van het verslag' });
  // Een rij met vier cellen is een versie; de bovenste is de nieuwste.
  const nieuwste = tabel
    .getByRole('row')
    .filter({ has: pagina.getByRole('cell').nth(3) })
    .first();
  const tekst = (await nieuwste.getByRole('cell').nth(3).innerText()).trim();
  if (tekst === 'Nog geen reactie.') return null;
  // "Het verslag klopt; eens met de oplossing; wil een aanvraag doen. Op <tijdstip>."
  const [verslag, oplossing, aanvraag] = tekst.replace(/\. Op .*$/, '').split('; ');
  return {
    verslag: lees(OVER_HET_VERSLAG, verslag),
    oplossing: lees(OVER_DE_OPLOSSING, oplossing),
    aanvraag: lees(OVER_DE_AANVRAAG, aanvraag),
  } satisfies ReactieOpHetVerslag;
};

/**
 * Wat er veranderde in een versie (R-017, #273): het uitklapblok "Wat veranderde in versie N" onder "Met de inwoner"
 * (VerslagVerschillen.tsx). Per veranderd onderwerp een kop "Onderwerp x: veranderd" met "Was" en "Werd"; de andere in
 * één zin "Onderwerp b, c en d: ongewijzigd.". Geen blok voor deze versie (versie 1): het scherm biedt het niet aan.
 */
export const verschillenIn: Handeling<'verschillenIn'> = async (ingelogd, melding, versie) => {
  const pagina = await openVerslag(ingelogd, melding);
  if (pagina === 'geweigerd') return 'geweigerd';
  const blok = pagina
    .getByRole('region', { name: 'Met de inwoner' })
    .locator('details')
    .filter({ has: pagina.getByText(new RegExp(`^Wat veranderde in versie ${versie}\\b`)) });
  if ((await blok.count()) === 0) throw new Error(`De werkplek biedt geen verschillen voor versie ${versie} aan`);
  await blok.locator('summary').click();
  const kop = blok.getByRole('heading', { level: 3, name: /^Onderwerp [a-g]: veranderd$/ });
  const ongewijzigd = blok.getByRole('paragraph').filter({ hasText: /^Onderwerp .*: ongewijzigd\.$/ });
  const fout = blok.getByRole('alert');
  await kop.or(ongewijzigd).or(fout).first().waitFor();
  if (await fout.first().isVisible()) {
    const tekst = await fout.first().innerText();
    if (tekst.includes('niet gevonden')) return 'geweigerd';
    throw new Error(`De verschillen konden niet worden opgehaald: ${tekst}`);
  }

  const verschillen = new Map<string, VerschilInEenOnderwerp>();
  for (const k of await kop.all()) {
    const letter = /^Onderwerp ([a-g]):/.exec((await k.innerText()).trim())?.[1];
    if (!letter) throw new Error('Een kop zonder onderwerp');
    // De lijst met "Was" en "Werd" volgt direct op de kop; zonder herkomst is alleen de inhoud.
    const lijst = k.locator('xpath=following-sibling::dl[1]');
    const inhoud = async (term: string) =>
      (await lijst.locator(`xpath=dt[starts-with(normalize-space(.), "${term}")]/following-sibling::dd[1]`).innerText())
        .split('\nHerkomst:')[0]
        ?.trim() ?? null;
    verschillen.set(letter, { letter, veranderd: true, vorige: await inhoud('Was'), nieuwe: await inhoud('Werd') });
  }
  if ((await ongewijzigd.count()) > 0) {
    const zin = (await ongewijzigd.innerText()).replace(/: ongewijzigd\.$/, '');
    for (const letter of zin.match(/\b[a-g]\b/g) ?? []) {
      verschillen.set(letter, { letter, veranderd: false, vorige: null, nieuwe: null });
    }
  }
  return LETTERS.flatMap((l) => {
    const v = verschillen.get(l);
    return v ? [v] : [];
  });
};
