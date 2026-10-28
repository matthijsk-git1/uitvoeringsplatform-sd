import { type EigenZaak, GebruikHetPortaal, type UitkomstInzien, type UitkomstMelden } from '../../dsl/poorten.ts';
import { gebruikersnaam, gemeenteVan, legMeldingVast, omgeving } from '../context.ts';
import { token } from './aanmelden.ts';

// API-driver voor het portaal van de inwoner (ADR-0016, ADR-0026): alle HTTP-details staan hier, niet in de DSL.

/** Een synthetische hulpvraag (testen.md); wat erin staat, doet er voor de scenario's niet toe. */
const HULPVRAAG = 'Synthetisch: hulp bij het huishouden na een operatie.';

interface Ingediend {
  id: string;
  meldingsdatum: string;
  bevestiging: {
    onderzoek: { einddatum: string };
    persoonlijkPlan: { totEnMet: string };
    cliëntondersteuning: { uitleg: string };
  };
}

export class GebruikHetPortaalViaDeApi extends GebruikHetPortaal {
  readonly #inwoner: string;

  constructor(inwoner: string) {
    super();
    this.#inwoner = inwoner;
  }

  async #vraag(pad: string, body?: unknown): Promise<Response> {
    const bearer = await token(gemeenteVan(this.#inwoner), gebruikersnaam(this.#inwoner));
    return fetch(new URL(pad, omgeving('API_URL')), {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        authorization: `Bearer ${bearer}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }

  async meld(instemmingPortaal: boolean): Promise<UitkomstMelden> {
    const antwoord = await this.#vraag('/portaal/meldingen', {
      hulpvraag: HULPVRAAG,
      instemmingPortaal,
      melding: { voor: 'zichzelf' },
    });
    // 403: geen inwoner (ADR-0026).
    if (antwoord.status === 403) return 'geweigerd';
    if (antwoord.status !== 201) throw new Error(`POST /portaal/meldingen: onverwacht ${antwoord.status}`);
    const ingediend = (await antwoord.json()) as Ingediend;
    legMeldingVast(ingediend.id);
    return {
      melding: ingediend.id,
      meldingsdatum: ingediend.meldingsdatum,
      onderzoekUiterlijk: ingediend.bevestiging.onderzoek.einddatum,
      planInElkGevalTotEnMet: ingediend.bevestiging.persoonlijkPlan.totEnMet,
      cliëntondersteuning: ingediend.bevestiging.cliëntondersteuning.uitleg,
    };
  }

  async eigenZaken(): Promise<readonly EigenZaak[]> {
    const antwoord = await this.#vraag('/portaal/meldingen');
    if (antwoord.status !== 200) throw new Error(`GET /portaal/meldingen: ${antwoord.status}`);
    const meldingen = (await antwoord.json()) as {
      id: string;
      status: string;
      onderzoekstermijn: { einddatum: string };
    }[];
    return meldingen.map((m) => ({
      melding: m.id,
      status: m.status,
      onderzoekUiterlijk: m.onderzoekstermijn.einddatum,
    }));
  }

  async bekijkEigenMelding(melding: string): Promise<UitkomstInzien> {
    const antwoord = await this.#vraag(`/portaal/meldingen/${encodeURIComponent(melding)}`);
    if (antwoord.status === 200) return 'getoond';
    // 404 is weigeren: niet de cliënt, of onbekend in de eigen gemeente (P3, P6).
    if (antwoord.status === 404) return 'geweigerd';
    throw new Error(`GET /portaal/meldingen/:id: onverwacht ${antwoord.status}`);
  }

  async staatBevestigingBijDeBerichten(melding: string): Promise<boolean> {
    const antwoord = await this.#vraag('/portaal/berichten');
    if (antwoord.status !== 200) throw new Error(`GET /portaal/berichten: ${antwoord.status}`);
    const berichten = (await antwoord.json()) as { melding: string; soort: string }[];
    return berichten.some((b) => b.soort === 'ontvangstbevestiging' && b.melding === melding);
  }
}
