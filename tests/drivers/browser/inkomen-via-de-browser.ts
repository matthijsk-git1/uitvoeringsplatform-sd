import type { Page } from 'playwright';
import type {
  BijstandBevestigd,
  Bijstandskeuzes,
  Bijstandsstuk,
  GelezenBesluit,
  GevraagdeStukken,
} from '../../dsl/poorten-inkomen.ts';
import {
  BehandelBijstandViaDeApi,
  BESLUIT_VAN_DE_RAAD,
  INGEVULD,
  VraagBijstandInHetPortaalViaDeApi,
} from '../api/inkomen-via-de-api.ts';
import { gemeenteVan } from '../context.ts';
import { zaaknummerVan } from '../database/zaaknummers.ts';
import { kalenderdatum } from './datum.ts';
import { pad, sessieVan, waardeBij } from './sessie.ts';
import { logIn, logInInHetPortaal } from './werk-via-de-browser.ts';

// Browserdriver van Inkomen (ADR-0006): aanvragen, het besluit van de Raad toevoegen, en de eigen aanvraag en de berichten lezen in het portaal; om stukken
// vragen, een afwijzing aanbieden, een besluit vaststellen en akkoord geven op vernietigen in de werkplek. Wat een scenario alleen klaarzet (toewijzen, oppakken), gaat door de BFF heen met de sessie van de browser, zoals bij Jeugd.

const EIGEN_AANVRAAG = '/bijstand/aanvragen';
const datums = async (pagina: Page) => ({
  ontvangenOp: kalenderdatum(await waardeBij(pagina, 'Ontvangen op')),
  beslissingUiterlijk: kalenderdatum(await waardeBij(pagina, 'Beslissing uiterlijk op')),
});

export class VraagBijstandInHetPortaalViaDeBrowser extends VraagBijstandInHetPortaalViaDeApi {
  readonly #sessie: ReturnType<typeof sessieVan>;

  constructor(inwoner: string) {
    const sessie = sessieVan('PORTAAL_URL', (context) => logInInHetPortaal(context, inwoner));
    super(inwoner, sessie.verzoek);
    this.#sessie = sessie;
  }

  async #open(adres: string): Promise<Page> {
    const pagina = await this.#sessie.pagina();
    await pagina.goto(this.#sessie.url(adres));
    return pagina;
  }

  async #aanvraag(aanvraag: string): Promise<Page> {
    const pagina = await this.#open(pad(EIGEN_AANVRAAG, aanvraag));
    await pagina.getByRole('heading', { level: 1, name: /^(Bijzondere bijstand|Aanvraag niet gevonden)$/ }).waitFor();
    return pagina;
  }

  override async vraagAan({ metPartner, berichtenViaHetPortaal }: Bijstandskeuzes): Promise<BijstandBevestigd> {
    const pagina = await this.#open(EIGEN_AANVRAAG);
    await pagina.getByRole('radio', { name: metPartner ? 'Met mijn partner' : 'Ik woon alleen' }).check();
    await pagina.getByRole('textbox', { name: /^Wat was uw inkomen in / }).fill(INGEVULD.maandinkomen);
    await pagina
      .getByRole('group', { name: /^Is uw vermogen nu meer dan / })
      .getByRole('radio', { name: 'Nee' })
      .check();
    await pagina.getByRole('textbox', { name: /^Op welk rekeningnummer / }).fill(INGEVULD.rekeningnummer);
    await pagina
      .getByRole('checkbox', { name: 'Ik ontvang berichten over deze aanvraag via dit portaal' })
      .setChecked(berichtenViaHetPortaal);
    await pagina.getByRole('button', { name: 'Aanvraag versturen' }).click();
    await pagina.getByRole('heading', { level: 1, name: 'Uw aanvraag is ontvangen' }).waitFor();
    const link = await pagina.getByRole('link', { name: 'Bekijk uw aanvraag' }).getAttribute('href');
    const aanvraag = /\/bijstand\/aanvragen\/([^/?#]+)$/.exec(link ?? '')?.[1];
    if (!aanvraag) throw new Error(`Geen link naar de aanvraag bijzondere bijstand: ${link}`);
    return {
      aanvraag: decodeURIComponent(aanvraag),
      ...(await datums(pagina)),
      vervolg: await pagina.getByRole('region', { name: 'Wat gebeurt er nu?' }).innerText(),
    };
  }

  override async staatBijDeZaken(aanvraag: string): Promise<boolean> {
    const pagina = await this.#open('/');
    const lijst = pagina.getByRole('list', { name: 'Uw aanvragen voor bijzondere bijstand' });
    await lijst.waitFor();
    const links = await lijst.getByRole('link').evaluateAll((alle) => alle.map((link) => link.getAttribute('href')));
    return links.includes(pad(EIGEN_AANVRAAG, aanvraag));
  }

  override async voegBesluitVanDeRaadToe(aanvraag: string): Promise<void> {
    const pagina = await this.#aanvraag(aanvraag);
    await pagina
      .getByLabel('Kies het besluit')
      .setInputFiles({ name: 'besluit.pdf', mimeType: 'application/pdf', buffer: BESLUIT_VAN_DE_RAAD });
    await pagina.getByRole('button', { name: 'Besluit versturen' }).click();
    await pagina.getByRole('status').getByText('Uw besluit is verstuurd.').waitFor();
  }

  /** Opnieuw geopend, dus zoals de gemeente het heeft. */
  override async aantalBesluitenVanDeRaad(aanvraag: string): Promise<number> {
    const pagina = await this.#aanvraag(aanvraag);
    return pagina
      .getByRole('listitem')
      .getByText(/^Uw besluit is ontvangen op /)
      .count();
  }

  /** Opent het nieuwste bericht met deze link; geeft null als het bij een andere aanvraag hoort. */
  async #bericht(link: RegExp, kop: string, terug: string, aanvraag: string): Promise<Page | null> {
    const pagina = await this.#open('/berichten');
    const links = pagina.getByRole('link', { name: link });
    await links.first().waitFor();
    // De nieuwste staat bovenaan; Kees kan er uit eerdere runs meer hebben (LES-0011).
    await links.first().click();
    await pagina.getByRole('heading', { level: 1, name: kop }).waitFor();
    const naar = await pagina.getByRole('link', { name: terug }).getAttribute('href');
    return naar === pad(EIGEN_AANVRAAG, aanvraag) ? pagina : null;
  }

  override async ontvangstbevestigingBij(aanvraag: string) {
    const pagina = await this.#bericht(
      /^Ontvangstbevestiging van uw aanvraag voor bijzondere bijstand van /,
      'Uw aanvraag voor bijzondere bijstand is ontvangen',
      'Bekijk uw aanvraag',
      aanvraag,
    );
    return pagina && datums(pagina);
  }

  override async gevraagdeStukken(aanvraag: string): Promise<GevraagdeStukken | null> {
    const pagina = await this.#aanvraag(aanvraag);
    const kaart = pagina.getByRole('region', { name: 'De gemeente vraagt om stukken' });
    if ((await kaart.count()) === 0) return null;
    const zin = await kaart.getByText(/^De gemeente heeft deze stukken nodig om te beslissen\./).innerText();
    return {
      uiterlijk: kalenderdatum(/tot en met (.+)\.$/.exec(zin.trim())?.[1] ?? ''),
      ontbreken: await kaart.getByText('nog niet ontvangen', { exact: true }).count(),
    };
  }

  override async vraagOmStukkenBij(aanvraag: string): Promise<string | null> {
    const pagina = await this.#bericht(
      /^Vraag om stukken bij uw aanvraag voor bijzondere bijstand van /,
      'De gemeente vraagt om stukken voor uw aanvraag',
      'Stuur de stukken bij uw aanvraag',
      aanvraag,
    );
    return pagina && kalenderdatum(await waardeBij(pagina, 'Sturen tot en met'));
  }

  override async besluitBij(aanvraag: string): Promise<GelezenBesluit | null> {
    const pagina = await this.#aanvraag(aanvraag);
    const besluit = pagina.getByRole('heading', { level: 2, name: 'Het besluit van de gemeente' });
    return (await besluit.count()) === 0 ? null : leesBesluit(pagina);
  }

  override async besluitberichtBij(aanvraag: string): Promise<GelezenBesluit | null> {
    const pagina = await this.#bericht(
      /^Besluit over uw bijzondere bijstand van /,
      'Besluit over uw bijzondere bijstand',
      'Bekijk uw aanvraag',
      aanvraag,
    );
    return pagina && leesBesluit(pagina);
  }
}

/** De tekst van het besluit op dit scherm, met de laatste dag voor bezwaar. */
async function leesBesluit(pagina: Page): Promise<GelezenBesluit> {
  const bezwaar = await pagina.getByText(/^Bezwaar maken kan tot en met /).innerText();
  return {
    tekst: await pagina.getByRole('main').innerText(),
    bezwaarTot: kalenderdatum(/tot en met (.+)\.$/.exec(bezwaar.trim())?.[1] ?? ''),
  };
}

/** Hoe het scherm een stuk noemt. */
const STUK: Readonly<Record<Bijstandsstuk, string>> = {
  'besluit van de Raad': 'Besluit van de Raad voor Rechtsbijstand',
  'bewijs van inkomen': 'Bewijs van inkomen',
};

export class BehandelBijstandViaDeBrowser extends BehandelBijstandViaDeApi {
  readonly #sessie: ReturnType<typeof sessieVan>;
  readonly #medewerker: string;

  constructor(medewerker: string) {
    const sessie = sessieVan('WERKPLEK_URL', (context) => logIn(context, medewerker));
    super(medewerker, sessie.verzoek);
    this.#sessie = sessie;
    this.#medewerker = medewerker;
  }

  override async vraagOmStukken(aanvraag: string, stukken: readonly Bijstandsstuk[], uiterlijk: string): Promise<void> {
    const pagina = await this.#sessie.pagina();
    await pagina.goto(this.#sessie.url(pad('/bijstand/aanvragen', aanvraag)));
    await pagina.getByRole('button', { name: 'Om stukken vragen' }).click();
    const formulier = pagina.getByRole('form', { name: 'Om stukken vragen' });
    for (const [stuk, naam] of Object.entries(STUK)) {
      await formulier.getByRole('checkbox', { name: naam }).setChecked((stukken as readonly string[]).includes(stuk));
    }
    await formulier.getByLabel('Laatste dag om ze te sturen').fill(uiterlijk);
    await formulier.getByRole('button', { name: 'Vraag versturen' }).click();
    await pagina
      .getByRole('status')
      .getByText(/^De vraag om stukken staat in het portaal van de inwoner\./)
      .waitFor();
  }

  /** De beoordeling gaat met de sessie van de browser; het besluit voorbereiden en aanbieden via het scherm. */
  override async biedAfwijzingAan(aanvraag: string, toelichting: string, motivering: string): Promise<void> {
    await this.beoordeelGeenKosten(aanvraag, toelichting);
    const pagina = await this.#sessie.pagina();
    await pagina.goto(this.#sessie.url(pad('/bijstand/aanvragen', aanvraag)));
    await pagina.getByRole('link', { name: 'Besluit', exact: true }).click();
    await pagina.getByText('Afwijzen: de inwoner heeft deze kosten niet', { exact: true }).waitFor();
    await pagina.getByLabel('Motivering').fill(motivering);
    await pagina.getByRole('button', { name: 'Ter vaststelling aanbieden' }).click();
    await pagina.getByRole('status').getByText('Het besluit is aangeboden. Een ander stelt het vast.').waitFor();
  }

  /** Vanuit de lijst: daar begint een besluitvormer. */
  override async stelBesluitVast(aanvraag: string): Promise<void> {
    const pagina = await this.#sessie.pagina();
    await pagina.goto(this.#sessie.url('/bijstand/besluiten'));
    await pagina.locator(`a[href="${pad('/bijstand/besluiten', aanvraag)}"]`).click();
    await pagina.getByRole('button', { name: 'Vaststellen en bekendmaken', exact: true }).click();
    await pagina.getByRole('button', { name: 'Ja, vaststellen en bekendmaken' }).click();
    await pagina
      .getByRole('status')
      .getByText(/^Het besluit is vastgesteld en bekendgemaakt op /)
      .waitFor();
  }

  /** De regel van dit dossier op de vernietigingslijst, of null zonder regel. */
  async #dossierregel(
    aanvraag: string,
  ): Promise<{ readonly pagina: Page; readonly nummer: string; readonly tekst: string | null }> {
    const nummer = await zaaknummerVan(gemeenteVan(this.#medewerker), aanvraag);
    const pagina = await this.#sessie.pagina();
    await pagina.goto(this.#sessie.url('/bijstand/vernietigingslijst'));
    const leeg = pagina.getByText('Er staan geen dossiers van jouw team op de vernietigingslijst.');
    const zoekveld = pagina.getByRole('searchbox', { name: 'Zoek op zaaknummer' });
    await zoekveld.or(leeg).waitFor();
    if (await leeg.isVisible()) return { pagina, nummer, tekst: null };
    await zoekveld.fill(nummer);
    const rij = pagina.getByRole('row').filter({ hasText: nummer });
    await rij.or(pagina.getByText('Geen dossiers met deze filters.', { exact: false })).waitFor();
    return { pagina, nummer, tekst: (await rij.count()) > 0 ? await rij.innerText() : null };
  }

  override async opDeVernietigingslijst(aanvraag: string): Promise<'wacht op controle' | 'akkoord' | null> {
    const { tekst } = await this.#dossierregel(aanvraag);
    if (tekst === null) return null;
    return tekst.includes('Wacht op controle') ? 'wacht op controle' : 'akkoord';
  }

  override async geefAkkoordOpVernietigen(aanvraag: string, nagegaan: boolean): Promise<'vastgelegd' | 'geweigerd'> {
    const { pagina, nummer } = await this.#dossierregel(aanvraag);
    await pagina.getByRole('button', { name: `Akkoord geven op het vernietigen van dossier ${nummer}` }).click();
    await pagina
      .getByRole('checkbox', { name: 'Ik heb nagegaan dat er geen bezwaar of beroep loopt' })
      .setChecked(nagegaan);
    await pagina.getByRole('button', { name: 'Akkoord vastleggen' }).click();
    const vastgelegd = pagina
      .getByRole('status')
      .getByText(new RegExp(`^Akkoord op het vernietigen van dossier ${nummer} is vastgelegd`));
    const geweigerd = pagina.getByText('Ga dit eerst na, en vink het dan aan.', { exact: true });
    await vastgelegd.or(geweigerd).waitFor();
    return (await vastgelegd.isVisible()) ? 'vastgelegd' : 'geweigerd';
  }
}
