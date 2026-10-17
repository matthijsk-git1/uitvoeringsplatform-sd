import {
  type UitkomstInzien,
  type UitkomstOppakken,
  WerkMetHetPlatform,
  type Werkvoorraadregel,
} from '../../dsl/poorten.ts';
import { gebruikersnaam, gemeenteVan, idUitSpecificatie, isVanDitScenario, omgeving, uniekId } from '../context.ts';
import { token } from './aanmelden.ts';

// API-driver (ADR-0016): alle HTTP-details staan hier, niet in de DSL.

interface ApiRegel {
  id: string;
  termijnstatus: string | null;
  uitleg: string;
}

export class WerkMetHetPlatformViaDeApi extends WerkMetHetPlatform {
  readonly #consulent: string;

  constructor(consulent: string) {
    super();
    this.#consulent = consulent;
  }

  async #vraag(pad: string, method = 'GET'): Promise<Response> {
    const bearer = await token(gemeenteVan(this.#consulent), gebruikersnaam(this.#consulent));
    return fetch(new URL(pad, omgeving('API_URL')), { method, headers: { authorization: `Bearer ${bearer}` } });
  }

  async werkvoorraad(peildatum: string | undefined): Promise<readonly Werkvoorraadregel[]> {
    return this.#lijst('/werkvoorraad', peildatum);
  }

  async teamwerkvoorraad(peildatum: string | undefined): Promise<readonly Werkvoorraadregel[]> {
    return this.#lijst('/teamwerkvoorraad', peildatum);
  }

  /** Een werkvoorraad of teamwerkvoorraad; alleen de meldingen van dit scenario. */
  async #lijst(pad: string, peildatum: string | undefined): Promise<readonly Werkvoorraadregel[]> {
    const antwoord = await this.#vraag(peildatum ? `${pad}?peildatum=${peildatum}` : pad);
    if (antwoord.status !== 200) throw new Error(`GET ${pad}: ${antwoord.status}`);
    const { meldingen } = (await antwoord.json()) as { meldingen: ApiRegel[] };
    return meldingen
      .filter((m) => isVanDitScenario(m.id))
      .map((m) => ({ melding: idUitSpecificatie(m.id), termijnstatus: m.termijnstatus, uitleg: m.uitleg }));
  }

  async bekijkMelding(melding: string): Promise<UitkomstInzien> {
    const antwoord = await this.#vraag(`/meldingen/${encodeURIComponent(uniekId(melding))}`);
    if (antwoord.status === 200) return 'getoond';
    // 404 is weigeren (ADR-0015, ADR-0020): onbekend in de eigen gemeente, niet toegewezen of geen consulent.
    if (antwoord.status === 404) return 'geweigerd';
    throw new Error(`GET /meldingen: onverwacht ${antwoord.status}`);
  }

  async pakOp(melding: string): Promise<UitkomstOppakken> {
    const antwoord = await this.#vraag(`/meldingen/${encodeURIComponent(uniekId(melding))}/oppakken`, 'POST');
    if (antwoord.status === 200) return 'opgepakt';
    // 404: niet toegewezen, onbekend of geen consulent (ADR-0015, ADR-0020); 409: kan niet meer (R-004).
    if (antwoord.status === 404 || antwoord.status === 409) return 'geweigerd';
    throw new Error(`POST /meldingen/:id/oppakken: onverwacht ${antwoord.status}`);
  }

  async statusVan(melding: string): Promise<string> {
    const antwoord = await this.#vraag(`/meldingen/${encodeURIComponent(uniekId(melding))}`);
    if (antwoord.status !== 200) throw new Error(`GET /meldingen: ${antwoord.status}`);
    return ((await antwoord.json()) as { status: string }).status;
  }
}
