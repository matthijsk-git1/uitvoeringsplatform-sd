import type { Page } from 'playwright';
import type { BijstandBevestigd, Bijstandskeuzes } from '../../dsl/poorten-inkomen.ts';
import { BESLUIT_VAN_DE_RAAD, INGEVULD, VraagBijstandInHetPortaalViaDeApi } from '../api/inkomen-via-de-api.ts';
import { kalenderdatum } from './datum.ts';
import { pad, sessieVan, waardeBij } from './sessie.ts';
import { logInInHetPortaal } from './werk-via-de-browser.ts';

// Browserdriver van Inkomen (ADR-0006): aanvragen, het besluit van de Raad toevoegen, en de eigen aanvraag en het bericht lezen in het portaal.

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

  override async ontvangstbevestigingBij(aanvraag: string) {
    const pagina = await this.#open('/berichten');
    const links = pagina.getByRole('link', {
      name: /^Ontvangstbevestiging van uw aanvraag voor bijzondere bijstand van /,
    });
    await links.first().waitFor();
    // De nieuwste staat bovenaan; Kees kan er uit eerdere runs meer hebben (LES-0011).
    await links.first().click();
    await pagina
      .getByRole('heading', { level: 1, name: 'Uw aanvraag voor bijzondere bijstand is ontvangen' })
      .waitFor();
    const link = await pagina.getByRole('link', { name: 'Bekijk uw aanvraag' }).getAttribute('href');
    return link === pad(EIGEN_AANVRAAG, aanvraag) ? datums(pagina) : null;
  }
}
