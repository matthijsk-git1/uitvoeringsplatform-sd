import type { BrowserContext, Page } from 'playwright';
import type {
  Geweigerd,
  JeugdaanvraagBevestigd,
  JeugdbesluitVoorDeOuder,
  JeugddossierVoorDeConsulent,
} from '../../dsl/poorten-jeugd.ts';
import { TEKSTEN } from '../../dsl/poorten-jeugd.ts';
import { type Verzoek, VraagJeugdhulpInHetPortaalViaDeApi, WerkMetJeugdViaDeApi } from '../api/jeugd-via-de-api.ts';
import { omgeving } from '../context.ts';
import { kalenderdatum } from './datum.ts';
import { logIn, logInInHetPortaal, nieuweContext } from './werk-via-de-browser.ts';
import { nummerOpHetScherm } from './werkplek/browser.ts';

// Browserdriver van Jeugd (ADR-0006). Wat de vijf scenario's via de browser toetsen, gaat over het scherm: aanvragen, de
// eigen aanvraag en het besluit lezen, vaststellen en het dossier sluiten. Wat een scenario alleen klaarzet (de beoordeling,
// het concept, aanbieden), gaat met dezelfde verzoeken als in de API-driver, maar door de BFF heen en met de sessie van
// de ingelogde browser: zo werkt het ook tegen het cluster, waar de API niet van buiten te bereiken is. De schermen
// daarvoor toetsen axe (`tests/toegankelijkheid/werkplek/70-jeugd.ts`), de componenttests en het schermenboek.

/** Logt in bij het eerste gebruik, in een eigen context; daarna steeds dezelfde sessie. */
function sessieVan(app: string, inloggen: (context: BrowserContext) => Promise<Page>) {
  let sessie: Promise<Page> | undefined;
  const pagina = (): Promise<Page> => (sessie ??= nieuweContext().then(inloggen));
  const url = (pad: string): string => new URL(pad, omgeving(app)).href;
  const verzoek: Verzoek = async (methode, pad, body) => {
    const antwoord = await (
      await pagina()
    ).request.fetch(url(`/api${pad}`), {
      method: methode,
      // De header die de BFF bij elke wijziging eist (CSRF, ADR-0018).
      headers: { 'X-Werkplek': '1' },
      ...(body === undefined ? {} : { data: body as object }),
    });
    return { status: antwoord.status(), tekst: await antwoord.text() };
  };
  return { pagina, url, verzoek };
}

/** De waarde bij een term in een gegevenslijst. */
const waardeBij = async (binnen: Page | ReturnType<Page['getByRole']>, term: string): Promise<string> =>
  (
    await binnen
      .getByRole('term')
      .filter({ hasText: new RegExp(`^${term}$`) })
      .locator('xpath=following-sibling::dd[1]')
      .innerText()
  ).trim();

const pad = (basis: string, id: string): string => `${basis}/${encodeURIComponent(id)}`;

export class VraagJeugdhulpInHetPortaalViaDeBrowser extends VraagJeugdhulpInHetPortaalViaDeApi {
  readonly #sessie: ReturnType<typeof sessieVan>;

  constructor(ouder: string) {
    const sessie = sessieVan('PORTAAL_URL', (context) => logInInHetPortaal(context, ouder));
    super(ouder, sessie.verzoek);
    this.#sessie = sessie;
  }

  async #open(adres: string): Promise<Page> {
    const pagina = await this.#sessie.pagina();
    await pagina.goto(this.#sessie.url(adres));
    return pagina;
  }

  /** Het formulier; wacht tot het portaal weet voor welke kinderen deze ouder kan aanvragen. */
  async #formulier(): Promise<Page> {
    const pagina = await this.#open('/jeugd/aanvragen');
    const kinderen = pagina.getByRole('group', { name: 'Voor wie vraagt u hulp?' });
    await kinderen.or(pagina.getByText('U kunt nu niet via dit portaal jeugdhulp aanvragen.')).waitFor();
    return pagina;
  }

  override async vraagAan(kind: string, instemming: boolean): Promise<JeugdaanvraagBevestigd> {
    const pagina = await this.#formulier();
    await pagina.getByRole('radio', { name: new RegExp(`^${kind} `) }).check();
    await pagina.getByRole('textbox', { name: 'Waar heeft uw kind hulp bij nodig?' }).fill(TEKSTEN.hulpvraag);
    await pagina
      .getByRole('checkbox', { name: 'Ik ontvang berichten over deze aanvraag via dit portaal' })
      .setChecked(instemming);
    await pagina.getByRole('button', { name: 'Aanvraag versturen' }).click();
    await pagina.getByRole('heading', { level: 1, name: 'Uw aanvraag is ontvangen' }).waitFor();
    const link = await pagina.getByRole('link', { name: 'Bekijk uw aanvraag' }).getAttribute('href');
    const aanvraag = /\/jeugd\/aanvragen\/([^/?#]+)$/.exec(link ?? '')?.[1];
    if (!aanvraag) throw new Error(`Geen link naar de aanvraag jeugdhulp: ${link}`);
    return {
      aanvraag: decodeURIComponent(aanvraag),
      ontvangenOp: kalenderdatum(await waardeBij(pagina, 'Ontvangen op')),
      beslissingUiterlijk: kalenderdatum(await waardeBij(pagina, 'Beslissing uiterlijk op')),
      vertrouwenspersoon: await pagina
        .getByRole('heading', { level: 2, name: 'Vertrouwenspersoon' })
        .locator('xpath=following-sibling::p[1]')
        .innerText(),
    };
  }

  /** Via het portaal kan een ouder alleen een kind kiezen dat er staat; een nagemaakt verzoek toetst de API-run. */
  override async probeerAanTeVragen(kind: string): Promise<'aangevraagd' | 'geweigerd'> {
    const pagina = await this.#formulier();
    if ((await pagina.getByRole('radio', { name: new RegExp(`^${kind} `) }).count()) === 0) return 'geweigerd';
    await this.vraagAan(kind, true);
    return 'aangevraagd';
  }

  override async staatBijDeZaken(aanvraag: string): Promise<boolean> {
    const pagina = await this.#open('/');
    const lijst = pagina.getByRole('list', { name: 'Uw aanvragen voor jeugdhulp' });
    await lijst.or(pagina.getByText('Er zijn geen aanvragen voor jeugdhulp om te tonen.')).waitFor();
    const links = await lijst.getByRole('link').evaluateAll((alle) => alle.map((link) => link.getAttribute('href')));
    return links.includes(pad('/jeugd/aanvragen', aanvraag));
  }

  override async antwoordOpAanvraag(aanvraag: string): Promise<string> {
    const pagina = await this.#open(pad('/jeugd/aanvragen', aanvraag));
    await pagina.getByRole('heading', { level: 1, name: /^(Jeugdhulp voor|Aanvraag niet gevonden)/ }).waitFor();
    return pagina.getByRole('main').innerText();
  }

  override async besluitBij(aanvraag: string): Promise<JeugdbesluitVoorDeOuder | null> {
    const pagina = await this.#open(pad('/jeugd/aanvragen', aanvraag));
    await pagina.getByRole('heading', { level: 1, name: /^Jeugdhulp voor/ }).waitFor();
    const link = pagina.getByRole('link', { name: 'Lees het besluit' });
    if ((await link.count()) === 0) return null;
    await link.click();
    await pagina.getByRole('heading', { level: 1, name: 'Besluit op uw aanvraag voor jeugdhulp' }).waitFor();
    const bezwaar = await pagina.getByText(/^Bezwaar maken kan tot en met /).innerText();
    return {
      bericht: decodeURIComponent(new URL(pagina.url()).pathname.split('/').at(-1) ?? ''),
      kind: await waardeBij(pagina, 'Voor'),
      bezwaarTot: kalenderdatum(bezwaar.replace(/^Bezwaar maken kan tot en met /, '').replace(/\.$/, '')),
    };
  }
}

export class WerkMetJeugdViaDeBrowser extends WerkMetJeugdViaDeApi {
  readonly #sessie: ReturnType<typeof sessieVan>;

  constructor(medewerker: string) {
    const sessie = sessieVan('WERKPLEK_URL', (context) => logIn(context, medewerker));
    super(medewerker, sessie.verzoek);
    this.#sessie = sessie;
  }

  async #open(adres: string): Promise<Page> {
    const pagina = await this.#sessie.pagina();
    await pagina.goto(this.#sessie.url(adres));
    return pagina;
  }

  /** Het overzicht van de aanvraag; de kaart Aanvraag staat er altijd. */
  async #overzicht(aanvraag: string) {
    const pagina = await this.#open(pad('/jeugd/aanvragen', aanvraag));
    const kaart = pagina.getByRole('region', { name: 'Aanvraag', exact: true });
    await kaart.waitFor();
    return { pagina, kaart };
  }

  /** Van de lijst met besluiten naar het besluit, en dan pas vaststellen. */
  override async stelVast(aanvraag: string): Promise<{ readonly bezwaarTot: string } | Geweigerd> {
    const pagina = await this.#open('/jeugd/besluiten');
    await pagina.getByRole('link', { name: await nummerOpHetScherm(pagina, aanvraag), exact: true }).click();
    await pagina.getByRole('button', { name: 'Vaststellen en bekendmaken', exact: true }).click();
    await pagina.getByRole('button', { name: 'Ja, vaststellen en bekendmaken', exact: true }).click();
    const gelukt = pagina.getByRole('status').getByText(/^Het besluit is vastgesteld en bekendgemaakt/);
    const geweigerd = pagina.getByRole('alert');
    await gelukt.or(geweigerd).waitFor();
    if (await geweigerd.isVisible()) return { geweigerd: (await geweigerd.innerText()).trim() };
    const tekst = await gelukt.innerText();
    return { bezwaarTot: kalenderdatum(/Bezwaar kan tot en met (.+)\.$/.exec(tekst.trim())?.[1] ?? '') };
  }

  override async dossier(aanvraag: string): Promise<JeugddossierVoorDeConsulent> {
    const { pagina, kaart: overDeAanvraag } = await this.#overzicht(aanvraag);
    // Deze kaart is er pas als het dossier dicht is.
    const dossier = pagina.getByRole('region', { name: 'Dossier en bewaren' });
    const gesloten = await dossier.getByText(/^Het dossier is gesloten op /).isVisible();
    const heeft = async (kaart: typeof dossier, term: string) =>
      (await kaart
        .getByRole('term')
        .filter({ hasText: new RegExp(`^${term}$`) })
        .count()) > 0;
    // Na het sluiten staat de laatste dag voor bezwaar bij het dossier, ervoor bij de aanvraag.
    const metBezwaar = gesloten ? dossier : overDeAanvraag;
    return {
      gesloten,
      bewaartermijnJaren: (await heeft(dossier, 'Bewaartermijn'))
        ? Number.parseInt(await waardeBij(dossier, 'Bewaartermijn'))
        : null,
      bezwaarTot: (await heeft(metBezwaar, 'Bezwaar kan tot en met'))
        ? kalenderdatum(await waardeBij(metBezwaar, 'Bezwaar kan tot en met'))
        : null,
    };
  }

  /** Staat er nog iets open, dan is er geen knop; wat er openstaat, toetst de API-run. */
  override async sluitDossier(
    aanvraag: string,
  ): Promise<'gesloten' | (Geweigerd & { readonly openstaand: readonly string[] })> {
    const { pagina } = await this.#overzicht(aanvraag);
    const kaart = pagina.getByRole('region', { name: 'Minder vaak nodig' });
    await kaart.locator('summary').filter({ hasText: 'Dossier sluiten' }).click();
    await kaart.getByRole('button', { name: 'Dossier sluiten', exact: true }).click();
    await kaart.getByRole('button', { name: 'Ja, dossier sluiten', exact: true }).click();
    await pagina.getByText(/^Het dossier is gesloten\. /).waitFor();
    return 'gesloten';
  }
}
