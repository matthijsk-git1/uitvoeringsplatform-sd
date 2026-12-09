import {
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
  type UitkomstInzien,
  type UitkomstKennisgeving,
  type UitkomstMelden,
  type UitkomstReageren,
  type VerslagVoorDeInwoner,
  type ZaakVoorDeInwoner,
} from '../../dsl/poorten.ts';
import { bsnVan } from '../bsn.ts';
import { eigenAdres, gebruikersnaam, gemeenteVan, legIdVast, omgeving } from '../context.ts';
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

  async #vraag(pad: string, body?: unknown, method: 'POST' | 'PUT' = 'POST'): Promise<Response> {
    const bearer = await token(gemeenteVan(this.#inwoner), gebruikersnaam(this.#inwoner));
    return fetch(new URL(pad, omgeving('API_URL')), {
      method: body === undefined ? 'GET' : method,
      headers: {
        authorization: `Bearer ${bearer}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }

  meld(instemmingPortaal: boolean): Promise<UitkomstMelden> {
    return this.#meld(instemmingPortaal, { voor: 'zichzelf' });
  }

  /** De cliënt bij zijn BSN; het BSN gaat alleen in de body (R-007). */
  meldNamens(cliënt: string, instemmingPortaal: boolean): Promise<UitkomstMelden> {
    return this.#meld(instemmingPortaal, { voor: 'ander', cliënt: { bsn: bsnVan(cliënt) } });
  }

  async #meld(instemmingPortaal: boolean, melding: unknown): Promise<UitkomstMelden> {
    const antwoord = await this.#vraag('/portaal/meldingen', { hulpvraag: HULPVRAAG, instemmingPortaal, melding });
    // 403: geen inwoner (ADR-0026).
    if (antwoord.status === 403) return 'geweigerd';
    if (antwoord.status !== 201) throw new Error(`POST /portaal/meldingen: onverwacht ${antwoord.status}`);
    const ingediend = (await antwoord.json()) as Ingediend;
    legIdVast(ingediend.id);
    return {
      melding: ingediend.id,
      meldingsdatum: ingediend.meldingsdatum,
      onderzoekUiterlijk: ingediend.bevestiging.onderzoek.einddatum,
      planInElkGevalTotEnMet: ingediend.bevestiging.persoonlijkPlan.totEnMet,
      cliëntondersteuning: ingediend.bevestiging.cliëntondersteuning.uitleg,
    };
  }

  async raadplegingen(): Promise<Raadplegingen> {
    const antwoord = await this.#vraag('/portaal/raadplegingen');
    if (antwoord.status !== 200) throw new Error(`GET /portaal/raadplegingen: ${antwoord.status}`);
    const tekst = await antwoord.text();
    return { regels: JSON.parse(tekst) as RaadplegingVoorDeInwoner[], tekst };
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

  async leesVerslag(melding: string): Promise<VerslagVoorDeInwoner | 'geweigerd'> {
    const antwoord = await this.#vraag(`/portaal/meldingen/${encodeURIComponent(melding)}/verslag`);
    // 404: niet de cliënt, of er is nog niets verstrekt (R-014).
    if (antwoord.status === 404) return 'geweigerd';
    if (antwoord.status !== 200) throw new Error(`GET /portaal/meldingen/:id/verslag: ${antwoord.status}`);
    const verslag = (await antwoord.json()) as {
      versie: number;
      verstrektOp: string;
      onderwerpen: { letter: string; inhoud: string | null; nietVanToepassingReden: string | null }[];
      reactie: ReactieOpHetVerslag | null;
    };
    return {
      versie: verslag.versie,
      verstrektOp: verslag.verstrektOp,
      ingevuld: verslag.onderwerpen.filter((o) => o.inhoud || o.nietVanToepassingReden).map((o) => o.letter),
      reactie:
        verslag.reactie === null
          ? null
          : {
              verslag: verslag.reactie.verslag,
              oplossing: verslag.reactie.oplossing,
              aanvraag: verslag.reactie.aanvraag,
            },
    };
  }

  async reageer(melding: string, antwoorden: Reactieantwoorden): Promise<UitkomstReageren> {
    const pad = `/portaal/meldingen/${encodeURIComponent(melding)}/verslag/reactie`;
    // Een vraag die de inwoner openliet, gaat niet mee; de API maakt er "niet opgegeven" van (R-015).
    const body = Object.fromEntries(Object.entries(antwoorden).filter(([, antwoord]) => antwoord !== null));
    const antwoord = await this.#vraag(pad, body);
    if (antwoord.status === 201) return 'gereageerd';
    // 404: niet de cliënt, of niets verstrekt; 422: geen antwoord over het verslag. Beide met een auditregel.
    if (antwoord.status === 404 || antwoord.status === 422) return 'geweigerd';
    throw new Error(`POST ${pad}: onverwacht ${antwoord.status}`);
  }

  async eigenZaak(melding: string): Promise<ZaakVoorDeInwoner> {
    const pad = `/portaal/meldingen/${encodeURIComponent(melding)}`;
    const antwoord = await this.#vraag(pad);
    if (antwoord.status !== 200) throw new Error(`GET ${pad}: ${antwoord.status}`);
    const zaak = (await antwoord.json()) as { verslagVerstrekt: boolean; aanvragenMogelijk: { mogelijk: boolean } };
    return { verwijstNaarHetVerslag: zaak.verslagVerstrekt, aanvragenMogelijk: zaak.aanvragenMogelijk.mogelijk };
  }

  async vraagCorrectie(melding: string, tekst: string): Promise<string> {
    const pad = `/portaal/meldingen/${encodeURIComponent(melding)}/verslag/correcties`;
    const antwoord = await this.#vraag(pad, { tekst });
    if (antwoord.status !== 201) throw new Error(`POST ${pad}: ${antwoord.status}`);
    return ((await antwoord.json()) as { correctieverzoek: string }).correctieverzoek;
  }

  async correctie(melding: string, correctie: string): Promise<Correctie> {
    const pad = `/portaal/meldingen/${encodeURIComponent(melding)}/verslag/correcties/${encodeURIComponent(correctie)}`;
    const antwoord = await this.#vraag(pad);
    if (antwoord.status !== 200) throw new Error(`GET ${pad}: ${antwoord.status}`);
    const { status, uitleg } = (await antwoord.json()) as Correctie;
    return { status, uitleg };
  }

  // Berichten en de kennisgeving (R-021, ADR-0031).

  async openOntvangstbevestiging(melding: string): Promise<GeopendBericht> {
    const lijst = await this.#vraag('/portaal/berichten');
    if (lijst.status !== 200) throw new Error(`GET /portaal/berichten: ${lijst.status}`);
    const berichten = (await lijst.json()) as { id: string; melding: string | null; soort: string }[];
    const gevonden = berichten.find((b) => b.melding === melding && b.soort === 'ontvangstbevestiging');
    if (!gevonden) throw new Error(`Geen ontvangstbevestiging bij ${melding} in de berichten`);
    const antwoord = await this.#vraag(`/portaal/berichten/${encodeURIComponent(gevonden.id)}`);
    if (antwoord.status !== 200) throw new Error(`GET /portaal/berichten/:id: ${antwoord.status}`);
    const tekst = await antwoord.text();
    const { inhoud } = JSON.parse(tekst) as { inhoud: { onderzoek: { einddatum: string } } };
    return { bericht: gevonden.id, onderzoekUiterlijk: inhoud.onderzoek.einddatum, tekst };
  }

  async probeerBerichtTeOpenen(bericht: string): Promise<UitkomstInzien> {
    const antwoord = await this.#vraag(`/portaal/berichten/${encodeURIComponent(bericht)}`);
    if (antwoord.status === 200) return 'getoond';
    // 404: niet het eigen bericht, met een auditregel (R-021).
    if (antwoord.status === 404) return 'geweigerd';
    throw new Error(`GET /portaal/berichten/:id: onverwacht ${antwoord.status}`);
  }

  async stelKennisgevingIn(keuze: KeuzeVoorDeKennisgeving): Promise<UitkomstKennisgeving> {
    const antwoord = await this.#vraag(
      '/portaal/kennisgeving',
      { adres: keuze.opEigenAdres ? eigenAdres(this.#inwoner) : null, wilKennisgeving: keuze.wilKennisgeving },
      'PUT',
    );
    if (antwoord.status === 200) return 'ingesteld';
    // 422: een e-mail willen zonder geldig adres, met een auditregel (R-021).
    if (antwoord.status === 422) return 'geweigerd';
    throw new Error(`PUT /portaal/kennisgeving: onverwacht ${antwoord.status}`);
  }

  async kennisgeving(): Promise<KeuzeVoorDeKennisgeving> {
    const antwoord = await this.#vraag('/portaal/kennisgeving');
    if (antwoord.status !== 200) throw new Error(`GET /portaal/kennisgeving: ${antwoord.status}`);
    const { adres, wilKennisgeving } = (await antwoord.json()) as { adres: string | null; wilKennisgeving: boolean };
    return { opEigenAdres: adres === eigenAdres(this.#inwoner), wilKennisgeving };
  }

  // Documenten en het persoonlijk plan (R-018, R-020).

  async gedeeldeDocumenten(melding: string): Promise<readonly string[]> {
    const pad = `/portaal/meldingen/${encodeURIComponent(melding)}/documenten`;
    const antwoord = await this.#vraag(pad);
    if (antwoord.status !== 200) throw new Error(`GET ${pad}: ${antwoord.status}`);
    return ((await antwoord.json()) as { id: string }[]).map((d) => d.id);
  }

  async haalDocumentOp(melding: string, document: string): Promise<Uint8Array | 'geweigerd'> {
    const antwoord = await this.#vraag(
      `/portaal/meldingen/${encodeURIComponent(melding)}/documenten/${encodeURIComponent(document)}`,
    );
    // 404: niet vrijgegeven, of niet de cliënt (R-018, GC-068).
    if (antwoord.status === 404) return 'geweigerd';
    if (antwoord.status !== 200) throw new Error(`GET /portaal/meldingen/:id/documenten/:doc: ${antwoord.status}`);
    return new Uint8Array(await antwoord.arrayBuffer());
  }

  async dienPersoonlijkPlanIn(melding: string, bestand: Bestand): Promise<void> {
    const pad = `/portaal/meldingen/${encodeURIComponent(melding)}/persoonlijk-plan`;
    const antwoord = await this.#vraag(pad, { inhoud: Buffer.from(bestand.inhoud).toString('base64') });
    if (antwoord.status !== 201) throw new Error(`POST ${pad}: ${antwoord.status}`);
  }

  async ontvangenPersoonlijkePlannen(melding: string): Promise<number> {
    const pad = `/portaal/meldingen/${encodeURIComponent(melding)}`;
    const antwoord = await this.#vraag(pad);
    if (antwoord.status !== 200) throw new Error(`GET ${pad}: ${antwoord.status}`);
    return ((await antwoord.json()) as { persoonlijkPlan: { ontvangen: string[] } }).persoonlijkPlan.ontvangen.length;
  }

  async staatBevestigingBijDeBerichten(melding: string): Promise<boolean> {
    const antwoord = await this.#vraag('/portaal/berichten');
    if (antwoord.status !== 200) throw new Error(`GET /portaal/berichten: ${antwoord.status}`);
    const berichten = (await antwoord.json()) as { melding: string; soort: string }[];
    return berichten.some((b) => b.soort === 'ontvangstbevestiging' && b.melding === melding);
  }
}
