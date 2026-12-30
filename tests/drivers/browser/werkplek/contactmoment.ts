import type { Locator, Page } from 'playwright';
import type { Contactkanaal } from '../../../dsl/poorten.ts';
import { bsnBij } from '../../bsn.ts';
import { legIdVast } from '../../context.ts';
import { kalenderdatum } from '../datum.ts';
import { type Handeling, idsBijNummers, werkplek } from './browser.ts';

// Het contactmoment (R-019; W8, plan-werkplek-contactmoment.md), op `/contactmoment`: vastleggen, en daarna in
// hetzelfde scherm registreren als melding. Het ID van het contactmoment en het tijdstip staan niet op het scherm
// (CM12); de stappen zoeken er de auditregel mee. De driver leest ze uit het antwoord van de API, zoals bij het
// verstrekken van het verslag. Wat de consulent ziet (kanaal, onderwerp, of het aan een inwoner hangt, de melding en
// haar meldingsdatum), leest hij van het scherm.
//
// Het BSN vult de driver alleen in het veld in. Het komt in geen foutmelding van de driver (CM5): elke fout hier noemt
// alleen een vaste zin van het scherm.

const KANAAL_OP_HET_SCHERM: Readonly<Record<Contactkanaal, string>> = {
  telefoon: 'Telefoon',
  balie: 'Balie',
  'e-mail': 'E-mail',
};
/** Het kanaal en het onderwerp zoals het scherm ze noemt, terug naar de waarde van de API. */
const KANAAL: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(KANAAL_OP_HET_SCHERM).map(([kanaal, tekst]) => [tekst, kanaal]),
);
const ONDERWERP: Readonly<Record<string, string>> = { 'Algemene voorziening': 'algemene voorziening' };
const ONDERWERP_OP_HET_SCHERM = 'Algemene voorziening';

/** De vaste zinnen van het scherm bij een weigering (`ContactmomentScherm.tsx`). */
const ONBEKEND_BSN_OP_HET_SCHERM = 'leg het contactmoment dan vast zonder BSN';
const ALLEEN_EEN_CONSULENT = 'Alleen een consulent kan een contactmoment';
const KAN_GEEN_MELDING_WORDEN = [
  'Dit contactmoment is al een melding.',
  'Het contactmoment is niet gevonden.',
  'Dit contactmoment kan geen melding worden.',
];

/**
 * Het contactmoment dat in het scherm van deze pagina staat, met de knop om het te registreren. Het leeft alleen in de
 * toestand van het scherm: na een navigatie is het daar weg (CM12).
 */
const opHetScherm = new WeakMap<Page, string>();

/** Begint aan het formulier en gaat weg zonder vast te leggen; het tellen loopt pas als de werkplek weet dat het aan staat (R-087). */
export const beginAanEenContactmoment: Handeling<'beginAanEenContactmoment'> = async (ingelogd) => {
  const pagina = await ingelogd();
  const geteld = pagina.waitForResponse((r) => r.url().endsWith('/api/gebruik') && r.request().method() === 'POST');
  await pagina.goto(werkplek('/contactmoment'));
  await geteld;
  await pagina.getByRole('radio', { name: 'Telefoon' }).check();
  await pagina.goto(werkplek('/'));
};

/** De waarde naast een begrip in een gegevenslijst. */
const waardeBij = (binnen: Locator, begrip: string): Locator =>
  binnen
    .getByRole('term')
    .filter({ hasText: new RegExp(`^${begrip}$`) })
    .locator('xpath=following-sibling::dd[1]');

/**
 * Vult het formulier en legt vast. Zonder de rol consulent is het scherm er niet ("niet voor jouw rol"): de werkplek
 * biedt het vastleggen dan niet aan, en dat is `geweigerd`. Met een BSN dat de gemeente niet kent, weigert de API; het
 * scherm zegt dat met een vaste zin.
 */
export const legContactmomentVast: Handeling<'legContactmomentVast'> = async (ingelogd, contactmoment) => {
  const pagina = await ingelogd();
  opHetScherm.delete(pagina);
  await pagina.goto(werkplek('/contactmoment'));
  const kop = pagina.getByRole('heading', { level: 1, name: 'Contactmoment vastleggen' });
  await kop.or(pagina.getByText('Dit scherm is er niet voor jouw rol.')).first().waitFor();
  if (!(await kop.isVisible())) return 'geweigerd';

  await pagina
    .getByRole('group', { name: 'Kanaal' })
    .getByRole('radio', { name: KANAAL_OP_HET_SCHERM[contactmoment.kanaal], exact: true })
    .check();
  await pagina
    .getByRole('group', { name: 'Onderwerp' })
    .getByRole('radio', { name: ONDERWERP_OP_HET_SCHERM, exact: true })
    .check();
  const bsn = bsnBij(contactmoment.bij);
  const bsnVeld = pagina.getByRole('textbox', { name: /^BSN/ });
  if (bsn !== undefined) await bsnVeld.fill(bsn);

  const [antwoord] = await Promise.all([
    pagina.waitForResponse(
      (r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/contactmomenten',
    ),
    pagina.getByRole('button', { name: 'Contactmoment vastleggen' }).click(),
  ]);
  const bevestigd = pagina.getByRole('status').getByText('Het contactmoment is vastgelegd.');
  const alert = pagina.getByRole('alert');
  await bevestigd.or(alert).first().waitFor();
  if (!(await bevestigd.isVisible())) {
    const tekst = await alert.first().innerText();
    if (tekst.includes(ONBEKEND_BSN_OP_HET_SCHERM) || tekst.includes(ALLEEN_EEN_CONSULENT)) return 'geweigerd';
    // De tekst is een vaste zin van het scherm en noemt geen invoer.
    throw new Error(`Vastleggen is niet gelukt: ${tekst}`);
  }

  const { id, tijdstip } = ((await antwoord.json()) ?? {}) as { id?: unknown; tijdstip?: unknown };
  if (typeof id !== 'string' || typeof tijdstip !== 'string') {
    throw new Error('Vastgelegd, maar het antwoord van de API heeft geen ID en tijdstip');
  }
  const kaart = pagina.getByRole('region', { name: 'Vastgelegd' });
  const kanaal = KANAAL[(await waardeBij(kaart, 'Kanaal').innerText()).trim()];
  const onderwerp = ONDERWERP[(await waardeBij(kaart, 'Onderwerp').innerText()).trim()];
  const inwoner = (await waardeBij(kaart, 'Inwoner').innerText()).trim();
  if (!kanaal || !onderwerp) throw new Error('Het scherm noemt een onbekend kanaal of onderwerp');
  if (!inwoner.startsWith('Ja, aan een inwoner') && !inwoner.startsWith('Nee, anoniem')) {
    throw new Error(`Hangt het aan een inwoner? Onbekend: ${inwoner}`);
  }
  legIdVast(id);
  opHetScherm.set(pagina, id);
  return {
    contactmoment: id,
    kanaal,
    onderwerp,
    tijdstip,
    aanEenInwoner: inwoner.startsWith('Ja'),
    // Wie de inwoner is, staat nergens op het scherm, en het BSN is uit het veld zodra het antwoord er is (CM10).
    noemtWie:
      bsn !== undefined &&
      ((await pagina.locator('body').innerText()).includes(bsn) || (await bsnVeld.inputValue()).includes(bsn)),
  };
};

/**
 * Registreert het contactmoment dat in het scherm staat als melding: de knop op de kaart Vastgelegd. Staat dit
 * contactmoment daar niet (het is van een collega, of het scherm is verlaten), of is er geen knop (anoniem, of al
 * geregistreerd), dan biedt de werkplek het niet aan, en dat is `geweigerd`. De weigering van de API zelf toetst de
 * API-run (`ALLEEN_VIA_DE_API`).
 */
export const registreerAlsMelding: Handeling<'registreerAlsMelding'> = async (ingelogd, contactmoment) => {
  const pagina = await ingelogd();
  const knop = pagina
    .getByRole('region', { name: 'Vastgelegd' })
    .getByRole('button', { name: 'Registreren als melding' });
  if (opHetScherm.get(pagina) !== contactmoment || !(await knop.isVisible())) return 'geweigerd';

  await knop.click();
  const gelukt = pagina.getByRole('status').getByText('Het contactmoment is geregistreerd als melding.');
  const alert = pagina.getByRole('alert');
  await gelukt.or(alert).first().waitFor();
  if (!(await gelukt.isVisible())) {
    const tekst = await alert.first().innerText();
    if (KAN_GEEN_MELDING_WORDEN.some((zin) => tekst.includes(zin))) return 'geweigerd';
    // De tekst is een vaste zin van het scherm en noemt geen invoer.
    throw new Error(`Registreren als melding is niet gelukt: ${tekst}`);
  }

  const kaart = pagina.getByRole('region', { name: 'Geregistreerd als melding' });
  const nummer = (await waardeBij(kaart, 'Zaaknummer').innerText()).trim();
  const melding = (await idsBijNummers(pagina, [nummer])).get(nummer);
  if (melding === undefined) throw new Error('Geregistreerd, maar het scherm noemt geen zaaknummer van een melding');
  legIdVast(melding);
  return { melding, meldingsdatum: kalenderdatum(await waardeBij(kaart, 'Meldingsdatum').innerText()) };
};
