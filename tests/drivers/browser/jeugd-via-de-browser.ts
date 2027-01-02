import type { Locator, Page } from 'playwright';
import type {
  AndereOuderUitkomst,
  Geweigerd,
  JeugdaanvraagBevestigd,
  JeugdbesluitVoorDeOuder,
  JeugddossierVoorDeConsulent,
  Jeugddoorsturing,
  JeugddoorsturingVoorDeOuder,
  JeugdhulpAfronding,
  JeugdintrekkingVoorDeOuder,
  JeugdsluitingVoorDeOuder,
  Jeugdsluitwijze,
  JeugdaanvulvraagVoorDeOuder,
  JeugdreactievraagVoorDeOuder,
  JeugdzaakVoorDeConsulent,
  ZaakInDeTeamlijst,
} from '../../dsl/poorten-jeugd.ts';
import { TEKSTEN } from '../../dsl/poorten-jeugd.ts';
import { VraagJeugdhulpInHetPortaalViaDeApi, WerkMetJeugdViaDeApi } from '../api/jeugd-via-de-api.ts';
import { leesAanvulvraag } from './aanvulvraag.ts';
import { kalenderdatum } from './datum.ts';
import { pad, sessieVan, waardeBij } from './sessie.ts';
import { logIn, logInInHetPortaal } from './werk-via-de-browser.ts';
import { nummerOpHetScherm } from './werkplek/browser.ts';

// Browserdriver van Jeugd (ADR-0006). Elke handeling met een scherm waar een scenario over gaat, loopt hier over dat scherm
// (ADR-0006, aanvulling 2026-12-30): in het portaal aanvragen, alsnog instemmen en lezen wat er bij de eigen aanvraag en in de berichten staat; in
// de werkplek de andere ouder vastleggen, vaststellen, terugsturen, per post versturen, intrekken, doorsturen, de zaak sluiten en weer openen,
// de toewijzing opnieuw versturen of zelf afronden, herverdelen en het dossier sluiten. Wat een scenario alleen klaarzet (oppakken, de beoordeling, het concept, aanbieden), gaat met
// dezelfde verzoeken als in de API-driver, maar door de BFF heen en met de sessie van de ingelogde browser: zo werkt het ook tegen het
// cluster, waar de API niet van buiten te bereiken is. De schermen daarvoor toetsen axe (`tests/toegankelijkheid/werkplek/70-jeugd.ts`), de
// componenttests en het schermenboek.

/** De waarde bij een term die er niet altijd staat. */
async function waardeAlsErStaat(binnen: Page | Locator, term: string): Promise<string | null> {
  const aantal = await binnen
    .getByRole('term')
    .filter({ hasText: new RegExp(`^${term}$`) })
    .count();
  return aantal === 0 ? null : waardeBij(binnen, term);
}
const datumAlsErStaat = async (binnen: Page | Locator, term: string): Promise<string | null> => {
  const waarde = await waardeAlsErStaat(binnen, term);
  return waarde === null ? null : kalenderdatum(waarde);
};

const metHoofdletter = (tekst: string): string => tekst.charAt(0).toUpperCase() + tekst.slice(1);
const metKleineLetter = (tekst: string): string => tekst.charAt(0).toLowerCase() + tekst.slice(1);

/** Wat er in het blok "Eerst nodig" kan staan zonder dat het een taak is. */
const GEEN_TAAK = ['woonplaats van het kind', 'gezag in onderzoek', 'ouder geblokkeerd', 'kind wordt twaalf'];
/** De taken die op het scherm anders heten dan in de specificatie. Een andere naam blijft zoals hij er staat. */
const TAKEN: Readonly<Record<string, string>> = {
  'toewijzing wacht op het gezag': 'toewijzing: gezagsdrager veranderd',
};

/** De reden van een weigering zoals de specificatie haar noemt. Een andere zin blijft zoals hij er staat. */
const REDENEN: Readonly<Record<string, string>> = {
  'De andere ouder met gezag heeft bezwaar.': 'bezwaar van de andere ouder',
};

/** Een deel van de zin waarmee het scherm van het besluit iets weigert (R-094), en de reden zoals de API haar noemt. */
const BIJ_EEN_AFWIJZING: Readonly<Record<string, string>> = {
  'Vraag de ouder eerst om een reactie': 'reactie nog niet gevraagd',
  'de ouder kan nog reageren': 'reactie afwachten',
  'heeft volgens de gezagsbron nu geen gezag': 'aanvrager niet bevoegd',
};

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
    const pagina = await this.#aanvraag(aanvraag);
    const link = pagina.getByRole('link', { name: 'Lees het besluit' });
    if ((await link.count()) === 0) return null;
    await link.click();
    await pagina.getByRole('heading', { level: 1, name: 'Besluit op uw aanvraag voor jeugdhulp' }).waitFor();
    const bezwaar = await pagina.getByText(/^Bezwaar maken kan tot en met /).innerText();
    return {
      bericht: decodeURIComponent(new URL(pagina.url()).pathname.split('/').at(-1) ?? ''),
      kind: await waardeBij(pagina, 'Voor'),
      bezwaarTot: kalenderdatum(bezwaar.replace(/^Bezwaar maken kan tot en met /, '').replace(/\.$/, '')),
      tekst: await pagina.getByRole('main').innerText(),
    };
  }

  /** Van de lijst met berichten naar de vraag; het nummer van het bericht komt van de API. */
  override async reactievraagBij(aanvraag: string): Promise<JeugdreactievraagVoorDeOuder | null> {
    if (!(await this.berichtenOver(aanvraag)).includes('reactie gevraagd')) return null;
    const pagina = await this.#open('/berichten');
    // De nieuwste staat bovenaan: die van dit scenario.
    await pagina
      .getByRole('link', { name: /^Vraag om uw reactie over uw aanvraag voor jeugdhulp van / })
      .first()
      .click();
    await pagina.getByRole('heading', { level: 1, name: 'U kunt reageren voordat wij beslissen' }).waitFor();
    const kaart = (naam: string) => pagina.getByRole('region', { name: naam }).getByRole('paragraph').first();
    const hoe = await kaart('Hoe kunt u reageren?').innerText();
    const link = await pagina.getByRole('link', { name: 'Bekijk uw aanvraag' }).getAttribute('href');
    if (link !== pad('/jeugd/aanvragen', aanvraag)) throw new Error(`De vraag hoort bij een andere aanvraag: ${link}`);
    return {
      afwijking: (await kaart('Welke gegevens zijn anders?').innerText()).trim(),
      uiterlijk: kalenderdatum(/tot en met (\d{1,2} \p{L}+ \d{4})/u.exec(hoe)?.[1] ?? ''),
    };
  }

  override async aanvulvraagBij(aanvraag: string): Promise<JeugdaanvulvraagVoorDeOuder | null> {
    if (!(await this.berichtenOver(aanvraag)).includes('aanvulling gevraagd')) return null;
    const pagina = await this.#open('/berichten');
    // De nieuwste staat bovenaan: die van dit scenario.
    await pagina
      .getByRole('link', { name: /^Vraag om uw aanvraag voor jeugdhulp aan te vullen van / })
      .first()
      .click();
    await pagina.getByRole('heading', { level: 1, name: 'Wij hebben nog iets van u nodig' }).waitFor();
    const link = await pagina.getByRole('link', { name: 'Bekijk uw aanvraag' }).getAttribute('href');
    if (link !== pad('/jeugd/aanvragen', aanvraag)) throw new Error(`De vraag hoort bij een andere aanvraag: ${link}`);
    return leesAanvulvraag(pagina);
  }

  override async beslissingUiterlijk(aanvraag: string): Promise<string | null> {
    const uiterlijk = await waardeAlsErStaat(await this.#aanvraag(aanvraag), 'Beslissing uiterlijk op');
    // Zolang de gemeente op een aanvulling wacht, staat er geen dag (R-094).
    return uiterlijk === null || uiterlijk.startsWith('nog niet bekend') ? null : kalenderdatum(uiterlijk);
  }

  /** De eigen aanvraag, als het portaal haar toont. */
  async #aanvraag(aanvraag: string): Promise<Page> {
    const pagina = await this.#open(pad('/jeugd/aanvragen', aanvraag));
    await pagina.getByRole('heading', { level: 1, name: /^Jeugdhulp voor/ }).waitFor();
    return pagina;
  }

  override async stemAlsnogIn(aanvraag: string): Promise<void> {
    const pagina = await this.#aanvraag(aanvraag);
    await pagina.getByRole('button', { name: 'Ik wil berichten in dit portaal krijgen', exact: true }).click();
    await pagina
      .getByRole('status')
      .getByText(/^Uw keuze is opgeslagen\./)
      .waitFor();
  }

  override async besluitVerstuurdOp(aanvraag: string): Promise<string | null> {
    return datumAlsErStaat(await this.#aanvraag(aanvraag), 'Per post verstuurd op');
  }

  override async ingetrokkenOp(aanvraag: string): Promise<string | null> {
    return datumAlsErStaat(await this.#aanvraag(aanvraag), 'Ingetrokken op');
  }

  override async intrekkingBij(aanvraag: string): Promise<JeugdintrekkingVoorDeOuder | null> {
    const pagina = await this.#aanvraag(aanvraag);
    const link = pagina.getByRole('link', { name: 'Lees de bevestiging' });
    if ((await link.count()) === 0) return null;
    await link.click();
    await pagina.getByRole('heading', { level: 1, name: 'Uw aanvraag voor jeugdhulp is ingetrokken' }).waitFor();
    return {
      kind: await waardeBij(pagina, 'Voor'),
      ingetrokkenOp: kalenderdatum(await waardeBij(pagina, 'Ingetrokken op')),
    };
  }

  override async doorgestuurdOp(aanvraag: string): Promise<string | null> {
    return datumAlsErStaat(await this.#aanvraag(aanvraag), 'Doorgestuurd op');
  }

  /** Van de eigen aanvraag naar de bevestiging bij de berichten; null als er geen is. */
  async #bevestiging(aanvraag: string, kop: string): Promise<Page | null> {
    const pagina = await this.#aanvraag(aanvraag);
    const link = pagina.getByRole('link', { name: 'Lees de bevestiging' });
    if ((await link.count()) === 0) return null;
    await link.click();
    await pagina.getByRole('heading', { level: 1, name: kop }).waitFor();
    return pagina;
  }

  override async doorsturingBij(aanvraag: string): Promise<JeugddoorsturingVoorDeOuder | null> {
    const pagina = await this.#bevestiging(aanvraag, 'Uw aanvraag voor jeugdhulp is doorgestuurd');
    if (pagina === null) return null;
    return {
      kind: await waardeBij(pagina, 'Voor'),
      naar: await waardeBij(pagina, 'Doorgestuurd naar'),
      op: kalenderdatum(await waardeBij(pagina, 'Doorgestuurd op')),
      reden: await waaromIn(pagina),
    };
  }

  override async sluitingBij(aanvraag: string): Promise<JeugdsluitingVoorDeOuder | null> {
    const pagina = await this.#bevestiging(aanvraag, 'Uw zaak over jeugdhulp is gesloten');
    if (pagina === null) return null;
    return { geslotenOp: kalenderdatum(await waardeBij(pagina, 'Gesloten op')), reden: await waaromIn(pagina) };
  }
}

const waaromIn = async (pagina: Page): Promise<string> =>
  (await pagina.getByRole('region', { name: 'Waarom?' }).getByRole('paragraph').first().innerText()).trim();

/** De stand van de toewijzing, van de zin op het scherm. Een andere zin blijft zoals hij er staat. */
const STANDEN: Readonly<Record<string, string>> = {
  'De aanbieder heeft de toewijzing geaccepteerd.': 'geaccepteerd',
  'Het bericht is ingetrokken en gaat niet meer naar de aanbieder.': 'ingetrokken',
};

/** Hoe het met de hulp verder ging, uit de kaart met de toewijzing; de nieuwste eerst. */
async function afrondingenOp(kaart: Locator): Promise<JeugdhulpAfronding[]> {
  const bij = (term: string) =>
    kaart
      .getByRole('term')
      .filter({ hasText: new RegExp(`^${term}$`) })
      .locator('xpath=following-sibling::dd[1]')
      .allInnerTexts();
  const toelichtingen = await bij('Toelichting');
  return (await bij('Hoe het verder ging')).map((tekst, i) => ({
    uitkomst: metKleineLetter(tekst.trim().replace(/, vastgelegd op .+$/, '')),
    toelichting: toelichtingen[i]?.trim() ?? '',
  }));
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

  /** Wacht tot het scherm van de aanvraag zegt dat de handeling klaar is. */
  async #klaar(pagina: Page, bevestiging: RegExp): Promise<void> {
    await pagina.getByRole('status').getByText(bevestiging).waitFor();
  }

  /** De taken uit het blok "Eerst nodig", en wat er bij de toewijzing staat. */
  override async zaak(aanvraag: string): Promise<JeugdzaakVoorDeConsulent> {
    const { pagina } = await this.#overzicht(aanvraag);
    const punten = await pagina
      .getByRole('region', { name: 'Eerst nodig', exact: true })
      .getByRole('listitem')
      .allInnerTexts();
    const taken = punten.flatMap((punt) => {
      const naam = /^[^:]+: ([^.]+)\./.exec(punt.trim())?.[1] ?? punt;
      // Is er nog niets vastgelegd, dan staat de andere ouder er zonder dat er een taak is (R-040).
      const nietVastgelegd = naam === 'andere ouder' && punt.includes('Er is nog niets vastgelegd');
      return GEEN_TAAK.includes(naam) || nietVastgelegd ? [] : [TAKEN[naam] ?? naam];
    });
    const kaart = pagina.getByRole('region', { name: 'Toewijzing aan de aanbieder', exact: true });
    if ((await kaart.count()) === 0) return { taken, toewijzing: null, afrondingen: [] };
    const stand = (await kaart.getByRole('paragraph').first().innerText()).trim();
    return { taken, toewijzing: STANDEN[stand] ?? stand, afrondingen: await afrondingenOp(kaart) };
  }

  override async legUitkomstAndereOuderVast(
    aanvraag: string,
    uitkomst: AndereOuderUitkomst,
    dag: string,
  ): Promise<void> {
    const { pagina } = await this.#overzicht(aanvraag);
    await pagina.getByRole('button', { name: 'Uitkomst over de andere ouder vastleggen', exact: true }).click();
    const formulier = pagina.getByRole('form', { name: 'Uitkomst over de andere ouder', exact: true });
    await formulier.getByRole('radio', { name: metHoofdletter(uitkomst), exact: true }).check();
    await formulier.getByLabel('Dag van het contact', { exact: true }).fill(dag);
    await formulier.getByRole('radio', { name: 'Telefoon', exact: true }).check();
    await formulier.getByRole('button', { name: 'Vastleggen', exact: true }).click();
    await this.#klaar(pagina, /^De uitkomst over de andere ouder is vastgelegd\./);
  }

  /** Van de lijst met besluiten naar het besluit. */
  async #besluitTerVaststelling(aanvraag: string): Promise<Page> {
    const pagina = await this.#open('/jeugd/besluiten');
    await pagina.getByRole('link', { name: await nummerOpHetScherm(pagina, aanvraag), exact: true }).click();
    return pagina;
  }

  /** Het scherm waar de consulent het besluit voorbereidt. */
  async #voorbereiden(aanvraag: string): Promise<Page> {
    const pagina = await this.#open(`${pad('/jeugd/aanvragen', aanvraag)}/besluit`);
    await pagina.getByRole('form', { name: 'Besluit', exact: true }).waitFor();
    return pagina;
  }

  /** Wacht op de zin dat iets is gelukt; anders de reden van de weigering. */
  async #ofWeigering(pagina: Page, gelukt: RegExp): Promise<Geweigerd | null> {
    const status = pagina.getByRole('status').getByText(gelukt);
    // Bij het concept staat de weigering in dezelfde melding, bij de vraag om een reactie in een eigen melding.
    const geweigerd = pagina.getByText(/^(Het besluit|De vraag) is niet (aangeboden|gesteld)\./);
    await status.or(geweigerd).waitFor();
    if (await status.isVisible()) return null;
    const zin = (await geweigerd.innerText()).trim();
    const reden = Object.entries(BIJ_EEN_AFWIJZING).find(([deel]) => zin.includes(deel))?.[1];
    return { geweigerd: reden ?? zin };
  }

  override async bereidAfwijzingVoor(aanvraag: string, steuntOpAfwijkendeGegevens: boolean): Promise<void> {
    await this.bereidBesluitVoor(aanvraag);
    const pagina = await this.#voorbereiden(aanvraag);
    const formulier = pagina.getByRole('form', { name: 'Besluit', exact: true });
    // Het scherm kiest geen uitkomst vooraf (R-093).
    await formulier.getByRole('radio', { name: 'Afwijzen', exact: true }).check();
    await formulier.getByRole('checkbox', { name: 'Het gezin kan het zelf of met anderen oplossen' }).check();
    await formulier.getByRole('radio', { name: steuntOpAfwijkendeGegevens ? 'Ja' : 'Nee', exact: true }).check();
    await formulier.getByLabel('Motivering').fill(TEKSTEN.motivering);
    await formulier.getByRole('button', { name: 'Concept opslaan', exact: true }).click();
    await this.#klaar(pagina, /^Het concept is opgeslagen als versie /);
  }

  override async biedBesluitAan(aanvraag: string): Promise<'aangeboden' | Geweigerd> {
    const pagina = await this.#voorbereiden(aanvraag);
    await pagina.getByRole('button', { name: 'Aanbieden om vast te stellen', exact: true }).click();
    return (await this.#ofWeigering(pagina, /^Het besluit is aangeboden\./)) ?? 'aangeboden';
  }

  override async vraagReactie(
    aanvraag: string,
    { afwijking, uiterlijk }: JeugdreactievraagVoorDeOuder,
  ): Promise<'gevraagd' | Geweigerd> {
    const pagina = await this.#voorbereiden(aanvraag);
    await pagina.getByLabel('Welke gegevens wijken af?').fill(afwijking);
    await pagina.getByLabel('Laatste dag om te reageren').fill(uiterlijk);
    await pagina.getByRole('button', { name: 'Om een reactie vragen', exact: true }).click();
    await pagina.getByRole('button', { name: 'Ja, vraag om een reactie', exact: true }).click();
    return (await this.#ofWeigering(pagina, /^De ouder kan reageren tot en met /)) ?? 'gevraagd';
  }

  override async legReactieVast(aanvraag: string, dag: string, inhoud: string): Promise<void> {
    const pagina = await this.#voorbereiden(aanvraag);
    const formulier = pagina.getByRole('form', { name: 'Reactie vastleggen', exact: true });
    await formulier.getByLabel('Dag waarop de ouder reageerde').fill(dag);
    await formulier.getByRole('radio', { name: 'Per telefoon', exact: true }).check();
    await formulier.getByLabel('Wat zei de ouder?').fill(inhoud);
    await formulier.getByRole('button', { name: 'Reactie vastleggen', exact: true }).click();
    await this.#klaar(pagina, /^De reactie van de ouder is vastgelegd\./);
  }

  override async vraagAanvulling(aanvraag: string, { stukken, uiterlijk }: JeugdaanvulvraagVoorDeOuder): Promise<void> {
    const pagina = await this.#voorbereiden(aanvraag);
    await pagina.locator('summary', { hasText: 'Om een aanvulling van de aanvraag vragen' }).click();
    await pagina.getByLabel('Wat ontbreekt er?').fill(stukken[0] ?? '');
    await pagina.getByLabel('Laatste dag om aan te vullen').fill(uiterlijk);
    await pagina.getByRole('button', { name: 'Om een aanvulling vragen', exact: true }).click();
    await pagina.getByRole('button', { name: 'Ja, vraag om een aanvulling', exact: true }).click();
    await this.#klaar(pagina, /^De ouder kan de aanvraag aanvullen tot en met /);
  }

  override async bereidNietBehandelenVoor(aanvraag: string): Promise<void> {
    const pagina = await this.#voorbereiden(aanvraag);
    const formulier = pagina.getByRole('form', { name: 'Besluit', exact: true });
    await formulier.getByRole('radio', { name: 'Niet behandelen', exact: true }).check();
    await formulier.getByLabel('Motivering').fill(TEKSTEN.motivering);
    await formulier.getByRole('button', { name: 'Concept opslaan', exact: true }).click();
    await this.#klaar(pagina, /^Het concept is opgeslagen als versie /);
  }

  override async besluitTerVaststelling(aanvraag: string): Promise<string> {
    const pagina = await this.#besluitTerVaststelling(aanvraag);
    await pagina.getByRole('region', { name: 'Wat de consulent voorstelt', exact: true }).waitFor();
    return pagina.getByRole('main').innerText();
  }

  /** Houdt er iets tegen, dan staat er waarom, en is er geen knop. Gaat het besluit per post, dan is het nog niet bekendgemaakt. */
  override async stelVast(aanvraag: string): Promise<{ readonly bezwaarTot: string | null } | Geweigerd> {
    const pagina = await this.#besluitTerVaststelling(aanvraag);
    const knop = pagina.getByRole('button', { name: /^Vaststellen( en bekendmaken)?$/ });
    const kanNiet = pagina.getByText(/^Vaststellen kan nu niet\. /);
    await knop.or(kanNiet).waitFor();
    if (await kanNiet.isVisible()) {
      const zin = (await kanNiet.innerText()).trim().replace(/^Vaststellen kan nu niet\. /, '');
      return { geweigerd: REDENEN[zin] ?? zin };
    }
    await knop.click();
    await pagina.getByRole('button', { name: /^Ja, vaststellen( en bekendmaken)?$/ }).click();
    const gelukt = pagina.getByRole('status').getByText(/^Het besluit is vastgesteld/);
    const geweigerd = pagina.getByRole('alert');
    await gelukt.or(geweigerd).waitFor();
    if (await geweigerd.isVisible()) return { geweigerd: (await geweigerd.innerText()).trim() };
    const tekst = (await gelukt.innerText()).trim();
    if (tekst.includes('De consulent verstuurt het per post')) return { bezwaarTot: null };
    return { bezwaarTot: kalenderdatum(/Bezwaar kan tot en met (.+)\.$/.exec(tekst)?.[1] ?? '') };
  }

  override async stuurBesluitTerug(aanvraag: string, reden: string): Promise<void> {
    const pagina = await this.#besluitTerVaststelling(aanvraag);
    await pagina.getByRole('button', { name: 'Terugsturen', exact: true }).click();
    await pagina.getByRole('textbox', { name: 'Reden van het terugsturen' }).fill(reden);
    await pagina.getByRole('button', { name: 'Terugsturen naar de consulent', exact: true }).click();
    await this.#klaar(pagina, /^Het besluit is teruggestuurd naar de consulent\./);
  }

  /** Van de taak naar het scherm van het besluit; daar staat de reden, en daar gaat de brief de deur uit. */
  async #naarHetBesluit(aanvraag: string): Promise<Page> {
    const { pagina } = await this.#overzicht(aanvraag);
    await pagina.getByRole('link', { name: 'Naar het besluit', exact: true }).click();
    return pagina;
  }

  override async redenVanHetTerugsturen(aanvraag: string): Promise<string | null> {
    const pagina = await this.#naarHetBesluit(aanvraag);
    await pagina.getByRole('form', { name: 'Besluit', exact: true }).waitFor();
    const punten = await pagina
      .getByRole('region', { name: 'Eerst nodig', exact: true })
      .getByRole('listitem')
      .allInnerTexts();
    const punt = punten.find((tekst) => /^[^:]+: teruggestuurd op /.test(tekst.trim()));
    if (punt === undefined) return null;
    return (
      /: teruggestuurd op [^.]+\.\s+([\s\S]+?)\s+Pas het concept aan en bied het opnieuw aan\./.exec(punt)?.[1] ?? punt
    );
  }

  override async verstuurBesluitPerPost(aanvraag: string, dag: string): Promise<{ readonly brief: string }> {
    const pagina = await this.#naarHetBesluit(aanvraag);
    await pagina.getByRole('button', { name: 'Brief openen', exact: true }).click();
    const brief = await pagina
      .getByRole('article', { name: 'Besluit op uw aanvraag voor jeugdhulp', exact: true })
      .innerText();
    const formulier = pagina.getByRole('form', { name: 'Verzending', exact: true });
    await formulier.getByLabel('Dag waarop de brief is verstuurd', { exact: true }).fill(dag);
    await formulier.getByRole('button', { name: 'Verzending vastleggen', exact: true }).click();
    await pagina.getByRole('button', { name: 'Ja, het besluit is verstuurd', exact: true }).click();
    await this.#klaar(pagina, /^Vastgelegd: het besluit is verstuurd op /);
    return { brief };
  }

  override async inDeTeamlijst(aanvraag: string): Promise<ZaakInDeTeamlijst | null> {
    const pagina = await this.#open('/jeugd/team');
    const nummer = await nummerOpHetScherm(pagina, aanvraag);
    await pagina.getByRole('searchbox', { name: 'Zoek op zaaknummer' }).fill(nummer);
    const rij = pagina.getByRole('row').filter({ hasText: nummer });
    await rij.waitFor();
    const tekst = await rij.innerText();
    const dag = /\b\d{1,2} [a-z]+ \d{4}\b/.exec(tekst)?.[0];
    return {
      naVerwijzing: tekst.includes('na een verwijzing'),
      uiterlijk: dag === undefined ? null : kalenderdatum(dag),
    };
  }

  override async verzoekZonderZaak(referentie: string): Promise<string | null> {
    const pagina = await this.#open('/jeugd/team');
    const rij = pagina
      .getByRole('table', { name: /^Verzoeken van aanbieders waar geen zaak van kwam/ })
      .getByRole('row')
      .filter({ hasText: referentie });
    await rij.waitFor();
    return (await rij.innerText()).includes('De BRP kent het kind niet.') ? 'kind onbekend' : rij.innerText();
  }

  override async toetsVerwijzing(aanvraag: string, pastBinnenHetContract: boolean): Promise<void> {
    const { pagina } = await this.#overzicht(aanvraag);
    await pagina.getByRole('link', { name: 'Naar de toets', exact: true }).first().click();
    const formulier = pagina.getByRole('form', { name: 'Toets van de verwijzing', exact: true });
    const kies = (vraag: RegExp, antwoord: string) =>
      formulier.getByRole('group', { name: vraag }).getByRole('radio', { name: antwoord, exact: true }).check();
    await kies(/^Waar heeft het kind zijn woonplaats/, 'In deze gemeente');
    await kies(/^Waarop rust dat/, 'Het woonadres van het kind');
    await kies(/^Is er een verwijzing van een arts/, 'Ja');
    await kies(/^Past het verzoek binnen het contract/, pastBinnenHetContract ? 'Ja' : 'Nee');
    await formulier.getByRole('button', { name: 'Toets opslaan', exact: true }).click();
    await this.#klaar(pagina, /^De toets is opgeslagen als versie 1\./);
  }

  override async vraagGezagOp(aanvraag: string): Promise<void> {
    const { pagina } = await this.#overzicht(aanvraag);
    await pagina.getByRole('button', { name: 'Gezag opvragen', exact: true }).click();
    await this.#klaar(pagina, /^Het gezag is vastgesteld\./);
  }

  /** Van de zaak naar het scherm waar de brieven de deur uit gaan. */
  async #brieven(aanvraag: string): Promise<Page> {
    const pagina = await this.#open(`${pad('/jeugd/aanvragen', aanvraag)}/besluit`);
    await pagina.getByRole('region', { name: 'Verzending vastleggen', exact: true }).waitFor();
    return pagina;
  }

  override async openBriefAan(aanvraag: string, ouder: string): Promise<string> {
    const pagina = await this.#brieven(aanvraag);
    await pagina.getByRole('button', { name: new RegExp(`^Brief openen aan ${ouder} `) }).click();
    return pagina.getByRole('article', { name: 'Besluit over jeugdhulp voor uw kind', exact: true }).innerText();
  }

  override async legVerzendingVast(aanvraag: string, dag: string): Promise<'vastgelegd' | Geweigerd> {
    const pagina = await this.#brieven(aanvraag);
    const formulier = pagina.getByRole('form', { name: 'Verzending', exact: true });
    // Zolang er nog een brief dicht is, staat er geen formulier; de weigering van de API toetst de API-run.
    if (await pagina.getByText('Dit kan als je de brief aan elke ouder met gezag hebt geopend.').isVisible()) {
      return { geweigerd: 'brief nog niet geopend' };
    }
    await formulier.getByRole('textbox').or(formulier.locator('input[type=date]')).first().fill(dag);
    await formulier.getByRole('button', { name: 'Verzending vastleggen', exact: true }).click();
    await pagina.getByRole('button', { name: /^Ja, .* is verstuurd$/ }).click();
    await this.#klaar(pagina, /^Vastgelegd: het besluit is verstuurd op /);
    return 'vastgelegd';
  }

  override async legIntrekkenVast(aanvraag: string, dag: string): Promise<'ingetrokken' | Geweigerd> {
    const { pagina } = await this.#overzicht(aanvraag);
    const kaart = pagina.getByRole('region', { name: 'Minder vaak nodig', exact: true });
    await kaart.locator('summary').filter({ hasText: 'Aanvraag intrekken' }).click();
    await kaart.getByLabel('Dag waarop de ouder dit liet weten', { exact: true }).fill(dag);
    await kaart.getByRole('radio', { name: 'Per telefoon', exact: true }).check();
    await kaart.getByRole('button', { name: 'Intrekken vastleggen', exact: true }).click();
    await kaart.getByRole('button', { name: 'Ja, de aanvraag is ingetrokken', exact: true }).click();
    const gelukt = pagina.getByRole('status').getByText(/^Vastgelegd: de aanvraag is ingetrokken op /);
    const geweigerd = pagina.getByText(/^Het intrekken is niet vastgelegd/);
    await gelukt.or(geweigerd).waitFor();
    return (await gelukt.isVisible()) ? 'ingetrokken' : { geweigerd: (await geweigerd.innerText()).trim() };
  }

  /** Het tabblad "Doorsturen of sluiten". Waar iets niet kan, staat er geen formulier; die weigeringen toetsen de API-run en de componenttest. */
  async #zaakeinde(aanvraag: string): Promise<Page> {
    const pagina = await this.#open(`${pad('/jeugd/aanvragen', aanvraag)}/einde`);
    await pagina.getByRole('heading', { level: 1 }).waitFor();
    return pagina;
  }

  override async legWoonplaatsElders(aanvraag: string): Promise<void> {
    const { pagina } = await this.#overzicht(aanvraag);
    await pagina.getByRole('button', { name: 'Woonplaats vastleggen', exact: true }).click();
    const formulier = pagina.getByRole('form', { name: 'Woonplaats van het kind', exact: true });
    await formulier.getByRole('radio', { name: 'In een andere gemeente', exact: true }).check();
    await formulier.getByRole('radio', { name: 'Het woonadres van het kind', exact: true }).check();
    await formulier.getByRole('button', { name: 'Vastleggen', exact: true }).click();
    await this.#klaar(pagina, /^De woonplaats van het kind is vastgelegd\./);
  }

  override async stuurDoor(
    aanvraag: string,
    { naar, op, reden }: Jeugddoorsturing,
  ): Promise<'doorgestuurd' | Geweigerd> {
    const pagina = await this.#zaakeinde(aanvraag);
    const formulier = pagina.getByRole('form', { name: 'Doorsturen vastleggen', exact: true });
    await formulier.getByRole('radio', { name: 'Een andere gemeente', exact: true }).check();
    await formulier.getByLabel('Naam van de gemeente of instantie').fill(naar);
    await formulier.getByLabel('Dag waarop je doorstuurde').fill(op);
    await formulier.getByLabel('Waarom stuurde je door?').fill(reden);
    await formulier.getByRole('button', { name: 'Doorsturen vastleggen', exact: true }).click();
    await pagina.getByRole('button', { name: 'Ja, leg het doorsturen vast', exact: true }).click();
    await this.#klaar(pagina, /^Vastgelegd: de aanvraag is doorgestuurd op /);
    return 'doorgestuurd';
  }

  override async sluitZaak(aanvraag: string, waarom: Jeugdsluitwijze): Promise<string | null> {
    const pagina = await this.#zaakeinde(aanvraag);
    const formulier = pagina.getByRole('form', { name: 'Zaak sluiten', exact: true });
    let andereZaak: string | null = null;
    if (waarom.reden === 'dubbel') {
      andereZaak = await nummerOpHetScherm(pagina, waarom.aanvraagDieDoorloopt);
      await formulier.getByRole('radio', { name: 'Er loopt al een zaak over hetzelfde', exact: true }).check();
      await formulier.getByLabel('Zaaknummer van de zaak die doorloopt').fill(andereZaak);
    } else {
      await formulier.getByRole('radio', { name: 'Het kind is overleden', exact: true }).check();
    }
    await formulier.getByRole('button', { name: 'Zaak sluiten', exact: true }).click();
    await pagina.getByRole('button', { name: 'Ja, sluit de zaak', exact: true }).click();
    await this.#klaar(pagina, /^De zaak is gesloten\./);
    return andereZaak;
  }

  override async heropenZaak(aanvraag: string): Promise<void> {
    const pagina = await this.#zaakeinde(aanvraag);
    await pagina.getByRole('button', { name: 'Zaak weer openen', exact: true }).click();
    await pagina.getByRole('button', { name: 'Ja, open de zaak', exact: true }).click();
    await this.#klaar(pagina, /^De zaak is weer open /);
  }

  override async verstuurToewijzingOpnieuw(aanvraag: string): Promise<void> {
    const { pagina } = await this.#overzicht(aanvraag);
    await pagina.getByRole('button', { name: 'Toewijzing opnieuw versturen', exact: true }).click();
    await pagina
      .getByRole('form', { name: 'Toewijzing opnieuw versturen', exact: true })
      .getByRole('button', { name: 'Nieuw bericht klaarzetten', exact: true })
      .click();
    await this.#klaar(pagina, /^Er staat een nieuw bericht voor de aanbieder klaar/);
  }

  override async rondToewijzingZelfAf(aanvraag: string, { uitkomst, toelichting }: JeugdhulpAfronding): Promise<void> {
    const { pagina } = await this.#overzicht(aanvraag);
    await pagina.getByRole('button', { name: 'Toewijzing zelf afronden', exact: true }).click();
    const formulier = pagina.getByRole('form', { name: 'Toewijzing zelf afronden', exact: true });
    await formulier.getByRole('radio', { name: metHoofdletter(uitkomst), exact: true }).check();
    await formulier.getByRole('textbox', { name: 'Toelichting', exact: true }).fill(toelichting);
    await formulier.getByRole('button', { name: 'Ja, zelf afronden', exact: true }).click();
    await this.#klaar(pagina, /^De toewijzing is afgerond\./);
  }

  /** Op de teamwerkvoorraad van Jeugd; de consulenten op hun synthetische naam, zoals de teamleider ze ziet. */
  override async herverdeel(aanvraag: string, van: string, naar: string): Promise<void> {
    const pagina = await this.#open('/jeugd/team');
    const nummer = await nummerOpHetScherm(pagina, aanvraag);
    await pagina.getByRole('searchbox', { name: 'Zoek op zaaknummer' }).fill(nummer);
    await pagina.getByRole('button', { name: `Herverdelen aanvraag ${nummer}`, exact: true }).click();
    const formulier = pagina.getByRole('form', { name: `Aanvraag ${nummer} herverdelen`, exact: true });
    await formulier.getByText(`Nu bij ${van} Synthetisch.`, { exact: true }).waitFor();
    await formulier
      .getByRole('combobox', { name: 'Consulent', exact: true })
      .selectOption({ label: `${naar} Synthetisch` });
    await formulier.getByRole('combobox', { name: 'Reden', exact: true }).selectOption({ label: 'Afwezig' });
    await formulier.getByRole('button', { name: 'Bevestigen', exact: true }).click();
    await this.#klaar(pagina, new RegExp(`^Aanvraag ${nummer} is toegewezen aan ${naar} Synthetisch\\.`));
  }

  override async dossier(aanvraag: string): Promise<JeugddossierVoorDeConsulent> {
    const { pagina, kaart: overDeAanvraag } = await this.#overzicht(aanvraag);
    // Deze kaart is er pas als het dossier dicht is.
    const dossier = pagina.getByRole('region', { name: 'Dossier en bewaren' });
    const gesloten = await dossier.getByText(/^Het dossier is gesloten op /).isVisible();
    const jaren = await waardeAlsErStaat(dossier, 'Bewaartermijn');
    return {
      gesloten,
      bewaartermijnJaren: jaren === null ? null : Number.parseInt(jaren),
      // Na het sluiten staat de laatste dag voor bezwaar bij het dossier, ervoor bij de aanvraag.
      bezwaarTot: await datumAlsErStaat(gesloten ? dossier : overDeAanvraag, 'Bezwaar kan tot en met'),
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
