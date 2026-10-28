import type { BrowserContext, Page } from 'playwright';
import {
  type Correctie,
  type EigenZaak,
  GebruikHetPortaal,
  type UitkomstInzien,
  type UitkomstMelden,
  type VerslagVoorDeInwoner,
} from '../../dsl/poorten.ts';
import { wachtwoord } from '../api/aanmelden.ts';
import { gebruikersnaam, gemeenteVan, legIdVast, omgeving } from '../context.ts';
import { nieuweContext, weergavenaam } from './werk-via-de-browser.ts';

// Browserdriver voor het portaal van de inwoner (ADR-0006, ADR-0026): dezelfde handelingen als de API-driver, via
// het portaal in Chromium, door de BFF van het portaal heen. Zoeken op rol en toegankelijke naam (testen.md); alleen
// het inlogformulier van Keycloak gebruikt de veld-ID's van Keycloak. Het melding-ID staat nergens als tekst op het
// scherm; de driver leest het uit de link naar de melding.

/** Een synthetische hulpvraag (testen.md); wat erin staat, doet er voor de scenario's niet toe. */
const HULPVRAAG = 'Synthetisch: hulp bij het huishouden na een operatie.';

const VERSLAG_ALLEEN_VIA_DE_API = 'Het verslag draait nog alleen via de API (ALLEEN_VIA_DE_API)';

const MAANDEN = [
  'januari',
  'februari',
  'maart',
  'april',
  'mei',
  'juni',
  'juli',
  'augustus',
  'september',
  'oktober',
  'november',
  'december',
];

/** "28 oktober 2026", zoals het portaal een kalenderdatum toont (apps/portaal/src/opmaak.ts) -> "2026-10-28". */
function kalenderdatum(tekst: string): string {
  const delen = /^(\d{1,2}) (\p{L}+) (\d{4})$/u.exec(tekst.trim());
  const maand = delen ? MAANDEN.indexOf(delen[2] ?? '') + 1 : 0;
  if (!delen || maand === 0) throw new Error(`Geen datum zoals het portaal die toont: "${tekst}"`);
  return `${delen[3]}-${String(maand).padStart(2, '0')}-${(delen[1] ?? '').padStart(2, '0')}`;
}

/** Het laatste deel van een link naar /meldingen/:id. */
const meldingUitLink = (href: string | null): string => {
  const id = /\/meldingen\/([^/?#]+)$/.exec(href ?? '')?.[1];
  if (!id) throw new Error(`Geen link naar een melding: ${href}`);
  return decodeURIComponent(id);
};

/** De waarde naast een begrip in een gegevenslijst (dt/dd) op de pagina of in een deel ervan. */
const waardeBij = (binnen: Page | ReturnType<Page['locator']>, begrip: string) =>
  binnen
    .getByRole('term')
    .filter({ hasText: new RegExp(`^${begrip}$`) })
    .locator('xpath=following-sibling::dd[1]');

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
   * Een eigen browsercontext per actor, ingelogd via het startscherm en Keycloak. Weigert de BFF de inlog (geen
   * inwoner, ADR-0026), dan staat dat op het startscherm.
   */
  #ingelogd(): Promise<Page | 'geweigerd'> {
    this.#pagina ??= (async () => {
      this.#context = await nieuweContext();
      const pagina = await this.#context.newPage();
      const gemeente = gemeenteVan(this.#inwoner);
      await pagina.goto(this.#url('/'));
      await pagina.getByRole('link', { name: `Inloggen bij ${weergavenaam(gemeente)}` }).click();
      await pagina.locator('#username').fill(gebruikersnaam(this.#inwoner));
      await pagina.locator('#password').fill(await wachtwoord(gemeente, gebruikersnaam(this.#inwoner)));
      await pagina.locator('#kc-login').click();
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

  async eigenZaken(): Promise<readonly EigenZaak[]> {
    const pagina = await this.#inwonerPagina();
    await pagina.goto(this.#url('/'));
    const lijst = pagina.getByRole('list', { name: 'Uw meldingen' });
    const geen = pagina.getByText('U heeft nog geen meldingen.');
    await lijst.or(geen).waitFor();
    if (await geen.isVisible()) return [];
    const zaken: EigenZaak[] = [];
    for (const kaart of await lijst.getByRole('listitem').all()) {
      zaken.push({
        melding: meldingUitLink(await kaart.getByRole('link').getAttribute('href')),
        status: (await waardeBij(kaart, 'Status').innerText()).trim(),
        onderzoekUiterlijk: kalenderdatum(await waardeBij(kaart, 'Onderzoek uiterlijk klaar op').innerText()),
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

  // Het verslag in het portaal (R-014, R-017). Het scherm bestaat, maar de scenario's erover hebben ook de consulent
  // nodig, en de werkplek heeft nog geen scherm voor het verslag: ze staan in ALLEEN_VIA_DE_API.
  leesVerslag(): Promise<VerslagVoorDeInwoner | 'geweigerd'> {
    throw new Error(VERSLAG_ALLEEN_VIA_DE_API);
  }

  vraagCorrectie(): Promise<string> {
    throw new Error(VERSLAG_ALLEEN_VIA_DE_API);
  }

  correctie(): Promise<Correctie> {
    throw new Error(VERSLAG_ALLEEN_VIA_DE_API);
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
    const links = pagina.getByRole('link', { name: /^Ontvangstbevestiging van / });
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
}
