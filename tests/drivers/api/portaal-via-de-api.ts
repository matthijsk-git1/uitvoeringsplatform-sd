import {
  type Bestand,
  type BeschikkingVoorDeInwoner,
  type BevestigingVanDeAanvraag,
  type BewaartermijnVoorDeInwoner,
  type EigenAanvraag,
  type UitkomstAanvragen,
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
    // 422 met deze reden: de gemeente zette melden namens een ander niet aan (R-007). Elke andere 422 is een fout.
    if (antwoord.status === 422) {
      const { reden } = (await antwoord.json()) as { reden?: string };
      if (reden === 'melden namens een ander kan niet in deze gemeente') return 'geweigerd';
    }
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

  // De aanvraag en de beschikking (R-025, R-030; ADR-0037).

  async vraagAan(melding: string, voorziening: string): Promise<UitkomstAanvragen> {
    const pad = `/portaal/meldingen/${encodeURIComponent(melding)}/aanvraag`;
    // De lijst van de gemeente, zoals het scherm haar ophaalt; de inwoner kiest op naam. Wie de melding niet mag zien,
    // krijgt geen lijst: dan gaat de naam zelf mee, en weigert de API op de melding.
    const lijst = await this.#vraag(pad);
    const voorzieningen =
      lijst.status === 200
        ? ((await lijst.json()) as { voorzieningen: { id: string; naam: string }[] }).voorzieningen
        : [];
    const id = voorzieningen.find((v) => v.naam === voorziening)?.id ?? voorziening;
    const antwoord = await this.#vraag(pad, { voorziening: id });
    if (antwoord.status === 201) {
      const { id: aanvraag, bevestiging } = (await antwoord.json()) as {
        id: string;
        bevestiging: { aanvraagdatum: string; beslistermijn: { einddatum: string } };
      };
      // Het ID komt van de API: vastleggen, zodat de auditvragen de regels over de aanvraag vinden.
      legIdVast(aanvraag);
      return { aanvraag, aanvraagdatum: bevestiging.aanvraagdatum, uitersteDatum: bevestiging.beslistermijn.einddatum };
    }
    // 404: niet de cliënt; 409: er is al een aanvraag; 422: het kan nog niet, met de reden. Elk met een auditregel.
    if (antwoord.status === 404) return { geweigerd: 'niet gevonden' };
    if (antwoord.status === 409) return { geweigerd: 'al aangevraagd' };
    if (antwoord.status === 422) return { geweigerd: ((await antwoord.json()) as { reden: string }).reden };
    throw new Error(`POST ${pad}: onverwacht ${antwoord.status}`);
  }

  async eigenAanvraag(melding: string): Promise<EigenAanvraag | null> {
    const pad = `/portaal/meldingen/${encodeURIComponent(melding)}/aanvraag`;
    const antwoord = await this.#vraag(pad);
    if (antwoord.status !== 200) throw new Error(`GET ${pad}: ${antwoord.status}`);
    const { aanvraag, einde } = (await antwoord.json()) as {
      einde: { soort: string } | null;
      aanvraag: {
        aanvraagdatum: string;
        voorziening: { naam: string };
        beslistermijn: { einddatum: string | null };
        besluit: { bekendgemaaktOp: string; kanaal: 'portaal' | 'post' } | null;
        intrekking: { ingetrokkenOp: string } | null;
      } | null;
    };
    if (aanvraag === null) return null;
    const { aanvraagdatum, voorziening, beslistermijn, besluit, intrekking } = aanvraag;
    const besluitVerstuurdOp = besluit?.kanaal === 'post' ? besluit.bekendgemaaktOp : null;
    const ingetrokkenOp = intrekking?.ingetrokkenOp ?? null;
    return {
      aanvraagdatum,
      voorziening: voorziening.naam,
      besluitVerstuurdOp,
      ingetrokkenOp,
      // Zoals het scherm: na doorsturen of sluiten loopt er geen termijn (R-091 en R-092).
      uitersteDatum: einde === null ? beslistermijn.einddatum : null,
    };
  }

  async stemAlsnogIn(melding: string): Promise<void> {
    const pad = `/portaal/meldingen/${encodeURIComponent(melding)}/aanvraag/instemming`;
    const antwoord = await this.#vraag(pad, {});
    if (antwoord.status !== 204) throw new Error(`POST ${pad}: ${antwoord.status}`);
  }

  /** Het bericht van deze soort bij de melding: het ID en het antwoord als tekst, of null als het er niet is. */
  async #bericht(melding: string, soort: string): Promise<{ id: string; tekst: string } | null> {
    const lijst = await this.#vraag('/portaal/berichten');
    if (lijst.status !== 200) throw new Error(`GET /portaal/berichten: ${lijst.status}`);
    const berichten = (await lijst.json()) as { id: string; melding: string | null; soort: string }[];
    const gevonden = berichten.find((b) => b.melding === melding && b.soort === soort);
    if (!gevonden) return null;
    const antwoord = await this.#vraag(`/portaal/berichten/${encodeURIComponent(gevonden.id)}`);
    if (antwoord.status !== 200) throw new Error(`GET /portaal/berichten/:id: ${antwoord.status}`);
    return { id: gevonden.id, tekst: await antwoord.text() };
  }

  async bevestigingVanDeAanvraag(melding: string): Promise<BevestigingVanDeAanvraag | null> {
    const bericht = await this.#bericht(melding, 'ontvangstbevestiging aanvraag');
    if (bericht === null) return null;
    const { inhoud } = JSON.parse(bericht.tekst) as {
      inhoud: { voorziening: { naam: string }; beslistermijn: { einddatum: string } };
    };
    return { bericht: bericht.id, voorziening: inhoud.voorziening.naam, uitersteDatum: inhoud.beslistermijn.einddatum };
  }

  async beschikkingBij(melding: string): Promise<BeschikkingVoorDeInwoner | null> {
    const bericht = await this.#bericht(melding, 'beschikking');
    if (bericht === null) return null;
    const { inhoud } = JSON.parse(bericht.tekst) as {
      inhoud: { dagtekening: string; besluit: string; motivering: string; rechtsmiddelen: string; namens: string };
    };
    return {
      bericht: bericht.id,
      dagtekening: inhoud.dagtekening,
      besluit: inhoud.besluit,
      motivering: inhoud.motivering,
      rechtsmiddelen: inhoud.rechtsmiddelen,
      ondertekening: inhoud.namens,
      tekst: bericht.tekst,
    };
  }

  async reactievraagBij(melding: string): Promise<ReactievraagVoorDeInwoner | null> {
    const bericht = await this.#bericht(melding, 'reactie gevraagd');
    if (bericht === null) return null;
    const { afwijking, uiterlijk } = (JSON.parse(bericht.tekst) as { inhoud: ReactievraagVoorDeInwoner }).inhoud;
    return { afwijking, uiterlijk };
  }

  async doorsturingBij(melding: string): Promise<Doorsturing | null> {
    const bericht = await this.#bericht(melding, 'doorgestuurd');
    if (bericht === null) return null;
    const { inhoud } = JSON.parse(bericht.tekst) as {
      inhoud: { naar: string; doorgestuurdOp: string; reden: string };
    };
    return { naar: inhoud.naar, op: inhoud.doorgestuurdOp, reden: inhoud.reden };
  }

  async sluitingBij(melding: string): Promise<SluitingVoorDeInwoner | null> {
    const bericht = await this.#bericht(melding, 'zaak gesloten');
    if (bericht === null) return null;
    const { geslotenOp, reden, daarna } = (JSON.parse(bericht.tekst) as { inhoud: SluitingVoorDeInwoner }).inhoud;
    return { geslotenOp, reden, daarna };
  }

  async aanvulvraagBij(melding: string): Promise<AanvulvraagVoorDeInwoner | null> {
    const bericht = await this.#bericht(melding, 'aanvulling gevraagd');
    if (bericht === null) return null;
    const { stukken, uiterlijk } = (JSON.parse(bericht.tekst) as { inhoud: AanvulvraagVoorDeInwoner }).inhoud;
    return { stukken, uiterlijk };
  }

  async ingetrokkenVolgensHetBericht(melding: string): Promise<string | null> {
    const bericht = await this.#bericht(melding, 'aanvraag ingetrokken');
    if (bericht === null) return null;
    return (JSON.parse(bericht.tekst) as { inhoud: { ingetrokkenOp: string } }).inhoud.ingetrokkenOp;
  }

  async staatBevestigingBijDeBerichten(melding: string): Promise<boolean> {
    const antwoord = await this.#vraag('/portaal/berichten');
    if (antwoord.status !== 200) throw new Error(`GET /portaal/berichten: ${antwoord.status}`);
    const berichten = (await antwoord.json()) as { melding: string; soort: string }[];
    return berichten.some((b) => b.soort === 'ontvangstbevestiging' && b.melding === melding);
  }

  // R-034, ST8: "mijn zaak" zegt hoe lang de gemeente bewaart en op grond waarvan, zonder datum.
  async bewaartermijnBij(melding: string): Promise<BewaartermijnVoorDeInwoner | null> {
    const pad = `/portaal/meldingen/${encodeURIComponent(melding)}`;
    const antwoord = await this.#vraag(pad);
    if (antwoord.status !== 200) throw new Error(`GET ${pad}: ${antwoord.status}`);
    const { bewaartermijn } = (await antwoord.json()) as {
      bewaartermijn: { jaren: number; grondslag: string } | null;
    };
    if (bewaartermijn === null) return null;
    return {
      jaren: bewaartermijn.jaren,
      grondslag: bewaartermijn.grondslag,
      // De API geeft alleen de termijn en de grondslag; een datum zou een eigen veld of een waarde JJJJ-MM-DD zijn.
      noemtEenDatum: /\d{4}-\d{2}-\d{2}/.test(JSON.stringify(bewaartermijn)),
    };
  }
}
