import type { Locator, Page } from 'playwright';
import type {
  BijstandBevestigd,
  Bijstandsbrief,
  Bijstandskeuzes,
  Bijstandsstuk,
  GelezenBesluit,
  GevraagdeStukken,
  UitzonderingVanVernietigen,
} from '../../dsl/poorten-inkomen.ts';
import {
  BehandelBijstandViaDeApi,
  BESLUIT_VAN_DE_RAAD,
  BEWIJS_VAN_TERUGGAVE,
  INGEVULD,
  NIEUW_KENMERK,
  RAADSBESLUIT,
  SCAN,
  VraagBijstandInHetPortaalViaDeApi,
} from '../api/inkomen-via-de-api.ts';
import { bsnVan } from '../bsn.ts';
import { gemeenteVan } from '../context.ts';
import { betaalkenmerkVan } from '../database/inkomenstestgegevens.ts';
import { zaaknummerVan } from '../database/zaaknummers.ts';
import { kalenderdatum } from './datum.ts';
import { pad, sessieVan, waardeBij } from './sessie.ts';
import { logIn, logInInHetPortaal } from './werk-via-de-browser.ts';

// Browserdriver van Inkomen (ADR-0006): aanvragen, het besluit van de Raad toevoegen, en de eigen aanvraag en de berichten lezen in het portaal; om stukken
// vragen, een afwijzing aanbieden, een besluit vaststellen akkoord geven op vernietigen en een dossier uitzonderen in de werkplek. Wat een scenario alleen klaarzet (toewijzen, oppakken), gaat door de BFF heen met de sessie van de browser, zoals bij Jeugd.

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

  /** Opent het nieuwste bericht met deze link; geeft null als het er niet is of bij een andere aanvraag hoort. */
  async #bericht(link: RegExp, kop: string, terug: string, aanvraag: string): Promise<Page | null> {
    const pagina = await this.#open('/berichten');
    // Wie nog geen bericht heeft, ziet een zin in plaats van de lijst.
    await pagina
      .getByRole('listitem')
      .filter({ has: pagina.getByRole('link', { name: / van \d{1,2} \p{L}+ \d{4}$/u }) })
      .or(pagina.getByText('Er zijn nog geen berichten.'))
      .first()
      .waitFor();
    const links = pagina.getByRole('link', { name: link });
    if ((await links.count()) === 0) return null;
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
    return (await besluit.count()) === 0
      ? null
      : leesBesluit(pagina.getByRole('region', { name: 'Het besluit van de gemeente' }));
  }

  override async laterBesluitBij(aanvraag: string): Promise<GelezenBesluit | null> {
    const pagina = await this.#aanvraag(aanvraag);
    // Het nieuwste staat bovenaan.
    const later = pagina.getByRole('region', { name: /^Later besluit van / });
    return (await later.count()) === 0 ? null : leesBesluit(later.first());
  }

  override async besluitberichtBij(aanvraag: string): Promise<GelezenBesluit | null> {
    const pagina = await this.#bericht(
      /^Besluit over uw bijzondere bijstand van /,
      'Besluit over uw bijzondere bijstand',
      'Bekijk uw aanvraag',
      aanvraag,
    );
    return pagina && leesBesluit(pagina.getByRole('main'));
  }
}

/** De tekst van één besluit, met de laatste dag voor bezwaar. */
async function leesBesluit(besluit: Locator): Promise<GelezenBesluit> {
  const bezwaar = await besluit.getByText(/^Bezwaar maken kan tot en met /).innerText();
  return {
    tekst: await besluit.innerText(),
    bezwaarTot: kalenderdatum(/tot en met (.+)\.$/.exec(bezwaar.trim())?.[1] ?? ''),
  };
}

/** Hoe het scherm een stuk noemt. */
const STUK: Readonly<Record<Bijstandsstuk, string>> = {
  'besluit van de Raad': 'Besluit van de Raad voor Rechtsbijstand',
  'bewijs van inkomen': 'Bewijs van inkomen',
  'opgave vermogen': 'Opgave van het vermogen',
  'opgave rekeningnummer': 'Opgave van het rekeningnummer',
  'toestemming partner': 'Toestemming van de partner',
};

const inEuros = (centen: number): string => (centen / 100).toFixed(2).replace('.', ',');
/** Het bedrag in een zin: "€ 1.448,05" -> 144805. */
const inCenten = (tekst: string): number => Number(/€\s*([\d.]+,\d{2})/.exec(tekst)?.[1]?.replace(/[.,]/g, ''));

/** Wat bij een eerste en een nieuw besluit van de Raad hetzelfde heet. */
async function vulRaadsbesluit(formulier: Locator, kenmerk: string, dag: string): Promise<void> {
  await formulier.getByRole('radio', { name: 'Gewone toevoeging' }).check();
  await formulier
    .getByRole('group', { name: 'Staat in het besluit dat de verlaging is toegepast?' })
    .getByRole('radio', { name: 'Nee' })
    .check();
  await formulier.getByLabel('Datum van het besluit').fill(dag);
  await formulier.getByLabel('Kenmerk van de Raad').fill(kenmerk);
}

async function biedAan(pagina: Page, motivering: string): Promise<void> {
  await pagina.getByLabel('Motivering').fill(motivering);
  await pagina.getByRole('button', { name: 'Ter vaststelling aanbieden' }).click();
  await pagina.getByRole('status').getByText('Het besluit is aangeboden. Een ander stelt het vast.').waitFor();
}

export class BehandelBijstandViaDeBrowser extends BehandelBijstandViaDeApi {
  readonly #sessie: ReturnType<typeof sessieVan>;
  readonly #medewerker: string;

  constructor(medewerker: string) {
    const sessie = sessieVan('WERKPLEK_URL', (context) => logIn(context, medewerker));
    super(medewerker, sessie.verzoek);
    this.#sessie = sessie;
    this.#medewerker = medewerker;
  }

  /** Het BSN staat alleen in het veld (CM10). Zonder de rol is het scherm er niet; dat toetst de API-run. */
  override async neemBriefOver({ inwoner, ontvangenOp }: Bijstandsbrief): Promise<{ aanvraag: string }> {
    const pagina = await this.#sessie.pagina();
    await pagina.goto(this.#sessie.url('/bijstand/papieren-aanvraag'));
    const zoeken = pagina.getByRole('form', { name: 'Aanvrager opzoeken' });
    await zoeken.getByLabel('BSN van de aanvrager').fill(bsnVan(inwoner));
    await zoeken.getByRole('button', { name: 'Opzoeken' }).click();
    await pagina.getByRole('button', { name: 'Ja, dit klopt' }).click();
    const formulier = pagina.getByRole('form', { name: 'De brief overnemen' });
    await formulier
      .getByLabel('Scan van de brief')
      .setInputFiles({ name: 'brief.pdf', mimeType: 'application/pdf', buffer: SCAN });
    await formulier.getByRole('radio', { name: 'Per post' }).check();
    await formulier.getByLabel('Dag waarop de gemeente de brief ontving').fill(ontvangenOp);
    const kies = (vraag: string | RegExp, antwoord: string) =>
      formulier.getByRole('group', { name: vraag }).getByRole('radio', { name: antwoord }).check();
    await kies('Met wie woont de inwoner?', 'Woont alleen');
    await kies(/^Wat was het inkomen in /, 'Dit staat in de brief');
    await formulier.getByLabel(/^Netto inkomen in /).fill(INGEVULD.maandinkomen);
    await kies('Hoeveel vermogen heeft de inwoner?', 'Dit staat niet in de brief');
    await kies('Noemt de brief het rekeningnummer van de inwoner?', 'Nee');
    await kies('Wie stuurde de brief?', 'De inwoner zelf');
    const aangenomen = pagina.waitForResponse(
      (r) => r.url().endsWith('/api/inkomen/papieren-aanvragen') && r.request().method() === 'POST',
    );
    await formulier.getByRole('button', { name: 'Aanvraag aannemen' }).click();
    // Het scherm noemt alleen het zaaknummer; het ID staat in het antwoord.
    const { id, zaaknummer } = (await (await aangenomen).json()) as { id: string; zaaknummer: string };
    await pagina.getByRole('status').getByText(`De aanvraag is aangenomen met zaaknummer ${zaaknummer}.`).waitFor();
    return { aanvraag: id };
  }

  override async datumsVan(aanvraag: string) {
    const pagina = await this.#open(aanvraag);
    return {
      ontvangenOp: kalenderdatum(await waardeBij(pagina, 'Ontvangen op')),
      beslissingUiterlijk: kalenderdatum(await waardeBij(pagina, 'Besluit uiterlijk')),
    };
  }

  override async vraagOmStukken(aanvraag: string, stukken: readonly Bijstandsstuk[], uiterlijk: string): Promise<void> {
    const pagina = await this.#sessie.pagina();
    await pagina.goto(this.#sessie.url(pad('/bijstand/aanvragen', aanvraag)));
    await pagina.getByRole('button', { name: 'Om stukken vragen' }).click();
    const formulier = pagina.getByRole('form', { name: 'Om stukken vragen' });
    for (const [stuk, naam] of Object.entries(STUK)) {
      const keuze = formulier.getByRole('checkbox', { name: naam });
      const gevraagd = (stukken as readonly string[]).includes(stuk);
      // Een opgave staat er alleen als ze in een aanvraag op papier ontbrak (R-097).
      if (gevraagd || (await keuze.count()) > 0) await keuze.setChecked(gevraagd);
    }
    await formulier.getByLabel('Laatste dag om ze te sturen').fill(uiterlijk);
    await formulier.getByRole('button', { name: 'Vraag versturen' }).click();
    await pagina
      .getByRole('status')
      .getByText(/^De vraag om stukken (staat in het portaal van de inwoner|is vastgelegd)\./)
      .waitFor();
  }

  /** De beoordeling gaat met de sessie van de browser; het besluit voorbereiden en aanbieden via het scherm. */
  override async biedAfwijzingAan(aanvraag: string, toelichting: string, motivering: string): Promise<void> {
    await this.beoordeelGeenKosten(aanvraag, toelichting);
    const pagina = await this.#sessie.pagina();
    await pagina.goto(this.#sessie.url(pad('/bijstand/aanvragen', aanvraag)));
    await pagina.getByRole('link', { name: 'Besluit', exact: true }).click();
    await pagina.getByText('Afwijzen: de inwoner heeft deze kosten niet', { exact: true }).waitFor();
    await biedAan(pagina, motivering);
  }

  async #open(aanvraag: string, deel = ''): Promise<Page> {
    const pagina = await this.#sessie.pagina();
    await pagina.goto(this.#sessie.url(`${pad('/bijstand/aanvragen', aanvraag)}${deel}`));
    return pagina;
  }

  override async neemRaadsbesluitOver(aanvraag: string, eigenBijdrage: number, dag: string): Promise<void> {
    const pagina = await this.#open(aanvraag, '/beoordeling');
    await pagina.getByRole('button', { name: 'Besluit overnemen' }).click();
    const formulier = pagina.getByRole('form', { name: 'Besluit van de Raad overnemen' });
    await formulier.getByLabel('Eigen bijdrage').fill(inEuros(eigenBijdrage));
    await vulRaadsbesluit(formulier, RAADSBESLUIT.kenmerk, dag);
    await formulier.getByLabel('Dag waarop de gemeente het besluit ontving').fill(dag);
    await formulier.getByRole('button', { name: 'Overnemen' }).click();
    await pagina.getByRole('status').getByText('Het besluit van de Raad is overgenomen.').waitFor();
  }

  /** Elke vraag komt pas als die ervoor met ja is beantwoord. */
  override async beantwoordAllesMetJa(aanvraag: string): Promise<void> {
    const pagina = await this.#open(aanvraag, '/beoordeling');
    const vragen = pagina.getByRole('form', { name: 'De vragen van de beoordeling' });
    for (const vraag of [/^1\. Doen de kosten zich voor/, /^2\. Zijn de kosten/, /^3\. Komen de kosten voort/]) {
      await vragen.getByRole('group', { name: vraag }).getByRole('radio', { name: 'Ja' }).check();
    }
    await vragen.getByRole('button', { name: 'Beoordeling opslaan' }).click();
    await pagina
      .getByRole('status')
      .getByText(/^De beoordeling is opgeslagen als versie /)
      .waitFor();
  }

  override async bereken(aanvraag: string): Promise<number> {
    const pagina = await this.#open(aanvraag, '/berekening');
    await pagina.getByRole('button', { name: 'Rekenen', exact: true }).click();
    const proef = pagina.getByRole('region', { name: 'Proefberekening' });
    const voorstel = await proef.getByText(/^Daaruit volgt een voorstel om .+ toe te kennen\.$/).innerText();
    await proef.getByRole('button', { name: 'Deze berekening vastleggen' }).click();
    await pagina
      .getByRole('status')
      .getByText(/^De berekening is vastgelegd als nummer /)
      .waitFor();
    return inCenten(voorstel);
  }

  override async biedToekenningAan(aanvraag: string, motivering: string): Promise<void> {
    const pagina = await this.#open(aanvraag, '/besluit');
    await pagina.getByText(/^Toekennen: /).waitFor();
    await biedAan(pagina, motivering);
  }

  override async geefBetalingVrij(aanvraag: string): Promise<void> {
    const kenmerk = await betaalkenmerkVan(gemeenteVan(this.#medewerker), aanvraag);
    const pagina = await this.#sessie.pagina();
    await pagina.goto(this.#sessie.url('/bijstand/betalingen'));
    await pagina.getByRole('searchbox', { name: 'Zoek op naam, rekeningnummer of kenmerk' }).fill(kenmerk);
    await pagina.getByRole('button', { name: /^Vrijgeven: / }).click();
    await pagina.getByRole('button', { name: 'Ja, vrijgeven' }).click();
    await pagina
      .getByRole('status')
      .getByText(/^Vrijgegeven: /)
      .waitFor();
  }

  override async betaalstand(aanvraag: string): Promise<string | null> {
    const pagina = await this.#open(aanvraag, '/betaling');
    // De zaakkop heeft ook een "Stand": die van de aanvraag.
    const kaart = pagina.getByRole('region', { name: 'Hoe het ervoor staat' });
    const geen = kaart.getByText(/^Er is nog geen betaling\./);
    await geen.or(kaart.getByRole('term').filter({ hasText: /^Stand$/ })).waitFor();
    // "uitgevoerd. Het geld is afgeschreven."
    return (await geen.isVisible()) ? null : ((await waardeBij(kaart, 'Stand')).split('.')[0] ?? null);
  }

  override async aantalTeBeoordelenStukken(aanvraag: string): Promise<number> {
    const pagina = await this.#open(aanvraag, '/vervolg');
    await pagina.getByRole('heading', { name: 'Stukken van na het besluit' }).waitFor();
    return pagina.getByRole('button', { name: 'Vastleggen wat erin staat' }).count();
  }

  override async neemNieuwRaadsbesluitOver(aanvraag: string, eigenBijdrage: number, dag: string): Promise<void> {
    const pagina = await this.#open(aanvraag, '/vervolg');
    await pagina.getByRole('button', { name: 'Vastleggen wat erin staat' }).click();
    const formulier = pagina.getByRole('form', { name: 'Vastleggen wat er veranderde' });
    await formulier.getByLabel('Nieuwe eigen bijdrage').fill(inEuros(eigenBijdrage));
    await vulRaadsbesluit(formulier, NIEUW_KENMERK, dag);
    await this.#legVervolgVast(pagina, formulier, dag);
  }

  override async legTeruggaveVast(aanvraag: string, bedrag: number, dag: string): Promise<void> {
    const pagina = await this.#open(aanvraag, '/vervolg');
    await pagina.getByRole('button', { name: 'Iets vastleggen' }).click();
    const formulier = pagina.getByRole('form', { name: 'Vastleggen wat er veranderde' });
    await formulier.getByRole('radio', { name: 'De inwoner kreeg geld terug' }).check();
    await formulier.getByLabel('Bedrag dat de inwoner terugkreeg').fill(inEuros(bedrag));
    await formulier.getByRole('radio', { name: 'De Raad', exact: true }).check();
    await formulier.getByLabel('Dag waarop de inwoner het geld kreeg').fill(dag);
    await formulier.getByLabel('Uit welk stuk blijkt dit?').fill(BEWIJS_VAN_TERUGGAVE);
    await this.#legVervolgVast(pagina, formulier, dag);
  }

  async #legVervolgVast(pagina: Page, formulier: Locator, dag: string): Promise<void> {
    await formulier.getByLabel('Dag waarop de gemeente dit hoorde').fill(dag);
    await formulier.getByRole('button', { name: 'Vastleggen' }).click();
    await pagina
      .getByRole('status')
      .getByText(/^Vastgelegd\./)
      .waitFor();
  }

  override async biedTerugvorderingAan(aanvraag: string, bedrag: number, motivering: string): Promise<void> {
    const pagina = await this.#open(aanvraag, '/vervolgbesluit');
    await pagina.getByRole('radio', { name: 'De gemeente vordert terug' }).check();
    await pagina.getByLabel('Bedrag dat de inwoner terugbetaalt').fill(inEuros(bedrag));
    await biedAan(pagina, motivering);
  }

  override async legVerzendingVast(aanvraag: string, dag: string): Promise<void> {
    const pagina = await this.#open(aanvraag, '/besluit');
    await pagina.getByLabel('Dag waarop de brief is verstuurd').fill(dag);
    await pagina.getByRole('button', { name: 'Verzending vastleggen' }).click();
    await pagina.getByRole('button', { name: 'Ja, het besluit is verstuurd' }).click();
    await pagina
      .getByRole('status')
      .getByText(/^Vastgelegd: het besluit is verstuurd op /)
      .waitFor();
  }

  override async watSluitenTegenhoudt(aanvraag: string): Promise<readonly string[]> {
    const pagina = await this.#open(aanvraag, '/dossier');
    const kanNiet = pagina.getByText('Sluiten kan nog niet:', { exact: true });
    await kanNiet.or(pagina.getByText(/^Er staat niets meer open\./)).waitFor();
    if (!(await kanNiet.isVisible())) return [];
    const redenen = await kanNiet.locator('xpath=following::ul[1]').getByRole('listitem').allInnerTexts();
    return redenen.map((reden) =>
      reden.startsWith('De betaling is nog niet uitgevoerd.') ? 'betaling niet uitgevoerd' : reden,
    );
  }

  override async sluitDossier(aanvraag: string): Promise<void> {
    const pagina = await this.#open(aanvraag, '/dossier');
    await pagina.getByRole('button', { name: 'Dossier sluiten', exact: true }).click();
    await pagina.getByRole('button', { name: 'Ja, dossier sluiten' }).click();
    await pagina
      .getByRole('status')
      .getByText(/^Het dossier is gesloten\./)
      .waitFor();
  }

  /** Vanuit de lijst: daar begint een besluitvormer. */
  override async stelBesluitVast(aanvraag: string): Promise<void> {
    const pagina = await this.#sessie.pagina();
    await pagina.goto(this.#sessie.url('/bijstand/besluiten'));
    await pagina.locator(`a[href="${pad('/bijstand/besluiten', aanvraag)}"]`).click();
    // Zonder berichten via het portaal maakt pas de brief het besluit bekend: dan heet de knop anders.
    await pagina.getByRole('button', { name: /^Vaststellen( en bekendmaken)?$/ }).click();
    await pagina.getByRole('button', { name: /^Ja, vaststellen( en bekendmaken)?$/ }).click();
    await pagina
      .getByRole('status')
      .getByText(/^Het besluit is vastgesteld (en bekendgemaakt )?op /)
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
    // Eronder staat het overzicht van uitgezonderde dossiers, met een eigen tabel.
    const rij = pagina
      .getByRole('table', { name: /^Vernietigingslijst/ })
      .getByRole('row')
      .filter({ hasText: nummer });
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

  override async zonderUitVanVernietigen(aanvraag: string, uitzondering: UitzonderingVanVernietigen): Promise<void> {
    const { pagina, nummer } = await this.#dossierregel(aanvraag);
    await pagina.getByRole('button', { name: `Uitzonderen: dossier ${nummer} nog niet vernietigen` }).click();
    await this.#legUitzonderingVast(pagina, nummer, uitzondering, 'Dossier uitzonderen');
  }

  override async kiesAndereLaatsteDag(aanvraag: string, uitzondering: UitzonderingVanVernietigen): Promise<void> {
    const { pagina, nummer } = await this.#dossierregel(aanvraag);
    await pagina.getByRole('button', { name: `Andere laatste dag kiezen voor dossier ${nummer}` }).click();
    await this.#legUitzonderingVast(pagina, nummer, uitzondering, 'Laatste dag wijzigen');
  }

  async #legUitzonderingVast(
    pagina: Page,
    nummer: string,
    { totEnMet, reden }: UitzonderingVanVernietigen,
    knop: string,
  ): Promise<void> {
    await pagina.getByRole('textbox', { name: 'Reden' }).fill(reden);
    await pagina.getByLabel('Laatste dag', { exact: true }).fill(totEnMet);
    await pagina.getByRole('button', { name: knop, exact: true }).click();
    await pagina
      .getByRole('status')
      .getByText(new RegExp(`^Dossier ${nummer} blijft tot en met`))
      .waitFor();
  }

  override async uitzonderingVan(aanvraag: string): Promise<UitzonderingVanVernietigen | null> {
    const { pagina, nummer } = await this.#dossierregel(aanvraag);
    const overzicht = pagina.getByRole('table', { name: /^Uitgezonderd van vernietigen/ });
    await overzicht.or(pagina.getByText('Er is nu geen dossier van jouw team uitgezonderd.')).waitFor();
    const rij = overzicht.getByRole('row').filter({ hasText: nummer });
    if ((await rij.count()) === 0) return null;
    const cellen = rij.getByRole('cell');
    return {
      totEnMet: (await cellen.nth(1).locator('time').getAttribute('datetime')) ?? '',
      reden: (await cellen.nth(2).innerText()).trim(),
    };
  }
}
