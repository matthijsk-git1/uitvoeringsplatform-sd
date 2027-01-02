import { readFile } from 'node:fs/promises';
import type { BrowserContext, Download, Page } from 'playwright';
import {
  type BeschikkingVoorDeInwoner,
  type BevestigingVanDeAanvraag,
  type BewaartermijnVoorDeInwoner,
  type EigenAanvraag,
  type UitkomstAanvragen,
  type Bestand,
  type Correctie,
  type GeopendBericht,
  type KeuzeVoorDeKennisgeving,
  type EigenZaak,
  GebruikHetPortaal,
  type Raadplegingen,
  type Reactieantwoorden,
  type ReactieOpHetVerslag,
  type RaadplegingVoorDeInwoner,
  type AanvulvraagVoorDeInwoner,
  type Doorsturing,
  type SluitingVoorDeInwoner,
  type ReactievraagVoorDeInwoner,
  type UitkomstInzien,
  type UitkomstKennisgeving,
  type UitkomstMelden,
  type UitkomstReageren,
  type VerslagVoorDeInwoner,
  type ZaakVoorDeInwoner,
} from '../../dsl/poorten.ts';
import { eigenAdres, legIdVast, omgeving } from '../context.ts';
import { leesAanvulvraag } from './aanvulvraag.ts';
import { kalenderdatum } from './datum.ts';
import { nieuweContext, stuurInlogInHetPortaal } from './werk-via-de-browser.ts';

// Browserdriver voor het portaal van de inwoner (ADR-0006, ADR-0026): dezelfde handelingen als de API-driver, via
// het portaal in Chromium, door de BFF van het portaal heen. Zoeken op rol en toegankelijke naam (testen.md); alleen
// het inlogformulier van Keycloak gebruikt de veld-ID's van Keycloak. Het melding-ID staat nergens als tekst op het
// scherm; de driver leest het uit de link naar de melding.

/** Een synthetische hulpvraag (testen.md); wat erin staat, doet er voor de scenario's niet toe. */
const HULPVRAAG = 'Synthetisch: hulp bij het huishouden na een operatie.';

/**
 * De status van een correctieverzoek, zoals het portaal hem begint ("niet overgenomen, met uitleg"); de langste eerst,
 * zodat "niet overgenomen" niet als iets anders telt.
 */
/** De rol en wat zoals "Wie zag mijn gegevens" ze toont (RaadplegingenScherm.tsx), terug naar de woorden van de API. */
const ROL: Readonly<Record<string, RaadplegingVoorDeInwoner['rol']>> = {
  'Consulent Wmo': 'consulent',
  Teamleider: 'teamleider',
  'Medewerker die het besluit controleert': 'toetser',
  'Medewerker die het besluit neemt': 'besluitvormer',
  Automatisch: 'automatisch',
  Beheer: 'beheer',
  'De persoon die namens u meldde': 'melder namens',
  Overig: 'overig',
};
/** Bij een aanvraag voor bijzondere bijstand horen dezelfde woorden bij andere rollen (R-072 van inkomen). */
const ROL_BIJ_BIJSTAND: Readonly<Record<string, RaadplegingVoorDeInwoner['rol']>> = {
  'Consulent bijzondere bijstand': 'inkomensconsulent',
  Teamleider: 'inkomensteamleider',
  'Medewerker die het besluit neemt': 'inkomensbesluitvormer',
  'Medewerker die de betaling regelt': 'uitkeringsadministrateur',
  Automatisch: 'automatisch',
  Beheer: 'beheer',
  Overig: 'overig',
};
/** Bij jeugdhulp ook (R-041 van jeugd). */
const ROL_BIJ_JEUGDHULP: Readonly<Record<string, RaadplegingVoorDeInwoner['rol']>> = {
  'Consulent jeugdhulp': 'jeugdconsulent',
  Teamleider: 'jeugdteamleider',
  'Medewerker die het besluit neemt': 'jeugdbesluitvormer',
  Automatisch: 'automatisch',
  Beheer: 'beheer',
  Overig: 'overig',
};
const BIJ_JEUGDHULP = /^Bij uw aanvraag jeugdhulp voor (.+) van (\d.+)$/;
const BIJ_BIJSTAND = /^Bij uw aanvraag voor bijzondere bijstand van /;
const WAT: Readonly<Record<string, RaadplegingVoorDeInwoner['wat']>> = {
  Bekeken: 'bekeken',
  Vastgelegd: 'vastgelegd',
  Verstrekt: 'verstrekt',
};

/** Eén regel: de rol, "Bekeken, 2 keer", "Waarvoor: …" en zo nodig "Bij uw melding van …", "Bij uw aanvraag voor bijzondere bijstand van …" of "… jeugdhulp voor <voornaam> van …". */
function leesRaadpleging(datum: string, tekst: string): RaadplegingVoorDeInwoner {
  const [rolTekst = '', watRegel = '', waarvoor = '', bij] = tekst
    .split('\n')
    .map((r) => r.trim())
    .filter((r) => r !== '');
  // Bij een verstrekking "Verstrekt aan <aanbieder>, 1 keer" (R-031).
  const watTekst = /^(\p{L}+)(?: aan (.+))?, (\d+) keer$/u.exec(watRegel);
  const bijstand = bij !== undefined && BIJ_BIJSTAND.test(bij);
  const [, voornaam, jeugddatum] = BIJ_JEUGDHULP.exec(bij ?? '') ?? [];
  const rol = (bijstand ? ROL_BIJ_BIJSTAND : jeugddatum ? ROL_BIJ_JEUGDHULP : ROL)[rolTekst];
  const wat = WAT[watTekst?.[1] ?? ''];
  const doel = /^Waarvoor: (.+)$/.exec(waarvoor)?.[1];
  if (!rol || !wat || !watTekst || doel === undefined)
    throw new Error(`Een onbekende regel in Wie zag mijn gegevens: ${rolTekst}`);
  return {
    datum,
    rol,
    wat,
    doel,
    aantal: Number(watTekst[3]),
    meldingsdatum:
      bij === undefined || bijstand || jeugddatum ? null : kalenderdatum(bij.replace(/^Bij uw melding van /, '')),
    ...(watTekst[2] === undefined ? {} : { aanbieder: watTekst[2] }),
    ...(bijstand ? { bijstandsaanvraagdatum: kalenderdatum(bij.replace(BIJ_BIJSTAND, '')) } : {}),
    ...(jeugddatum && voornaam ? { jeugdaanvraagdatum: kalenderdatum(jeugddatum), voornaam } : {}),
  };
}

const STATUSSEN: readonly Correctie['status'][] = ['niet overgenomen', 'verwerkt', 'open'];

/** De letters van de zeven onderwerpen (R-012), in de volgorde van de wet. */
const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const;

/** De antwoorden zoals het portaal ze bij de keuzes toont (VerslagScherm.tsx, R-015). */
const REACTIETEKST: Readonly<Record<string, string>> = {
  klopt: 'Ja, het verslag klopt',
  'klopt niet': 'Nee, het verslag klopt niet',
  eens: 'Ja, ik ben het eens',
  'niet eens': 'Nee, ik ben het niet eens',
  'wil aanvragen': 'Ja, ik wil een aanvraag doen',
  'ziet af': 'Nee, ik doe geen aanvraag',
  'niet opgegeven': 'Niet opgegeven',
};
const antwoordBij = <A extends string>(mogelijk: readonly A[], tekst: string | undefined): A => {
  const antwoord = mogelijk.find((a) => REACTIETEKST[a]?.toLowerCase() === tekst?.trim().toLowerCase());
  if (antwoord === undefined) throw new Error(`Een onbekend antwoord in de reactie: ${tekst}`);
  return antwoord;
};

/**
 * De laatste reactie op deze versie, uit "Uw laatste reactie: …; …; …." in het blok "Uw reactie"; null als die zin er
 * niet staat (nog geen reactie op deze versie).
 */
async function laatsteReactie(pagina: Page): Promise<ReactieOpHetVerslag | null> {
  const zin = pagina
    .getByRole('region', { name: 'Uw reactie' })
    .getByRole('paragraph')
    .filter({ hasText: /^Uw laatste reactie: / });
  if ((await zin.count()) === 0) return null;
  const delen = (await zin.innerText())
    .trim()
    .replace(/^Uw laatste reactie: /, '')
    .replace(/\.$/, '')
    .split('; ');
  return {
    verslag: antwoordBij(['klopt', 'klopt niet'], delen[0]),
    oplossing: antwoordBij(['eens', 'niet eens', 'niet opgegeven'], delen[1]),
    aanvraag: antwoordBij(['wil aanvragen', 'ziet af', 'niet opgegeven'], delen[2]),
  };
}

/** Het laatste deel van een link naar /meldingen/:id. */
const meldingUitLink = (href: string | null): string => {
  const id = /\/meldingen\/([^/?#]+)$/.exec(href ?? '')?.[1];
  if (!id) throw new Error(`Geen link naar een melding: ${href}`);
  return decodeURIComponent(id);
};

/** Het laatste deel van een link naar de inhoud van een document. */
const documentUitLink = (href: string | null): string => {
  const id = /\/documenten\/([^/?#]+)$/.exec(href ?? '')?.[1];
  if (!id) throw new Error(`Geen link naar een document: ${href}`);
  return decodeURIComponent(id);
};

/** De inhoud van een bestand dat de browser opsloeg. */
const inhoudVan = async (download: Download): Promise<Uint8Array> =>
  new Uint8Array(await readFile(await download.path()));

/** De waarde naast een begrip in een gegevenslijst (dt/dd) op de pagina of in een deel ervan. */
const waardeBij = (binnen: Page | ReturnType<Page['locator']>, begrip: string) =>
  binnen
    .getByRole('term')
    .filter({ hasText: new RegExp(`^${begrip}$`) })
    .locator('xpath=following-sibling::dd[1]');

/** De twee zinnen in de kaart Aanvraag bij "mijn zaak": er is een aanvraag, of vaststaat dat er geen is. */
const AANVRAAG_GEDAAN = /^U heeft op .+ aangevraagd\.$/;
const GEEN_AANVRAAG =
  /^(U kunt (nu een aanvraag doen|een aanvraag doen zodra|hier geen aanvraag meer doen)|Wilt u toch verder\?)/;

export class GebruikHetPortaalViaDeBrowser extends GebruikHetPortaal {
  readonly #inwoner: string;
  #pagina: Promise<Page | 'geweigerd'> | undefined;
  #context: BrowserContext | undefined;

  constructor(inwoner: string) {
    super();
    this.#inwoner = inwoner;
  }

  #url(pad: string): string {
    return new URL(pad, omgeving('PORTAAL_URL')).href;
  }

  /**
   * Een eigen browsercontext per actor, ingelogd via het startscherm en Keycloak; één keer per scenario. Bij de
   * inloglimiet van de BFF wacht het inloggen zoals in de werkplek (LES-0011, LES-0016). Weigert de BFF de inlog (geen
   * inwoner, ADR-0026), dan staat dat op het startscherm.
   */
  #ingelogd(): Promise<Page | 'geweigerd'> {
    this.#pagina ??= (async () => {
      this.#context = await nieuweContext();
      const pagina = await stuurInlogInHetPortaal(this.#context, this.#inwoner);
      const uitloggen = pagina.getByRole('button', { name: 'Uitloggen' });
      const geweigerd = pagina.getByRole('status').filter({ hasText: 'Het portaal is voor inwoners' });
      await uitloggen.or(geweigerd).waitFor();
      return (await geweigerd.isVisible()) ? 'geweigerd' : pagina;
    })();
    return this.#pagina;
  }

  async #inwonerPagina(): Promise<Page> {
    const pagina = await this.#ingelogd();
    if (pagina === 'geweigerd') throw new Error(`${this.#inwoner} kon niet inloggen in het portaal`);
    return pagina;
  }

  async meld(instemmingPortaal: boolean): Promise<UitkomstMelden> {
    const ingelogd = await this.#ingelogd();
    if (ingelogd === 'geweigerd') return 'geweigerd';
    const pagina = ingelogd;
    await pagina.goto(this.#url('/melden'));
    await pagina.getByRole('heading', { level: 1, name: 'Uw gegevens' }).waitFor();
    await pagina.getByRole('button', { name: 'Volgende stap' }).click();
    await pagina.getByRole('textbox', { name: 'Waar heeft u hulp bij nodig?' }).fill(HULPVRAAG);
    await pagina.getByRole('button', { name: 'Volgende stap' }).click();
    await pagina.getByRole('heading', { level: 1, name: 'Nakijken en versturen' }).waitFor();
    if (instemmingPortaal) {
      await pagina.getByRole('checkbox', { name: 'Ik ontvang berichten van de gemeente via dit portaal' }).check();
    }
    await pagina.getByRole('button', { name: 'Melding versturen' }).click();
    await pagina.getByRole('heading', { level: 1, name: 'Uw melding is ontvangen' }).waitFor();

    const melding = meldingUitLink(await pagina.getByRole('link', { name: 'Bekijk uw melding' }).getAttribute('href'));
    legIdVast(melding);
    const ondersteuning = pagina
      .getByRole('heading', { level: 2, name: 'Gratis cliëntondersteuning' })
      .locator('xpath=following-sibling::p[1]');
    return {
      melding,
      meldingsdatum: kalenderdatum(await waardeBij(pagina, 'Meldingsdatum').innerText()),
      onderzoekUiterlijk: kalenderdatum(await waardeBij(pagina, 'Onderzoek uiterlijk klaar op').innerText()),
      planInElkGevalTotEnMet: kalenderdatum(
        await waardeBij(pagina, 'Persoonlijk plan in elk geval tot en met').innerText(),
      ),
      cliëntondersteuning: (await ondersteuning.innerText()).trim(),
    };
  }

  /**
   * Het portaal biedt melden namens een ander niet aan (alleen voor zichzelf). Het scenario dat het nodig heeft, staat in
   * ALLEEN_VIA_DE_API (tests/scenarios.ts; besluit van Matthijs, 2026-12-08).
   */
  meldNamens(cliënt: string): Promise<UitkomstMelden> {
    return Promise.reject(
      new Error(`Het portaal biedt melden namens ${cliënt} niet aan; dit scenario loopt alleen via de API`),
    );
  }

  /** Wie zag mijn gegevens (`/raadplegingen`): per dag een kaart met wie, wat, waarvoor en zo nodig de melding (R-024). */
  async raadplegingen(): Promise<Raadplegingen> {
    const pagina = await this.#inwonerPagina();
    await pagina.goto(this.#url('/raadplegingen'));
    const lijst = pagina.getByRole('list', { name: 'Wie uw gegevens zag' });
    const leeg = pagina.getByText('Er staat nog niets in de lijst.');
    const fout = pagina.getByRole('alert');
    await lijst.or(leeg).or(fout).first().waitFor();
    if (await fout.isVisible()) throw new Error(`Wie zag mijn gegevens: ${await fout.innerText()}`);
    if (await leeg.isVisible()) return { regels: [], tekst: '' };
    // Per dag alle regels in één keer als tekst, en daarna hier ontleed: per regel een ronde naar de browser per veld liep
    // bij een inwoner met veel raadplegingen op tot minuten (de job omgeving, 2026-12-09). Per dag een kaart met de datum als
    // kop, en daarin per raadpleging een regel (RaadplegingenScherm.tsx).
    const dagen = lijst.getByRole('listitem').filter({ has: pagina.getByRole('heading', { level: 2 }) });
    const regels: RaadplegingVoorDeInwoner[] = [];
    for (const dag of await dagen.all()) {
      const datum = kalenderdatum(await dag.getByRole('heading', { level: 2 }).innerText());
      for (const tekst of await dag.getByRole('listitem').allInnerTexts()) regels.push(leesRaadpleging(datum, tekst));
    }
    return { regels, tekst: await lijst.innerText() };
  }

  async eigenZaken(): Promise<readonly EigenZaak[]> {
    const pagina = await this.#inwonerPagina();
    await pagina.goto(this.#url('/'));
    const lijst = pagina.getByRole('list', { name: 'Uw meldingen' });
    const geen = pagina.getByText('U heeft nog geen meldingen.');
    await lijst.or(geen).waitFor();
    if (await geen.isVisible()) return [];
    const zaken: EigenZaak[] = [];
    for (const kaart of await lijst.getByRole('listitem').all()) {
      const uiterlijk = waardeBij(kaart, 'Onderzoek uiterlijk klaar op');
      zaken.push({
        melding: meldingUitLink(await kaart.getByRole('link').getAttribute('href')),
        status: (await waardeBij(kaart, 'Status').innerText()).trim(),
        onderzoekUiterlijk: (await uiterlijk.count()) === 0 ? null : kalenderdatum(await uiterlijk.innerText()),
      });
    }
    return zaken;
  }

  async bekijkEigenMelding(melding: string): Promise<UitkomstInzien> {
    const pagina = await this.#inwonerPagina();
    await pagina.goto(this.#url(`/meldingen/${encodeURIComponent(melding)}`));
    const getoond = pagina.getByRole('heading', { level: 1, name: /^Melding van / });
    const geweigerd = pagina.getByRole('alert').filter({ hasText: 'Deze melding is niet gevonden.' });
    await getoond.or(geweigerd).first().waitFor();
    return (await geweigerd.isVisible()) ? 'geweigerd' : 'getoond';
  }

  /**
   * Het verslag zoals de inwoner het leest (R-014): de versie en de dag van verstrekken uit de gegevens bovenaan, en per
   * onderwerp of er iets staat naast de wettekst (de inhoud, of "niet van toepassing" met de reden). Niet de cliënt, of
   * nog niets verstrekt: het portaal zegt "niet gevonden" (de API gaf 404 en schreef een auditregel).
   * `verstrektOp` is alleen de dag (JJJJ-MM-DD): het scherm toont geen uur, en de DSL vergelijkt alleen de dag.
   */
  async leesVerslag(melding: string): Promise<VerslagVoorDeInwoner | 'geweigerd'> {
    const pagina = await this.#inwonerPagina();
    await pagina.goto(this.#url(`/meldingen/${encodeURIComponent(melding)}/verslag`));
    const getoond = pagina.getByRole('heading', { level: 1, name: 'Verslag van het onderzoek' });
    const geweigerd = pagina.getByRole('heading', { level: 1, name: 'Verslag niet gevonden' });
    const fout = pagina.getByRole('alert').filter({ hasText: 'Het verslag kon niet worden opgehaald' });
    await getoond.or(geweigerd).or(fout).first().waitFor();
    if (await geweigerd.isVisible()) return 'geweigerd';
    if (await fout.isVisible()) throw new Error('Het portaal kon het verslag niet ophalen');

    const ingevuld: string[] = [];
    for (const letter of LETTERS) {
      const onderwerp = pagina.getByRole('region', { name: `Onderwerp ${letter}`, exact: true });
      // Elk onderwerp heeft de wettekst als uitleg; ingevuld is er nog een alinea naast.
      const tekst = onderwerp.getByRole('paragraph').filter({ hasNotText: /^Het college onderzoekt / });
      if ((await tekst.count()) > 0) ingevuld.push(letter);
    }
    return {
      versie: Number.parseInt((await waardeBij(pagina, 'Versie').innerText()).trim(), 10),
      verstrektOp: kalenderdatum(await waardeBij(pagina, 'Met u gedeeld op').innerText()),
      ingevuld,
      reactie: await laatsteReactie(pagina),
    };
  }

  /**
   * Reageert in het blok "Uw reactie" (R-015): per vraag het gekozen antwoord, een open vraag blijft leeg. Niet de
   * cliënt of nog niets verstrekt: het portaal toont geen verslag en dus geen formulier, en dat is een weigering. Zonder
   * antwoord over het verslag stuurt het formulier niets en zegt het "Geef aan of het verslag klopt.".
   */
  async reageer(melding: string, antwoorden: Reactieantwoorden): Promise<UitkomstReageren> {
    const pagina = await this.#inwonerPagina();
    await pagina.goto(this.#url(`/meldingen/${encodeURIComponent(melding)}/verslag`));
    const getoond = pagina.getByRole('heading', { level: 1, name: 'Verslag van het onderzoek' });
    const geweigerd = pagina.getByRole('heading', { level: 1, name: 'Verslag niet gevonden' });
    await getoond.or(geweigerd).first().waitFor();
    if (await geweigerd.isVisible()) return 'geweigerd';

    const blok = pagina.getByRole('region', { name: 'Uw reactie' });
    for (const [vraag, antwoord] of [
      ['Klopt het verslag?', antwoorden.verslag],
      ['Bent u het eens met de oplossing?', antwoorden.oplossing],
      ['Wilt u een aanvraag doen?', antwoorden.aanvraag],
    ] as const) {
      if (antwoord === null) continue;
      await blok
        .getByRole('group', { name: vraag })
        .getByRole('radio', { name: REACTIETEKST[antwoord] ?? antwoord, exact: true })
        .check();
    }
    await blok.getByRole('button', { name: 'Reactie versturen' }).click();
    const opgeslagen = blok.getByRole('status').filter({ hasText: 'Uw reactie is opgeslagen.' });
    const fout = blok.getByRole('alert');
    await opgeslagen.or(fout).first().waitFor();
    if (await opgeslagen.isVisible()) return 'gereageerd';
    const tekst = (await fout.first().innerText()).trim();
    if (tekst === 'Geef aan of het verslag klopt.') return 'geweigerd';
    throw new Error(`Reageren lukte niet: ${tekst}`);
  }

  /** Mijn zaak (R-014, R-016): de blokken "Verslag" en "Aanvraag" op de eigen melding. */
  async eigenZaak(melding: string): Promise<ZaakVoorDeInwoner> {
    const pagina = await this.#openZaak(melding);
    if (!pagina) throw new Error(`${this.#inwoner} kan de eigen melding niet openen`);
    const verslag = pagina.getByRole('region', { name: 'Verslag', exact: true });
    const naarHetVerslag = verslag.getByRole('link', { name: 'Bekijk het verslag van het onderzoek' });
    const geenVerslag = verslag.getByText('Er is nog geen verslag.', { exact: true });
    await naarHetVerslag.or(geenVerslag).first().waitFor();
    const aanvraag = (await (await this.#opgehaaldeAanvraag(pagina)).innerText()).trim();
    if (!aanvraag.includes('U kunt nu een aanvraag doen') && !aanvraag.includes('zodra het onderzoek klaar is'))
      throw new Error(`Het blok Aanvraag zegt iets onbekends: ${aanvraag}`);
    return {
      verwijstNaarHetVerslag: await naarHetVerslag.isVisible(),
      aanvragenMogelijk: aanvraag.includes('U kunt nu een aanvraag doen'),
    };
  }

  /**
   * Vraagt een correctie op het verslag (R-017), in het blok "Klopt er iets niet?". Het ID van het nieuwe verzoek staat
   * niet als tekst op het scherm: de driver leest het uit de link die erbij komt, naast de links die er al stonden. Zo
   * rekent hij niet op "het enige" verzoek (LES-0011).
   */
  async vraagCorrectie(melding: string, tekst: string): Promise<string> {
    const pagina = await this.#inwonerPagina();
    await pagina.goto(this.#url(`/meldingen/${encodeURIComponent(melding)}/verslag`));
    await pagina.getByRole('heading', { level: 1, name: 'Verslag van het onderzoek' }).waitFor();
    const blok = pagina.getByRole('region', { name: 'Klopt er iets niet?' });
    const links = blok.getByRole('link', { name: /^Uw correctieverzoek van / });
    const eerder = new Set(await Promise.all((await links.all()).map((l) => l.getAttribute('href'))));

    await blok.getByRole('textbox', { name: 'Wat moet er anders in het verslag?' }).fill(tekst);
    await blok.getByRole('button', { name: 'Correctie vragen' }).click();
    const verstuurd = blok.getByRole('status').filter({ hasText: 'Uw correctieverzoek is verstuurd.' });
    const fout = blok.getByRole('alert');
    await verstuurd.or(fout).first().waitFor();
    if (await fout.first().isVisible())
      throw new Error(`Correctie vragen lukte niet: ${await fout.first().innerText()}`);

    const nieuw = (await Promise.all((await links.all()).map((l) => l.getAttribute('href')))).filter(
      (href) => !eerder.has(href),
    );
    const correctie = /\/correcties\/([^/?#]+)$/.exec(nieuw[0] ?? '')?.[1];
    if (nieuw.length !== 1 || !correctie) throw new Error('Na het vragen staat er geen nieuwe link naar het verzoek');
    return decodeURIComponent(correctie);
  }

  /**
   * Hoe het verzoek is afgehandeld (R-017; GC-061), van het scherm van het verzoek: de status, en bij niet overgenomen
   * de uitleg van de consulent.
   */
  async correctie(melding: string, correctie: string): Promise<Correctie> {
    const pagina = await this.#inwonerPagina();
    await pagina.goto(
      this.#url(`/meldingen/${encodeURIComponent(melding)}/correcties/${encodeURIComponent(correctie)}`),
    );
    const getoond = pagina.getByRole('heading', { level: 1, name: 'Uw correctieverzoek' });
    const nietGevonden = pagina.getByRole('heading', { level: 1, name: 'Correctieverzoek niet gevonden' });
    const fout = pagina.getByRole('alert').filter({ hasText: 'Het correctieverzoek kon niet worden opgehaald' });
    await getoond.or(nietGevonden).or(fout).first().waitFor();
    if (!(await getoond.isVisible())) throw new Error(`${this.#inwoner} kan het correctieverzoek niet bekijken`);

    const statustekst = (await waardeBij(pagina, 'Status').innerText()).trim();
    const status = STATUSSEN.find((s) => statustekst.startsWith(s));
    if (!status) throw new Error(`Een onbekende status van het correctieverzoek: ${statustekst}`);
    const uitleg = pagina
      .getByRole('heading', { level: 2, name: 'Uitleg van de consulent' })
      .locator('xpath=following-sibling::p[1]');
    return { status, uitleg: (await uitleg.count()) === 1 ? (await uitleg.innerText()).trim() : null };
  }

  // Documenten en het persoonlijk plan op de eigen melding (R-018, R-020). Het ID van een document staat niet als tekst
  // op het scherm; de driver leest het uit de link naar de inhoud.

  /** Opent de eigen melding; `undefined` als het portaal zegt dat ze niet gevonden is. */
  async #openZaak(melding: string): Promise<Page | undefined> {
    const pagina = await this.#inwonerPagina();
    await pagina.goto(this.#url(`/meldingen/${encodeURIComponent(melding)}`));
    const getoond = pagina.getByRole('heading', { level: 1, name: /^Melding van / });
    const geweigerd = pagina.getByRole('alert').filter({ hasText: 'Deze melding is niet gevonden.' });
    await getoond.or(geweigerd).first().waitFor();
    return (await geweigerd.isVisible()) ? undefined : pagina;
  }

  /** De links naar de gedeelde documenten, nadat de lijst geladen is. */
  async #documentlinks(pagina: Page): Promise<ReturnType<Page['locator']>> {
    const blok = pagina.getByRole('region', { name: 'Documenten', exact: true });
    const lijst = blok.getByRole('list');
    const geen = blok.getByText('Er zijn nog geen documenten met u gedeeld.');
    const fout = blok.getByRole('alert');
    await lijst.or(geen).or(fout).first().waitFor();
    if (await fout.isVisible()) throw new Error('Het portaal kon de documenten niet ophalen');
    return lijst.getByRole('link');
  }

  async gedeeldeDocumenten(melding: string): Promise<readonly string[]> {
    const pagina = await this.#openZaak(melding);
    if (!pagina) throw new Error(`${this.#inwoner} kan de melding niet bekijken`);
    const links = await this.#documentlinks(pagina);
    return Promise.all((await links.all()).map(async (l) => documentUitLink(await l.getAttribute('href'))));
  }

  /**
   * Haalt het document op zoals de inwoner dat doet: de link bij de melding, en de browser slaat het bestand op (de API
   * geeft het altijd als bijlage). Staat er geen link (niet gedeeld, of niet de eigen melding), dan opent de driver het
   * adres van het document rechtstreeks, zoals met een link die iemand doorstuurde (akkoord Matthijs, 2026-11-25; D2 in
   * plan-werkplek-documenten.md). Zo toetst ook de browserrun de
   * weigering van de API en haar auditregel; "niet gevonden" (404) is geweigerd.
   */
  async haalDocumentOp(melding: string, document: string): Promise<Uint8Array | 'geweigerd'> {
    const pagina = await this.#openZaak(melding);
    if (pagina) {
      const links = await this.#documentlinks(pagina);
      for (const link of await links.all()) {
        if (documentUitLink(await link.getAttribute('href')) !== document) continue;
        const [download] = await Promise.all([pagina.waitForEvent('download'), link.click()]);
        return inhoudVan(download);
      }
    }
    const open = await this.#inwonerPagina();
    const adres = this.#url(
      `/api/portaal/meldingen/${encodeURIComponent(melding)}/documenten/${encodeURIComponent(document)}`,
    );
    const download = open.waitForEvent('download').catch(() => undefined);
    let antwoord: Awaited<ReturnType<Page['goto']>> | undefined;
    try {
      antwoord = await open.goto(adres);
    } catch {
      // Een bijlage opent geen pagina: Chromium begint een download en `goto` breekt af.
    }
    if (antwoord?.status() === 404) return 'geweigerd';
    const gekregen = await download;
    if (gekregen) return inhoudVan(gekregen);
    throw new Error(`Het document ophalen: onverwacht ${antwoord?.status() ?? 'geen antwoord'}`);
  }

  async dienPersoonlijkPlanIn(melding: string, bestand: Bestand): Promise<void> {
    const pagina = await this.#openZaak(melding);
    if (!pagina) throw new Error(`${this.#inwoner} kan de melding niet bekijken`);
    const blok = pagina.getByRole('region', { name: 'Persoonlijk plan' });
    await blok.getByLabel('Kies uw plan').setInputFiles({
      name: bestand.naam,
      mimeType: 'application/pdf',
      buffer: Buffer.from(bestand.inhoud),
    });
    await blok.getByRole('button', { name: 'Plan versturen' }).click();
    const verstuurd = blok.getByRole('status').filter({ hasText: 'Uw persoonlijk plan is verstuurd.' });
    const fout = blok.getByRole('alert').or(blok.getByText('Alleen PDF, JPEG of PNG, hoogstens 5 MB.'));
    await verstuurd.or(fout).first().waitFor();
    if (!(await verstuurd.isVisible()))
      throw new Error(`Het plan is niet verstuurd: ${await fout.first().innerText()}`);
  }

  async ontvangenPersoonlijkePlannen(melding: string): Promise<number> {
    const pagina = await this.#openZaak(melding);
    if (!pagina) throw new Error(`${this.#inwoner} kan de melding niet bekijken`);
    return pagina
      .getByRole('region', { name: 'Persoonlijk plan' })
      .getByText(/^Uw persoonlijk plan is ontvangen op /)
      .count();
  }

  /**
   * Opent de ontvangstbevestigingen, nieuwste eerst, tot die van de melding erbij is. De lijst noemt alleen de dag;
   * welke melding het is, staat in het bericht zelf.
   */
  async staatBevestigingBijDeBerichten(melding: string): Promise<boolean> {
    const pagina = await this.#inwonerPagina();
    await pagina.goto(this.#url('/berichten'));
    await pagina.getByRole('heading', { level: 1, name: 'Berichten van de gemeente' }).waitFor();
    const geen = pagina.getByText('Er zijn nog geen berichten.');
    const links = pagina.getByRole('link', { name: /^Ontvangstbevestiging van (?!uw aanvraag )/ });
    await links.first().or(geen).waitFor();
    const berichten = await Promise.all((await links.all()).map((link) => link.getAttribute('href')));
    for (const bericht of berichten) {
      if (!bericht) continue;
      await pagina.goto(this.#url(bericht));
      const link = pagina.getByRole('link', { name: 'Bekijk uw melding' });
      await link.waitFor();
      if (meldingUitLink(await link.getAttribute('href')) === melding) return true;
    }
    return false;
  }

  // Berichten en de kennisgeving (R-021, ADR-0031), op /berichten en /berichten/:id.

  /**
   * Opent de ontvangstbevestiging van de melding: per link "Ontvangstbevestiging van …" het bericht, tot de link "Bekijk
   * uw melding" naar deze melding wijst. Het ID van het bericht staat in het adres van de pagina.
   */
  async openOntvangstbevestiging(melding: string): Promise<GeopendBericht> {
    const pagina = await this.#inwonerPagina();
    await pagina.goto(this.#url('/berichten'));
    await pagina.getByRole('heading', { level: 1, name: 'Berichten van de gemeente' }).waitFor();
    const links = pagina.getByRole('link', { name: /^Ontvangstbevestiging van (?!uw aanvraag )/ });
    await links.first().or(pagina.getByText('Er zijn nog geen berichten.')).waitFor();
    const adressen = await Promise.all((await links.all()).map((link) => link.getAttribute('href')));
    for (const adres of adressen) {
      if (!adres) continue;
      await pagina.goto(this.#url(adres));
      const link = pagina.getByRole('link', { name: 'Bekijk uw melding' });
      await link.waitFor();
      if (meldingUitLink(await link.getAttribute('href')) !== melding) continue;
      const bericht = decodeURIComponent(/\/berichten\/([^/?#]+)/.exec(adres)?.[1] ?? '');
      return {
        bericht,
        onderzoekUiterlijk: kalenderdatum(await waardeBij(pagina, 'Onderzoek uiterlijk klaar op').innerText()),
        tekst: await pagina.getByRole('main').innerText(),
      };
    }
    throw new Error(`Geen ontvangstbevestiging bij ${melding} in de berichten`);
  }

  // De aanvraag en de beschikking (R-025, R-030; ADR-0037).

  /**
   * Aanvraag doen (`/meldingen/:id/aanvragen`). Kan aanvragen niet (het onderzoek loopt, er is al een aanvraag, of het
   * is niet de eigen melding), dan biedt het scherm het formulier niet aan; die weigeringen toetst de API-driver.
   */
  async vraagAan(melding: string, voorziening: string): Promise<UitkomstAanvragen> {
    const pagina = await this.#inwonerPagina();
    await pagina.goto(this.#url(`/meldingen/${encodeURIComponent(melding)}/aanvragen`));
    const formulier = pagina.getByRole('heading', { level: 1, name: 'Aanvraag doen' });
    const alGedaan = pagina.getByRole('heading', { level: 1, name: 'U heeft al een aanvraag gedaan' });
    const nietGevonden = pagina.getByRole('heading', { level: 1, name: 'Melding niet gevonden' });
    await formulier.or(alGedaan).or(nietGevonden).or(pagina.getByRole('alert')).first().waitFor();
    if (await alGedaan.isVisible()) return { geweigerd: 'al aangevraagd' };
    if (await nietGevonden.isVisible()) return { geweigerd: 'niet gevonden' };
    if (!(await formulier.isVisible()))
      throw new Error(`Aanvraag doen: ${await pagina.getByRole('alert').first().innerText()}`);
    await pagina.getByRole('radio', { name: voorziening, exact: true }).check();
    // Het ID van de aanvraag staat niet op het scherm; de audittrail noemt haar erbij. Uit het antwoord van de BFF.
    const antwoord = pagina
      .waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname.endsWith('/aanvraag'))
      .catch(() => null);
    await pagina.getByRole('button', { name: 'Aanvraag bevestigen' }).click();
    const ontvangen = pagina.getByRole('heading', { level: 1, name: 'Uw aanvraag is ontvangen' });
    const fout = pagina.getByRole('alert').first();
    await ontvangen.or(fout).first().waitFor();
    if (!(await ontvangen.isVisible())) {
      const zin = await fout.innerText();
      // Het scherm bood het formulier aan, maar de API weigerde: intussen veranderd.
      if (/zodra het onderzoek klaar is|nog niet/.test(zin)) return { geweigerd: 'aanvragen nog niet mogelijk' };
      throw new Error(`Aanvraag doen: ${zin}`);
    }
    const aangevraagd = await antwoord;
    if (!aangevraagd || aangevraagd.status() !== 201) throw new Error('Aanvraag doen: geen antwoord met 201');
    const { id, bevestiging } = (await aangevraagd.json()) as { id: string; bevestiging: { aanvraagdatum: string } };
    // Het ID komt van de API: vastleggen, zodat de auditvragen de regels over de aanvraag vinden.
    legIdVast(id);
    return {
      aanvraag: id,
      // De bevestiging toont het tijdstip van ontvangst; de aanvraagdatum zelf staat bij "mijn zaak" (eigenAanvraag).
      aanvraagdatum: bevestiging.aanvraagdatum,
      uitersteDatum: kalenderdatum(await waardeBij(pagina, 'Beslissing uiterlijk op').innerText()),
    };
  }

  /**
   * De kaart Aanvraag bij "mijn zaak", nadat de aanvraag is opgehaald. Tijdens het laden staat geen van beide zinnen
   * er (LES-0030; `AanvraagScherm.test.tsx`).
   */
  async #opgehaaldeAanvraag(pagina: Page): Promise<ReturnType<Page['locator']>> {
    const kaart = pagina.getByRole('region', { name: 'Aanvraag', exact: true });
    const fout = kaart.getByRole('alert');
    await kaart.getByText(AANVRAAG_GEDAAN).or(kaart.getByText(GEEN_AANVRAAG)).or(fout).first().waitFor();
    if (await fout.isVisible()) throw new Error('Het portaal kon de aanvraag niet ophalen');
    return kaart;
  }

  /** De kaart Aanvraag bij "mijn zaak": "U heeft op … … aangevraagd." */
  async eigenAanvraag(melding: string): Promise<EigenAanvraag | null> {
    const pagina = await this.#inwonerPagina();
    await pagina.goto(this.#url(`/meldingen/${encodeURIComponent(melding)}`));
    const kaart = await this.#opgehaaldeAanvraag(pagina);
    const gedaan = kaart.getByText(AANVRAAG_GEDAAN);
    if (!(await gedaan.isVisible())) return null;
    const delen = /^U heeft op (\d{1,2} \p{L}+ \d{4}) (.+) aangevraagd\.$/u.exec((await gedaan.innerText()).trim());
    if (!delen) throw new Error('De kaart Aanvraag noemt de aanvraag niet zoals verwacht');
    const tekst = await kaart.innerText();
    const verstuurd = /is op (\d{1,2} \p{L}+ \d{4}) per post naar u verstuurd\./u.exec(tekst)?.[1];
    const uiterlijk = /De gemeente beslist uiterlijk op (\d{1,2} \p{L}+ \d{4})/u.exec(tekst)?.[1];
    const ingetrokken = /^U heeft deze aanvraag op (\d{1,2} \p{L}+ \d{4}) ingetrokken\./mu.exec(tekst)?.[1];
    return {
      aanvraagdatum: kalenderdatum(delen[1] ?? ''),
      voorziening: delen[2] ?? '',
      besluitVerstuurdOp: verstuurd === undefined ? null : kalenderdatum(verstuurd),
      ingetrokkenOp: ingetrokken === undefined ? null : kalenderdatum(ingetrokken),
      uitersteDatum: uiterlijk === undefined ? null : kalenderdatum(uiterlijk),
    };
  }

  async stemAlsnogIn(melding: string): Promise<void> {
    const pagina = await this.#inwonerPagina();
    await pagina.goto(this.#url(`/meldingen/${encodeURIComponent(melding)}`));
    await pagina.getByRole('button', { name: 'Ik wil berichten in dit portaal krijgen' }).click();
    await pagina.getByRole('status').getByText('Uw keuze is opgeslagen.').waitFor();
  }

  /**
   * Opent het bericht met deze titel dat bij de melding hoort (de link "Bekijk uw melding"), en geeft zijn ID; null
   * als er geen is. De inwoner heeft ook berichten uit eerdere scenario's (LES-0011).
   */
  async #openBerichtBij(melding: string, titel: RegExp): Promise<{ pagina: Page; bericht: string } | null> {
    const pagina = await this.#inwonerPagina();
    await pagina.goto(this.#url('/berichten'));
    await pagina.getByRole('heading', { level: 1, name: 'Berichten van de gemeente' }).waitFor();
    // Elk soort bericht: wie later instemde, heeft een beschikking en geen ontvangstbevestiging (R-025).
    await pagina
      .getByRole('main')
      .getByRole('listitem')
      .getByRole('link')
      .first()
      .or(pagina.getByText('Er zijn nog geen berichten.'))
      .first()
      .waitFor();
    const adressen = await Promise.all(
      (await pagina.getByRole('link', { name: titel }).all()).map((l) => l.getAttribute('href')),
    );
    for (const adres of adressen) {
      if (!adres) continue;
      await pagina.goto(this.#url(adres));
      const link = pagina.getByRole('link', { name: 'Bekijk uw melding' });
      await link.waitFor();
      if (meldingUitLink(await link.getAttribute('href')) !== melding) continue;
      return { pagina, bericht: decodeURIComponent(/\/berichten\/([^/?#]+)/.exec(adres)?.[1] ?? '') };
    }
    return null;
  }

  async bevestigingVanDeAanvraag(melding: string): Promise<BevestigingVanDeAanvraag | null> {
    const geopend = await this.#openBerichtBij(melding, /^Ontvangstbevestiging van uw aanvraag van /);
    if (geopend === null) return null;
    const { pagina, bericht } = geopend;
    return {
      bericht,
      voorziening: (await waardeBij(pagina, 'Aangevraagd').innerText()).trim(),
      uitersteDatum: kalenderdatum(await waardeBij(pagina, 'Beslissing uiterlijk op').innerText()),
    };
  }

  async ingetrokkenVolgensHetBericht(melding: string): Promise<string | null> {
    const geopend = await this.#openBerichtBij(melding, /^Bevestiging: uw aanvraag is ingetrokken van /);
    return geopend === null ? null : kalenderdatum(await waardeBij(geopend.pagina, 'Ingetrokken op').innerText());
  }

  async reactievraagBij(melding: string): Promise<ReactievraagVoorDeInwoner | null> {
    const geopend = await this.#openBerichtBij(melding, /^Vraag om uw reactie van /);
    if (geopend === null) return null;
    const kaart = (naam: string) => geopend.pagina.getByRole('region', { name: naam }).getByRole('paragraph').first();
    const uiterlijk = /tot en met (\d{1,2} \p{L}+ \d{4})/u.exec(await kaart('Hoe kunt u reageren?').innerText())?.[1];
    if (uiterlijk === undefined) throw new Error('De vraag om een reactie noemt geen laatste dag');
    return {
      afwijking: (await kaart('Welke gegevens zijn anders?').innerText()).trim(),
      uiterlijk: kalenderdatum(uiterlijk),
    };
  }

  async doorsturingBij(melding: string): Promise<Doorsturing | null> {
    const geopend = await this.#openBerichtBij(melding, /^Uw zaak is doorgestuurd van /);
    if (geopend === null) return null;
    const { pagina } = geopend;
    return {
      naar: (await waardeBij(pagina, 'Doorgestuurd naar').innerText()).trim(),
      op: kalenderdatum(await waardeBij(pagina, 'Doorgestuurd op').innerText()),
      reden: await this.#alinea(pagina, 'Waarom?', 0),
    };
  }

  async sluitingBij(melding: string): Promise<SluitingVoorDeInwoner | null> {
    const geopend = await this.#openBerichtBij(melding, /^Uw zaak is gesloten van /);
    if (geopend === null) return null;
    const { pagina } = geopend;
    return {
      geslotenOp: kalenderdatum(await waardeBij(pagina, 'Gesloten op').innerText()),
      reden: await this.#alinea(pagina, 'Waarom?', 0),
      daarna: await this.#alinea(pagina, 'Wat gebeurt er nu?', 1),
    };
  }

  async #alinea(pagina: Page, kaart: string, nummer: number): Promise<string> {
    const alinea = pagina.getByRole('region', { name: kaart }).getByRole('paragraph').nth(nummer);
    return (await alinea.innerText()).trim();
  }

  async aanvulvraagBij(melding: string): Promise<AanvulvraagVoorDeInwoner | null> {
    const geopend = await this.#openBerichtBij(melding, /^Vraag om uw aanvraag aan te vullen van /);
    return geopend === null ? null : leesAanvulvraag(geopend.pagina);
  }

  /** Het bericht "Besluit op uw aanvraag": de beslissing, de motivering, de rechtsmiddelen en namens wie. */
  async beschikkingBij(melding: string): Promise<BeschikkingVoorDeInwoner | null> {
    const geopend = await this.#openBerichtBij(melding, /^Besluit op uw aanvraag van /);
    if (geopend === null) return null;
    const { pagina, bericht } = geopend;
    const hoofd = pagina.getByRole('main');
    const alineas = (await hoofd.getByRole('paragraph').allInnerTexts()).map((a) => a.trim());
    const waarom = (
      await pagina.getByRole('region', { name: 'Waarom dit besluit' }).getByRole('paragraph').allInnerTexts()
    ).map((a) => a.trim());
    const bezwaar = (
      await pagina
        .getByRole('region', { name: 'Bent u het niet eens met dit besluit?' })
        .getByRole('paragraph')
        .allInnerTexts()
    ).map((a) => a.trim());
    // De beslissing is de alinea na "Ontvangen op …", vlak voor de gegevenslijst; de ondertekening begint met "Dit
    // besluit is genomen namens".
    const ondertekening = alineas.find((a) => a.startsWith('Dit besluit is genomen namens'));
    const besluit = alineas[alineas.findIndex((a) => a.startsWith('Ontvangen op ')) + 1];
    if (!ondertekening || !besluit || !waarom[0] || !bezwaar[0])
      throw new Error('Het bericht met de beschikking mist een deel');
    return {
      bericht,
      dagtekening: kalenderdatum(await waardeBij(pagina, 'Datum van het besluit').innerText()),
      besluit,
      motivering: waarom[0],
      rechtsmiddelen: bezwaar[0],
      ondertekening,
      tekst: await hoofd.innerText(),
    };
  }

  async probeerBerichtTeOpenen(bericht: string): Promise<UitkomstInzien> {
    const pagina = await this.#inwonerPagina();
    await pagina.goto(this.#url(`/berichten/${encodeURIComponent(bericht)}`));
    // Niet het eigen bericht: de API gaf 404 en het scherm zegt "Bericht niet gevonden". Een andere fout is geen weigering.
    const geweigerd = pagina.getByRole('heading', { level: 1, name: 'Bericht niet gevonden' });
    const fout = pagina.getByRole('alert').filter({ hasText: 'kon niet worden opgehaald' });
    await pagina.getByRole('heading', { level: 1 }).or(fout).first().waitFor();
    if (await geweigerd.isVisible()) return 'geweigerd';
    if (await fout.first().isVisible()) throw new Error(`Het bericht: ${await fout.first().innerText()}`);
    return 'getoond';
  }

  /** De kaart "E-mail als er een bericht klaarstaat": het adres, het vinkje en Opslaan. */
  async #kennisgevingskaart() {
    const pagina = await this.#inwonerPagina();
    await pagina.goto(this.#url('/berichten'));
    const kaart = pagina.getByRole('region', { name: 'E-mail als er een bericht klaarstaat' });
    await kaart.getByRole('button', { name: 'Opslaan' }).waitFor();
    return {
      kaart,
      adres: kaart.getByRole('textbox', { name: 'Uw e-mailadres' }),
      vinkje: kaart.getByRole('checkbox', { name: 'Ik wil een e-mail als er een bericht klaarstaat' }),
    };
  }

  async stelKennisgevingIn(keuze: KeuzeVoorDeKennisgeving): Promise<UitkomstKennisgeving> {
    const { kaart, adres, vinkje } = await this.#kennisgevingskaart();
    await adres.fill(keuze.opEigenAdres ? eigenAdres(this.#inwoner) : '');
    await vinkje.setChecked(keuze.wilKennisgeving);
    await kaart.getByRole('button', { name: 'Opslaan' }).click();
    const opgeslagen = kaart.getByRole('status').filter({ hasText: 'Uw voorkeur is opgeslagen.' });
    const geweigerd = kaart.getByText('Vul een geldig e-mailadres in, of vink de e-mail uit.');
    const fout = kaart.getByRole('alert');
    await opgeslagen.or(geweigerd).or(fout).first().waitFor();
    if (await opgeslagen.isVisible()) return 'ingesteld';
    if (await geweigerd.isVisible()) return 'geweigerd';
    throw new Error(`De keuze voor de e-mail: ${await fout.first().innerText()}`);
  }

  async kennisgeving(): Promise<KeuzeVoorDeKennisgeving> {
    const { adres, vinkje } = await this.#kennisgevingskaart();
    return {
      opEigenAdres: (await adres.inputValue()) === eigenAdres(this.#inwoner),
      wilKennisgeving: await vinkje.isChecked(),
    };
  }

  /**
   * De kaart "Hoe lang bewaart de gemeente uw gegevens?" op "mijn zaak" (R-034, ST8): de vaste zin met het aantal jaren
   * en de grondslag. Zonder kaart (de zaak heeft nog geen categorie) null. Een datum zou er staan zoals het portaal een
   * dag toont ("28 oktober 2041") of als JJJJ-MM-DD.
   */
  async bewaartermijnBij(melding: string): Promise<BewaartermijnVoorDeInwoner | null> {
    const pagina = await this.#openZaak(melding);
    if (!pagina) throw new Error(`${this.#inwoner} kan de eigen melding niet openen`);
    // De zaak staat er in één keer: het antwoord van de API heeft de bewaartermijn al.
    const kaart = pagina.getByRole('region', { name: 'Hoe lang bewaart de gemeente uw gegevens?' });
    if ((await kaart.count()) === 0) return null;
    const tekst = (await kaart.getByRole('paragraph').innerText()).trim();
    const zin = /bewaart de gegevens van deze melding (\d+) jaar\..* Dat staat in de wet: (.+)\.$/s.exec(tekst);
    if (!zin) throw new Error(`De kaart over bewaren zegt iets onbekends: ${tekst}`);
    return {
      jaren: Number(zin[1]),
      grondslag: zin[2] ?? '',
      noemtEenDatum: /\d{1,2} \p{L}+ \d{4}|\d{4}-\d{2}-\d{2}/u.test(tekst),
    };
  }
}
