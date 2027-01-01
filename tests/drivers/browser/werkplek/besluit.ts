import type { Locator, Page } from 'playwright';
import type { UitkomstBesluit } from '../../../dsl/poorten.ts';
import { dagInNederland, idUitSpecificatie, isVanDitScenario, legIdVast } from '../../context.ts';
import { kalenderdatum } from '../datum.ts';
import { type Handeling, idsBijNummers, type IngelogdePagina, werkplek } from './browser.ts';

// De aanvraag en het besluit in de werkplek (R-025, R-028 tot en met R-030; ADR-0037): Besluit voorbereiden van de
// consulent (`/meldingen/:id/besluit`, W6) en Besluiten van de toetser en de besluitvormer (`/besluiten` en
// `/besluiten/:aanvraag`, PL6). De schermen worden rechtstreeks op hun adres geopend. Een weigering leest de driver uit
// de zin op het scherm, terug naar de vaste reden van de API.

/** De waarde naast een begrip in een gegevenslijst. */
const waardeBij = (binnen: Page | Locator, begrip: string): Locator =>
  binnen
    .getByRole('term')
    .filter({ hasText: new RegExp(`^${begrip}$`) })
    .locator('xpath=following-sibling::dd[1]');

/** De delen zoals het scherm ze noemt (`Beschikkingdelen.tsx`), terug naar de waarde van de API. */
const DEEL: Readonly<Record<string, string>> = {
  'de motivering': 'motivering',
  'de ingangsdatum': 'ingangsdatum',
  'de einddatum': 'einddatum',
  'de omvang (volume, eenheid en frequentie)': 'omvang',
  'de grond van de afwijzing': 'gronden',
};

/** De stand zoals Besluiten haar noemt, terug naar de waarde van de API. */
const STAND: Readonly<Record<string, string>> = {
  'wacht op de toets': 'wacht op toets',
  'wacht op vaststellen': 'wacht op vaststellen',
};

/** Een toekenning met elk verplicht deel (R-028); synthetisch, met vaste datums, zoals in de API-driver. */
const TOEKENNING = {
  ingangsdatum: '2027-01-04',
  einddatum: '2027-12-31',
  volume: '3',
  eenheid: 'uur',
  frequentie: 'per week',
};

/** Opent Besluit voorbereiden en wacht tot het formulier, de aanvraag of een fout er staat. */
async function openVoorbereiden(ingelogd: IngelogdePagina, melding: string): Promise<Page> {
  const pagina = await ingelogd();
  await pagina.goto(werkplek(`/meldingen/${encodeURIComponent(melding)}/besluit`));
  await pagina
    .getByRole('region', { name: 'Aanvraag registreren' })
    .or(pagina.getByRole('region', { name: 'Stand' }))
    .or(pagina.getByRole('alert'))
    .first()
    .waitFor();
  return pagina;
}

export const registreerAanvraag: Handeling<'registreerAanvraag'> = async (
  ingelogd,
  melding,
  voorziening,
  ontvangen,
) => {
  const pagina = await openVoorbereiden(ingelogd, melding);
  const formulier = pagina.getByRole('region', { name: 'Aanvraag registreren' });
  if (!(await formulier.isVisible())) {
    // Geen formulier: er is al een aanvraag, of de melding is er voor deze consulent niet.
    const erIsEenAanvraag = await pagina.getByRole('region', { name: 'Stand' }).isVisible();
    return { geweigerd: erIsEenAanvraag ? 'al aangevraagd' : 'niet gevonden' };
  }
  await formulier.getByRole('radio', { name: voorziening, exact: true }).check();
  await formulier.getByRole('radio', { name: 'Per post' }).check();
  await formulier.getByLabel('Dag van ontvangst').fill(dagInNederland(ontvangen === 'morgen' ? 1 : 0));
  // Het ID van de aanvraag staat niet op het scherm; de audittrail noemt de beschikking erbij. Uit het antwoord van de
  // BFF, zoals de driver van het portaal het ID van een nieuwe melding uit de link leest.
  const antwoord = pagina
    .waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname.endsWith('/aanvraag'))
    .catch(() => null);
  await formulier.getByRole('button', { name: 'Aanvraag registreren' }).click();
  const gelukt = pagina.getByRole('status').getByText(/De aanvraag is geregistreerd/);
  const fout = pagina.getByRole('alert').first();
  await gelukt.or(fout).first().waitFor();
  if (!(await gelukt.isVisible())) {
    const zin = await fout.innerText();
    if (zin.includes('ligt in de toekomst')) return { geweigerd: 'dag van ontvangst in de toekomst' };
    if (zin.includes('Een aanvraag kan nog niet')) return { geweigerd: 'aanvragen nog niet mogelijk' };
    if (zin.includes('niet gevonden')) return { geweigerd: 'niet gevonden' };
    throw new Error(`Aanvraag registreren: ${zin}`);
  }
  const geregistreerd = await antwoord;
  if (!geregistreerd || geregistreerd.status() !== 201) throw new Error('Aanvraag registreren: geen antwoord met 201');
  const { id } = (await geregistreerd.json()) as { id: string };
  // Het ID komt van de API: vastleggen, zodat de auditvragen de regels over de aanvraag vinden.
  legIdVast(id);
  const kaart = pagina.getByRole('region', { name: 'Aanvraag', exact: true });
  await kaart.waitFor();
  return {
    aanvraag: id,
    aanvraagdatum: kalenderdatum(await waardeBij(kaart, 'Aanvraagdatum').innerText()),
    uitersteDatum: kalenderdatum(await waardeBij(kaart, 'Uiterste beslisdatum').innerText()),
  };
};

export const bereidToekenningVoor: Handeling<'bereidToekenningVoor'> = async (ingelogd, melding, motivering) => {
  const pagina = await openVoorbereiden(ingelogd, melding);
  const formulier = pagina.getByRole('region', { name: 'Wat je invult' });
  await formulier.waitFor();
  // Het scherm kiest geen uitkomst vooraf (R-088).
  await formulier.getByRole('radio', { name: 'Toekennen' }).check();
  await formulier.getByLabel('Motivering').fill(motivering ?? '');
  await formulier.getByLabel('Ingangsdatum').fill(TOEKENNING.ingangsdatum);
  await formulier.getByLabel('Einddatum').fill(TOEKENNING.einddatum);
  await formulier.getByLabel('Omvang: volume').fill(TOEKENNING.volume);
  // Keuzelijsten met de lijsten van de standaard (R-031).
  await formulier.getByLabel('Omvang: eenheid').selectOption(TOEKENNING.eenheid);
  await formulier.getByLabel('Omvang: frequentie').selectOption(TOEKENNING.frequentie);
  await slaConceptOp(pagina, formulier);
};

async function slaConceptOp(pagina: Page, formulier: Locator): Promise<void> {
  await formulier.getByRole('button', { name: 'Concept opslaan' }).click();
  await gelukt(pagina, 'Het concept is opgeslagen.', 'Het concept opslaan');
}

/** Wacht op de zin dat iets is gelukt en geeft hem terug; staat er een fout, dan is dat de fout van de stap. */
async function gelukt(pagina: Page, zin: string | RegExp, wat: string): Promise<string> {
  const melding = pagina.getByRole('status').getByText(zin);
  const fout = pagina.getByRole('alert').first();
  await melding.or(fout).first().waitFor();
  if (!(await melding.isVisible())) throw new Error(`${wat}: ${await fout.innerText()}`);
  return melding.innerText();
}

export const bereidAfwijzingVoor: Handeling<'bereidAfwijzingVoor'> = async (ingelogd, melding, afwijzing) => {
  const pagina = await openVoorbereiden(ingelogd, melding);
  const formulier = pagina.getByRole('region', { name: 'Wat je invult' });
  await formulier.waitFor();
  await formulier.getByRole('radio', { name: 'Afwijzen' }).check();
  if (afwijzing.metGrond)
    await formulier.getByRole('checkbox', { name: 'De inwoner kan het zelf of met anderen oplossen' }).check();
  await formulier
    .getByRole('radio', { name: afwijzing.steuntOpAfwijkendeGegevens ? 'Ja' : 'Nee', exact: true })
    .check();
  await formulier.getByLabel('Motivering').fill(afwijzing.motivering);
  await slaConceptOp(pagina, formulier);
};

export const vraagReactie: Handeling<'vraagReactie'> = async (ingelogd, melding, { afwijking, uiterlijk }) => {
  const pagina = await openVoorbereiden(ingelogd, melding);
  await pagina.getByLabel('Welke gegevens wijken af?').fill(afwijking);
  await pagina.getByLabel('Laatste dag om te reageren').fill(uiterlijk);
  await pagina.getByRole('button', { name: 'Om een reactie vragen', exact: true }).click();
  await pagina.getByRole('button', { name: 'Ja, vraag om een reactie' }).click();
  await gelukt(pagina, /^De inwoner kan reageren tot en met/, 'Om een reactie vragen');
};

export const legReactieVast: Handeling<'legReactieVast'> = async (ingelogd, melding, dag, inhoud) => {
  const pagina = await openVoorbereiden(ingelogd, melding);
  const formulier = pagina.getByRole('form', { name: 'Reactie vastleggen' });
  await formulier.getByLabel('Dag waarop de inwoner reageerde').fill(dag);
  await formulier.getByRole('radio', { name: 'Per telefoon' }).check();
  await formulier.getByLabel('Wat zei de inwoner?').fill(inhoud);
  await formulier.getByRole('button', { name: 'Reactie vastleggen' }).click();
  await gelukt(pagina, /^De reactie van de inwoner is vastgelegd/, 'De reactie vastleggen');
};

export const legUitstelVast: Handeling<'legUitstelVast'> = async (ingelogd, melding, eersteDag, laatsteDag) => {
  const pagina = await openVoorbereiden(ingelogd, melding);
  await pagina.locator('summary', { hasText: 'Uitstel met instemming' }).click();
  const formulier = pagina.getByRole('form', { name: 'Uitstel vastleggen' });
  await formulier.getByLabel('Dag waarop de inwoner instemde').fill(eersteDag);
  await formulier.getByRole('radio', { name: 'Per e-mail' }).check();
  await formulier.getByLabel('Eerste dag van het uitstel').fill(eersteDag);
  await formulier.getByLabel('Laatste dag van het uitstel').fill(laatsteDag);
  await formulier.getByRole('button', { name: 'Uitstel vastleggen' }).click();
  await pagina.getByRole('button', { name: 'Ja, leg het uitstel vast' }).click();
  const zin = await gelukt(pagina, /^Het uitstel is vastgelegd/, 'Het uitstel vastleggen');
  const uiterlijk = /uiterlijk op (.+)\.$/.exec(zin)?.[1];
  if (uiterlijk === undefined) throw new Error(`Het uitstel vastleggen: geen nieuwe datum in "${zin}"`);
  return kalenderdatum(uiterlijk);
};

export const vraagAanvulling: Handeling<'vraagAanvulling'> = async (ingelogd, melding, { stukken, uiterlijk }) => {
  const pagina = await openVoorbereiden(ingelogd, melding);
  await pagina.locator('summary', { hasText: 'Om een aanvulling van de aanvraag vragen' }).click();
  await pagina.getByLabel('Wat ontbreekt er?').fill(stukken[0] ?? '');
  await pagina.getByLabel('Laatste dag om aan te vullen').fill(uiterlijk);
  await pagina.getByRole('button', { name: 'Om een aanvulling vragen', exact: true }).click();
  await pagina.getByRole('button', { name: 'Ja, vraag om een aanvulling' }).click();
  await gelukt(pagina, /^De inwoner kan de aanvraag aanvullen tot en met/, 'Om een aanvulling vragen');
};

export const legAanvullingVast: Handeling<'legAanvullingVast'> = async (ingelogd, melding, dag) => {
  const pagina = await openVoorbereiden(ingelogd, melding);
  const formulier = pagina.getByRole('form', { name: 'Aanvulling vastleggen' });
  await formulier.getByLabel('Dag waarop het binnenkwam').fill(dag);
  await formulier.getByRole('radio', { name: 'Per e-mail' }).check();
  await formulier.getByRole('button', { name: 'Aanvulling vastleggen' }).click();
  await pagina.getByRole('button', { name: 'Ja, leg dit vast' }).click();
  await gelukt(pagina, /De aanvraag is nu aangevuld/, 'De aanvulling vastleggen');
};

/** Zolang het niet past, biedt het scherm de keuze niet aan (R-090). */
export const bereidNietBehandelenVoor: Handeling<'bereidNietBehandelenVoor'> = async (
  ingelogd,
  melding,
  motivering,
) => {
  const pagina = await openVoorbereiden(ingelogd, melding);
  const formulier = pagina.getByRole('region', { name: 'Wat je invult' });
  await formulier.waitFor();
  const keuze = formulier.getByRole('radio', { name: 'Niet behandelen' });
  if ((await keuze.count()) === 0) return { geweigerd: 'niet behandelen past niet', ontbreekt: [] };
  await keuze.check();
  await formulier.getByLabel('Motivering').fill(motivering);
  await slaConceptOp(pagina, formulier);
  return { stand: 'concept' };
};

export const biedConceptAan: Handeling<'biedConceptAan'> = async (ingelogd, melding) => {
  const pagina = await openVoorbereiden(ingelogd, melding);
  const knop = pagina.getByRole('button', { name: /^Aanbieden (voor de toets|om vast te stellen)$/ });
  await knop.waitFor();
  await knop.click();
  const gelukt = pagina.getByRole('status').getByText(/^De conceptbeschikking is aangeboden/);
  const fout = pagina.getByRole('alert').first();
  await gelukt.or(fout).first().waitFor();
  if (await gelukt.isVisible()) return { stand: (await leesStand(pagina)).stand ?? '' };
  const zin = (await fout.innerText()).trim();
  const onvolledig = /^Aanbieden kan nog niet\. Nog niet ingevuld: (.+)\.$/.exec(zin);
  if (onvolledig) {
    const ontbreekt = (onvolledig[1] ?? '').split(', ').map((deel) => {
      const waarde = DEEL[deel];
      if (!waarde) throw new Error(`Een onbekend deel van de beschikking op het scherm: ${deel}`);
      return waarde;
    });
    return { geweigerd: 'onvolledig', ontbreekt };
  }
  if (zin.includes('Vraag de inwoner eerst om een reactie'))
    return { geweigerd: 'reactie nog niet gevraagd', ontbreekt: [] };
  if (zin.includes('de inwoner kan nog reageren')) return { geweigerd: 'reactie afwachten', ontbreekt: [] };
  if (zin === 'Deze versie is al aangeboden.') return { geweigerd: 'al aangeboden', ontbreekt: [] };
  if (zin.startsWith('Het concept is intussen veranderd')) return { geweigerd: 'concept veranderd', ontbreekt: [] };
  if (zin.startsWith('Er is een nieuwe versie van het verslag'))
    return { geweigerd: 'verslag veranderd', ontbreekt: [] };
  throw new Error(`Aanbieden: ${zin}`);
};

/** De kaart Stand: de stand in woorden. Is het concept teruggestuurd, dan staat de reden in het blok Eerst nodig. */
async function leesStand(pagina: Page): Promise<{ stand: string | null; teruggestuurdMet: string | null }> {
  const kaart = pagina.getByRole('region', { name: 'Stand' });
  await kaart.waitFor();
  const zin = (await kaart.getByRole('paragraph').first().innerText()).trim();
  const stand = zin.startsWith('Er is nog geen concept')
    ? null
    : zin.startsWith('Concept (')
      ? 'concept'
      : zin.startsWith('Teruggestuurd')
        ? 'teruggestuurd'
        : zin.startsWith('Aanbieding vervallen')
          ? 'aanbieding vervallen'
          : zin.includes('wacht op de toets')
            ? 'wacht op toets'
            : zin.includes('wacht op vaststellen')
              ? 'wacht op vaststellen'
              : zin.includes('vastgesteld en bekendgemaakt')
                ? 'bekendgemaakt'
                : undefined;
  if (stand === undefined) throw new Error(`Een onbekende stand op Besluit voorbereiden: ${zin}`);
  if (stand !== 'teruggestuurd') return { stand, teruggestuurdMet: null };
  const punt = pagina
    .getByRole('region', { name: 'Eerst nodig' })
    .getByRole('listitem')
    .filter({ hasText: 'teruggestuurd na de toets.' });
  // Na de naam van het punt de reden, en daaronder wat de consulent doet.
  const reden = /teruggestuurd na de toets\.\s*([\s\S]+?)\s*Pas het concept aan/.exec(await punt.innerText());
  return { stand, teruggestuurdMet: reden?.[1] ?? null };
}

export const conceptbeschikking: Handeling<'conceptbeschikking'> = async (ingelogd, melding) => {
  const pagina = await openVoorbereiden(ingelogd, melding);
  if (!(await pagina.getByRole('region', { name: 'Stand' }).isVisible()))
    throw new Error(`Besluit voorbereiden bij ${melding} toont geen aanvraag`);
  return leesStand(pagina);
};

export const besluiten: Handeling<'besluiten'> = async (ingelogd) => {
  const pagina = await ingelogd();
  await pagina.goto(werkplek('/besluiten'));
  const tabel = pagina.getByRole('table', { name: /^Besluiten/ });
  const leeg = pagina.getByText('Er wacht nu geen conceptbeschikking op jou.');
  const fout = pagina.getByRole('alert').first();
  await tabel.or(leeg).or(fout).first().waitFor();
  if (await fout.isVisible()) throw new Error(`Besluiten: ${await fout.innerText()}`);
  if (await leeg.isVisible()) return [];
  // Alle cellen in één keer: de lijst toont ook zaken uit eerdere scenario's. De kolommen op hun kop.
  const koppen = (await tabel.getByRole('columnheader').allInnerTexts()).map((k) => k.trim());
  const cellen = (await tabel.getByRole('cell').allInnerTexts()).map((c) => c.trim());
  const kolom = (kop: string): number => {
    const index = koppen.indexOf(kop);
    if (index < 0) throw new Error(`Besluiten heeft geen kolom ${kop}`);
    return index;
  };
  const [zaak, datum, stand] = [kolom('Zaak'), kolom('Uiterste beslisdatum'), kolom('Stand')];
  const ids = await idsBijNummers(
    pagina,
    cellen.filter((_, i) => i % koppen.length === zaak),
  );
  const lijst = [];
  for (let start = 0; start < cellen.length; start += koppen.length) {
    const rij = cellen.slice(start, start + koppen.length);
    const melding = ids.get(rij[zaak] ?? '') ?? '';
    if (!isVanDitScenario(melding)) continue;
    const waarde = STAND[rij[stand] ?? ''];
    if (!waarde) throw new Error(`Een onbekende stand in Besluiten: ${rij[stand]}`);
    lijst.push({ melding: idUitSpecificatie(melding), uitersteDatum: kalenderdatum(rij[datum] ?? ''), stand: waarde });
  }
  return lijst;
};

/** Opent één besluit; geeft null als het er voor deze medewerker niet is. */
async function openBesluit(ingelogd: IngelogdePagina, aanvraag: string): Promise<Page | null> {
  const pagina = await ingelogd();
  await pagina.goto(werkplek(`/besluiten/${encodeURIComponent(aanvraag)}`));
  const kaart = pagina.getByRole('region', { name: 'Aanvraag', exact: true });
  await kaart.or(pagina.getByRole('alert')).first().waitFor();
  return (await kaart.isVisible()) ? pagina : null;
}

export const bekijkBesluit: Handeling<'bekijkBesluit'> = async (ingelogd, aanvraag) => {
  const pagina = await openBesluit(ingelogd, aanvraag);
  if (pagina === null) return 'geweigerd';
  const kaart = pagina.getByRole('region', { name: 'Aanvraag', exact: true });
  const verslag = await pagina.getByRole('region', { name: 'Verslag van het onderzoek' }).innerText();
  const versie = /Versie (\d+), verstrekt op/.exec(verslag)?.[1];
  // De motivering is de laatste alinea van wat de consulent invulde.
  const alineas = await pagina
    .getByRole('region', { name: 'Wat de consulent invulde' })
    .getByRole('paragraph')
    .allInnerTexts();
  const motivering = (alineas.at(-1) ?? '').trim();
  return {
    voorziening: (await waardeBij(kaart, 'Voorziening').innerText()).trim(),
    aanvraagdatum: kalenderdatum(await waardeBij(kaart, 'Aanvraagdatum').innerText()),
    verslagversie: versie === undefined ? null : Number(versie),
    motivering: motivering === 'Niet ingevuld.' ? null : motivering,
    tekst: (await pagina.getByRole('main').getByRole('region').allInnerTexts()).join('\n'),
  };
};

const NIET_GEVONDEN: UitkomstBesluit = { geweigerd: 'niet gevonden', ontbreekt: [] };

/** Een weigering van de toets of van vaststellen: de zin op het scherm, terug naar de vaste reden van de API. */
function redenUit(zin: string, wat: string): UitkomstBesluit {
  const redenen: readonly (readonly [string, string])[] = [
    ['Je hebt deze beschikking zelf voorbereid', 'eigen zaak'],
    ['Alleen wie de rol', 'geen rol'],
    ['nog niet goedgekeurd bij de toets', 'toets ontbreekt'],
    ['Het concept is intussen veranderd', 'concept veranderd'],
    ['Er is een nieuwe versie van het verslag', 'verslag veranderd'],
    ['is al vastgesteld en bekendgemaakt', 'al bekendgemaakt'],
    ['wacht hier niet meer op', 'niet in deze stand'],
  ];
  const reden = redenen.find(([deel]) => zin.includes(deel))?.[1];
  if (!reden) throw new Error(`${wat}: ${zin}`);
  return { geweigerd: reden, ontbreekt: [] };
}

export const keurGoed: Handeling<'keurGoed'> = async (ingelogd, aanvraag) => {
  const pagina = await openBesluit(ingelogd, aanvraag);
  if (pagina === null) return NIET_GEVONDEN;
  const knop = pagina.getByRole('button', { name: 'Goedkeuren' });
  // Zonder knop valt er voor deze medewerker niets te toetsen; die weigeringen toetst de API-driver.
  if (!(await knop.isVisible())) throw new Error('Besluiten toont geen knop Goedkeuren');
  await knop.click();
  const gelukt = pagina.getByRole('status').getByText(/^De conceptbeschikking is goedgekeurd/);
  const fout = pagina.getByRole('region', { name: 'Toetsen' }).getByRole('alert').first();
  await gelukt.or(fout).first().waitFor();
  if (await gelukt.isVisible()) return { stand: 'wacht op vaststellen' };
  return redenUit(await fout.innerText(), 'Goedkeuren');
};

export const stuurTerug: Handeling<'stuurTerug'> = async (ingelogd, aanvraag, reden) => {
  const pagina = await openBesluit(ingelogd, aanvraag);
  if (pagina === null) return NIET_GEVONDEN;
  const knop = pagina.getByRole('button', { name: 'Terugsturen', exact: true });
  if (!(await knop.isVisible())) throw new Error('Besluiten toont geen knop Terugsturen');
  await knop.click();
  const veld = pagina.getByRole('textbox', { name: /^Reden van het terugsturen/ });
  await veld.waitFor();
  if (reden !== null) await veld.fill(reden);
  await pagina.getByRole('button', { name: 'Terugsturen naar de consulent' }).click();
  const gelukt = pagina.getByRole('status').getByText(/^De conceptbeschikking is teruggestuurd/);
  // Zonder reden toont het scherm de fout bij het veld en vraagt het de API niets.
  const zonderReden = pagina.getByText(/^Vul een reden in/);
  const fout = pagina.getByRole('region', { name: 'Toetsen' }).getByRole('alert').first();
  await gelukt.or(zonderReden).or(fout).first().waitFor();
  if (await gelukt.isVisible()) return { stand: 'teruggestuurd' };
  if (await zonderReden.first().isVisible()) return { geweigerd: 'reden ontbreekt', ontbreekt: [] };
  return redenUit(await fout.innerText(), 'Terugsturen');
};

export const stelVast: Handeling<'stelVast'> = async (ingelogd, aanvraag) => {
  const pagina = await openBesluit(ingelogd, aanvraag);
  return pagina === null ? NIET_GEVONDEN : stelVastOp(pagina);
};

export const openOmVastTeStellen: Handeling<'openOmVastTeStellen'> = async (ingelogd, aanvraag) => {
  const pagina = await openBesluit(ingelogd, aanvraag);
  if (pagina === null) throw new Error('Besluiten toont deze beschikking niet');
};

/** De pagina van deze medewerker staat nog op het besluit; opnieuw openen zou de nieuwe versie tonen. */
export const stelVastVanafHetOpenScherm: Handeling<'stelVastVanafHetOpenScherm'> = async (ingelogd, aanvraag) => {
  const pagina = await ingelogd();
  if (new URL(pagina.url()).pathname !== `/besluiten/${encodeURIComponent(aanvraag)}`)
    throw new Error('Het scherm met de beschikking staat niet meer open');
  return stelVastOp(pagina);
};

async function stelVastOp(pagina: Page): Promise<UitkomstBesluit> {
  // De knop zegt of de beschikking meteen is bekendgemaakt, of nog per post naar de inwoner gaat.
  const kaart = pagina.getByRole('region', { name: /^Vaststellen( en bekendmaken)?$/ });
  const knop = kaart.getByRole('button', { name: /^Vaststellen( en bekendmaken)?$/ });
  // Zonder knop (vóór de toets, of zonder de rol) valt er niets vast te stellen; die weigeringen toetst de API-driver.
  if (!(await knop.isVisible())) throw new Error('Besluiten toont geen knop om vast te stellen');
  await knop.click();
  await kaart.getByRole('button', { name: /^Ja, vaststellen/ }).click();
  const bekendgemaakt = pagina.getByRole('region', { name: 'Bekendgemaakt', exact: true });
  const vastgesteld = pagina.getByRole('region', { name: 'Vastgesteld', exact: true });
  const fout = kaart.getByRole('alert').first();
  await bekendgemaakt.or(vastgesteld).or(fout).first().waitFor();
  if (await bekendgemaakt.isVisible()) return { stand: 'bekendgemaakt' };
  if (await vastgesteld.isVisible()) return { stand: 'vastgesteld, nog te versturen' };
  return redenUit(await fout.innerText(), 'Vaststellen');
}

export const verstuurBeschikkingPerPost: Handeling<'verstuurBeschikkingPerPost'> = async (ingelogd, melding, dag) => {
  const pagina = await openVoorbereiden(ingelogd, melding);
  await pagina.getByRole('button', { name: 'Brief openen' }).click();
  const brief = pagina.getByRole('article', { name: 'Besluit op uw aanvraag' });
  await brief.waitFor();
  const tekst = await brief.innerText();
  await pagina.getByLabel('Dag waarop de brief is verstuurd').fill(dag);
  await pagina.getByRole('button', { name: 'Verzending vastleggen' }).click();
  await pagina.getByRole('button', { name: 'Ja, de beschikking is verstuurd' }).click();
  await pagina
    .getByRole('status')
    .getByText(/^Vastgelegd: de beschikking is verstuurd op/)
    .waitFor();
  return tekst;
};

export const trekAanvraagIn: Handeling<'trekAanvraagIn'> = async (ingelogd, melding, dag) => {
  const pagina = await openVoorbereiden(ingelogd, melding);
  await pagina.locator('summary', { hasText: 'Aanvraag intrekken' }).click();
  await pagina.getByLabel('Dag waarop de inwoner dit liet weten').fill(dag);
  await pagina.getByRole('radio', { name: 'Per telefoon' }).check();
  await pagina.getByRole('button', { name: 'Intrekken vastleggen' }).click();
  await pagina.getByRole('button', { name: 'Ja, de aanvraag is ingetrokken' }).click();
  await pagina
    .getByRole('status')
    .getByText(/^Vastgelegd: de aanvraag is ingetrokken op/)
    .waitFor();
};
