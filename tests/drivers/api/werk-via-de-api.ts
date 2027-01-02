import {
  type Beheerweigering,
  type BewaringVanDeZaak,
  type UitkomstOordeel,
  type UitzonderingVanDeZaak,
  type ZaakOpDeVernietigingslijst,
  type AfgerondeZaak,
  type Afwijzingsconcept,
  type AanvulvraagVoorDeInwoner,
  type Doorsturing,
  type Sluitwijze,
  type BesluitInDeLijst,
  type BesluitVoorDeToets,
  type Conceptstand,
  type UitkomstAanvragen,
  type UitkomstBesluit,
  type DocumentBijDeMelding,
  type EigenTeam,
  type Teamrol,
  type InrichtingVanDeGemeente,
  type Teamwijziging,
  type TeamVoorDeBeheerder,
  type Controlewoord,
  type OpenVoorstel,
  type Voorstelonderwerp,
  type VoorstelVoorDeBeheerder,
  type UitkomstBeheer,
  type Verdeelwoord,
  type Verdeling,
  type Documentsoort,
  type Herkomst,
  type Formuliergebruik,
  type NieuwContactmoment,
  type NieuwDocument,
  type ReactieOpHetVerslag,
  type ReactievraagVoorDeInwoner,
  type RedenGeenDubbele,
  type RetourtaakInMijnTaken,
  type UitkomstOpnieuwVersturen,
  type ZaakVoorDeConsulent,
  type UitkomstVerwerkenZoalsGeopend,
  type VerschilInEenOnderwerp,
  type Taak,
  type UitkomstToevoegen,
  type UitkomstVrijgeven,
  type UitkomstAfhandelen,
  type UitkomstHerverdelen,
  type UitkomstNaarAnderTeam,
  type UitkomstAfwezigheid,
  type UitkomstOverdragen,
  type UitkomstInzien,
  type UitkomstOppakken,
  type UitkomstRegistreren,
  type UitkomstVastleggen,
  type UitkomstVerstrekken,
  type VergelekenPersonen,
  WerkMetHetPlatform,
  type StapVanHetTeam,
  type Werkvoorraadregel,
  type ZaakInDeStap,
} from '../../dsl/poorten.ts';
import {
  apiId,
  dagInNederland,
  dagUitSpecificatie,
  gebruikersnaam,
  gemeenteVan,
  geplandeOndertekeningen,
  geplandeProducten,
  gedaneVoorstellen,
  gewijzigdeControles,
  gewijzigdeSignaalgrenzen,
  nieuweAanbieders,
  idUitSpecificatie,
  isVanDitScenario,
  idVanTeam,
  idVanTeamOfPortaalteam,
  legIdVast,
  maandInNederland,
  legTeamIdVast,
  omgeving,
  SCENARIOWIJK,
  teamBijId,
  teamnaam,
  uniekId,
} from '../context.ts';
import { randomUUID } from 'node:crypto';
import { bsnBij } from '../bsn.ts';
import { idsBij } from '../database/zaaknummers.ts';
import { stapcode, stapnaam } from '../stapnamen.ts';
import { gebruikerId, token, wieIs } from './aanmelden.ts';

// API-driver (ADR-0016): alle HTTP-details staan hier, niet in de DSL.

interface ApiRegel {
  id: string;
  termijnstatus: string | null;
  uitleg: string;
  einddatum: string | null;
  termijn: string | null;
  wachtOp: string;
}

/** De bewaring zoals de API haar bij een zaak en op de vernietigingslijst geeft (R-034, R-035). */
interface BewaringVanDeApi {
  categorie: { nummer: string };
  grondslag: string;
  laatsteWijziging: string;
  vroegsteDagVanVernietigen: string;
}

const bewaringUit = (b: BewaringVanDeApi): BewaringVanDeZaak => ({
  categorie: b.categorie.nummer,
  grondslag: b.grondslag,
  laatsteWijziging: b.laatsteWijziging,
  vroegsteDagVanVernietigen: b.vroegsteDagVanVernietigen,
});

/** Wat de driver leest van `GET /vernietigingslijst/uitgezonderd` (R-035, GC-267). */
interface UitgezonderdeZaakVanDeApi {
  zaak: string;
  uitgezonderdTotEnMet: string;
  reden: string;
  uitzondering: number;
}

/** Wat de driver leest van `GET /meldingen/:id/beschikking` als er een aanvraag is. */
interface BeschikkingVanDeApi {
  stand: string | null;
  concept: { versie: number } | null;
  vast: { verslag: { versie: number } | null };
  teruggestuurd: { reden: string } | null;
}

/** De wijzigingen van een lidmaatschap in de woorden van de specificatie (AUD-075); de rest is "iets anders". */
const WAT: Readonly<Record<string, Teamwijziging['wat']>> = {
  'lid toegevoegd': 'lid toegevoegd',
  'lidmaatschap beeindigd': 'lidmaatschap beëindigd',
};

/** Een toekenning met elk verplicht deel (R-028); synthetisch, met vaste datums. */
const TOEKENNING = {
  ingangsdatum: '2027-01-04',
  einddatum: '2027-12-31',
  omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
} as const;

export class WerkMetHetPlatformViaDeApi extends WerkMetHetPlatform {
  readonly #consulent: string;

  constructor(consulent: string) {
    super();
    this.#consulent = consulent;
  }

  async #vraag(pad: string, method = 'GET', body?: unknown): Promise<Response> {
    const bearer = await token(gemeenteVan(this.#consulent), gebruikersnaam(this.#consulent));
    return fetch(new URL(pad, omgeving('API_URL')), {
      method,
      headers: {
        authorization: `Bearer ${bearer}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }

  /** Via de API is er geen werkplek om te openen; alleen het token, zoals bij elke aanroep. */
  async meldAan(): Promise<void> {
    await token(gemeenteVan(this.#consulent), gebruikersnaam(this.#consulent));
  }

  async werkvoorraad(peildatum: string | undefined): Promise<readonly Werkvoorraadregel[]> {
    return this.#lijst('/werkvoorraad', peildatum);
  }

  async teamwerkvoorraad(peildatum: string | undefined): Promise<readonly Werkvoorraadregel[]> {
    return this.#lijst('/teamwerkvoorraad', peildatum);
  }

  async stappenVanHetTeam(team: string, peildatum: string | undefined): Promise<readonly StapVanHetTeam[]> {
    const pad = `/teamwerkvoorraad/stappen${peildatum ? `?peildatum=${peildatum}` : ''}`;
    const antwoord = await this.#vraag(pad);
    if (antwoord.status !== 200) throw new Error(`GET ${pad}: ${antwoord.status}`);
    const { teams } = (await antwoord.json()) as { teams: { id: string; stappen: StapVanHetTeam[] }[] };
    const gevonden = teams.find((t) => t.id === idVanTeam(team));
    if (!gevonden) throw new Error(`${team} staat er niet bij`);
    return gevonden.stappen.map(({ stap, aantal, langstWachtend, duurde }) => ({
      stap: stapnaam(stap),
      aantal,
      langstWachtend,
      duurde: duurde && { meestal: duurde.meestal, negenVanTien: duurde.negenVanTien },
    }));
  }

  async zakenInDeStap(
    team: string,
    stap: string,
    peildatum: string | undefined,
  ): Promise<readonly ZaakInDeStap[] | 'geweigerd'> {
    const pad = `/teams/${idVanTeam(team)}/stappen/${stapcode(stap)}${peildatum ? `?peildatum=${peildatum}` : ''}`;
    const antwoord = await this.#vraag(pad);
    // 403: geen teamleider. 404: niet de teamleider van dit team, of het team is van een andere gemeente (R-022, R-083).
    if (antwoord.status === 403 || antwoord.status === 404) return 'geweigerd';
    if (antwoord.status !== 200) throw new Error(`GET ${pad}: ${antwoord.status}`);
    const { zaken } = (await antwoord.json()) as { zaken: { zaaknummer: string; dagen: number }[] };
    const ids = await idsBij(
      gemeenteVan(this.#consulent),
      zaken.map((z) => z.zaaknummer),
    );
    return zaken.map((z) => ({
      melding: idUitSpecificatie(ids.get(z.zaaknummer) ?? ''),
      dagen: z.dagen,
      tekst: JSON.stringify(z),
    }));
  }

  async ligtDoorDeWijkBijHetTeam(melding: string): Promise<boolean> {
    const antwoord = await this.#vraag('/teamwerkvoorraad');
    if (antwoord.status !== 200) throw new Error(`GET /teamwerkvoorraad: ${antwoord.status}`);
    const { meldingen } = (await antwoord.json()) as { meldingen: { id: string; waaromBijTeam: string | null }[] };
    const regel = meldingen.find((m) => m.id === apiId(melding));
    if (regel === undefined) throw new Error(`${melding} staat niet in de teamwerkvoorraad`);
    return regel.waaromBijTeam === 'wijk';
  }

  /** Een werkvoorraad of teamwerkvoorraad; alleen de meldingen van dit scenario. */
  async #lijst(pad: string, peildatum: string | undefined): Promise<readonly Werkvoorraadregel[]> {
    const antwoord = await this.#vraag(peildatum ? `${pad}?peildatum=${peildatum}` : pad);
    if (antwoord.status !== 200) throw new Error(`GET ${pad}: ${antwoord.status}`);
    const { meldingen } = (await antwoord.json()) as { meldingen: ApiRegel[] };
    return meldingen
      .filter((m) => isVanDitScenario(m.id))
      .map((m) => ({
        melding: idUitSpecificatie(m.id),
        termijnstatus: m.termijnstatus,
        uitleg: m.uitleg,
        einddatum: m.einddatum,
        termijn: m.termijn ?? null,
        wachtOp: m.wachtOp,
        tekst: JSON.stringify(m),
      }));
  }

  async afgerondeZaken(): Promise<readonly AfgerondeZaak[]> {
    const antwoord = await this.#vraag('/werkvoorraad/afgerond');
    if (antwoord.status !== 200) throw new Error(`GET /werkvoorraad/afgerond: ${antwoord.status}`);
    const { zaken } = (await antwoord.json()) as { zaken: { id: string; afgerondOp: string; wijze: string }[] };
    return zaken
      .filter((z) => isVanDitScenario(z.id))
      .map(({ id, afgerondOp, wijze }) => ({ melding: idUitSpecificatie(id), afgerondOp, wijze }));
  }

  async bekijkMelding(melding: string): Promise<UitkomstInzien> {
    // Een melding uit de specificatie ("M-1") of uit het portaal (bij haar ID van de API).
    const antwoord = await this.#vraag(`/meldingen/${encodeURIComponent(apiId(melding))}`);
    if (antwoord.status === 200) return 'getoond';
    // 404 is weigeren (ADR-0015, ADR-0020): onbekend in de eigen gemeente, niet toegewezen of geen consulent.
    if (antwoord.status === 404) return 'geweigerd';
    throw new Error(`GET /meldingen: onverwacht ${antwoord.status}`);
  }

  async zaak(melding: string, peildatum: string | undefined): Promise<ZaakVoorDeConsulent | 'geweigerd'> {
    const pad = `/meldingen/${encodeURIComponent(apiId(melding))}`;
    const antwoord = await this.#vraag(peildatum ? `${pad}?peildatum=${peildatum}` : pad);
    if (antwoord.status === 404) return 'geweigerd';
    if (antwoord.status !== 200) throw new Error(`GET /meldingen/:id: onverwacht ${antwoord.status}`);
    const tekst = await antwoord.text();
    const zaak = JSON.parse(tekst) as {
      cliënt: { naam: string | null; geboortedatum: string | null };
      hulpvraag: string | null;
      einddatum: string | null;
      onderzoek: { dag: string | null; binnenTermijn: 'ja' | 'nee' | null };
      bewaring: BewaringVanDeApi | null;
    };
    return {
      cliënt: { naam: zaak.cliënt.naam, geboortedatum: zaak.cliënt.geboortedatum },
      hulpvraag: zaak.hulpvraag,
      einddatum: zaak.einddatum,
      onderzoek: { dag: zaak.onderzoek.dag, binnenTermijn: zaak.onderzoek.binnenTermijn },
      tekst,
      bewaring: zaak.bewaring === null ? null : bewaringUit(zaak.bewaring),
    };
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

  // Het verslag (R-012, R-014, R-017). Deze meldingen deed een inwoner in het portaal; ze heten bij hun ID van de API.

  async vulVerslagIn(melding: string, letters: readonly string[]): Promise<void> {
    const pad = `/meldingen/${encodeURIComponent(melding)}/verslag`;
    const geopend = await this.#vraag(pad);
    if (geopend.status !== 200) throw new Error(`GET ${pad}: ${geopend.status}`);
    const { conceptversie } = (await geopend.json()) as { conceptversie: number | null };
    const antwoord = await this.#vraag(pad, 'PUT', { conceptversie, onderwerpen: letters.map((l) => onderwerp(l)) });
    if (antwoord.status !== 200) throw new Error(`PUT ${pad}: ${antwoord.status}`);
  }

  async reactieOpDeNieuwsteVersie(melding: string): Promise<ReactieOpHetVerslag | null> {
    const pad = `/meldingen/${encodeURIComponent(melding)}/verslag`;
    const antwoord = await this.#vraag(pad);
    if (antwoord.status !== 200) throw new Error(`GET ${pad}: ${antwoord.status}`);
    const { versies } = (await antwoord.json()) as {
      versies: { versie: number; reactie: ReactieOpHetVerslag | null }[];
    };
    const nieuwste = [...versies].sort((a, b) => b.versie - a.versie)[0];
    if (!nieuwste) throw new Error(`Het verslag bij ${melding} heeft geen verstrekte versie`);
    if (nieuwste.reactie === null) return null;
    const { verslag, oplossing, aanvraag } = nieuwste.reactie;
    return { verslag, oplossing, aanvraag };
  }

  /**
   * Het `bijgewerkt` van het concept zoals de consulent het ziet als hij het verslag opent, zoals de werkplek dat doet
   * voor delen of verwerken (besluit B5, #257); null als hij het niet mag zien of er nog niets is opgeslagen.
   */
  async #gezien(melding: string): Promise<string | null> {
    const antwoord = await this.#vraag(`/meldingen/${encodeURIComponent(melding)}/verslag`);
    if (antwoord.status !== 200) return null;
    return ((await antwoord.json()) as { bijgewerkt: string | null }).bijgewerkt;
  }

  async verstrekVerslag(melding: string): Promise<UitkomstVerstrekken> {
    return this.#verstrek(melding, await this.#gezien(melding));
  }

  // Versies van het verslag (R-014, R-017; besluit B5, #273). `openVerslag` onthoudt het `bijgewerkt` zoals de
  // consulent het zag; verstrekken en verwerken "zoals geopend" sturen dat mee, ook als het concept daarna elders
  // opnieuw is opgeslagen.
  readonly #geopend = new Map<string, string | null>();

  async openVerslag(melding: string): Promise<void> {
    const antwoord = await this.#vraag(`/meldingen/${encodeURIComponent(melding)}/verslag`);
    if (antwoord.status !== 200) throw new Error(`GET /meldingen/:id/verslag: ${antwoord.status}`);
    this.#geopend.set(melding, ((await antwoord.json()) as { bijgewerkt: string | null }).bijgewerkt);
  }

  #zoalsGeopend(melding: string): string | null {
    if (!this.#geopend.has(melding)) throw new Error(`Het verslag bij ${melding} is niet geopend`);
    return this.#geopend.get(melding) ?? null;
  }

  verstrekZoalsGeopend(melding: string): Promise<UitkomstVerstrekken> {
    return this.#verstrek(melding, this.#zoalsGeopend(melding));
  }

  async verwerkCorrectieZoalsGeopend(melding: string, correctie: string): Promise<UitkomstVerwerkenZoalsGeopend> {
    const antwoord = await this.#vraag(
      `/meldingen/${encodeURIComponent(melding)}/verslag/correcties/${encodeURIComponent(correctie)}/verwerken`,
      'POST',
      { onderwerpen: LETTERS.map((l) => onderwerp(l, l === 'a')), bijgewerkt: this.#zoalsGeopend(melding) },
    );
    if (antwoord.status === 409 && (await conceptVeranderd(antwoord))) return 'concept veranderd';
    return afhandeling(antwoord);
  }

  async verschillenIn(melding: string, versie: number): Promise<readonly VerschilInEenOnderwerp[] | 'geweigerd'> {
    const pad = `/meldingen/${encodeURIComponent(melding)}/verslag/versies/${versie}/verschillen`;
    const antwoord = await this.#vraag(pad);
    if (antwoord.status === 404) return 'geweigerd';
    if (antwoord.status !== 200) throw new Error(`GET ${pad}: ${antwoord.status}`);
    const { onderwerpen } = (await antwoord.json()) as {
      onderwerpen: (
        | { letter: string; stand: 'ongewijzigd' }
        | { letter: string; stand: 'gewijzigd'; vorige: { inhoud: string | null }; nieuwe: { inhoud: string | null } }
      )[];
    };
    return onderwerpen.map((o) =>
      o.stand === 'gewijzigd'
        ? { letter: o.letter, veranderd: true, vorige: o.vorige.inhoud, nieuwe: o.nieuwe.inhoud }
        : { letter: o.letter, veranderd: false, vorige: null, nieuwe: null },
    );
  }

  async #verstrek(melding: string, bijgewerkt: string | null): Promise<UitkomstVerstrekken> {
    const antwoord = await this.#vraag(`/meldingen/${encodeURIComponent(melding)}/verslag/verstrekken`, 'POST', {
      bijgewerkt,
    });
    if (antwoord.status === 200) {
      const verstrekt = (await antwoord.json()) as { verslag: string; verstrektOp: string };
      legIdVast(verstrekt.verslag);
      return { verslag: verstrekt.verslag, verstrektOp: verstrekt.verstrektOp };
    }
    // 404: geen toegang (ADR-0020). 422 noemt de reden als veld, en bij een leeg onderwerp de lege letters
    // (ADR-0028, aanvulling 2026-11-14); de zin in `message` leest de driver niet.
    if (antwoord.status === 404) return { geweigerd: 'geen toegang' };
    // B5: het concept is opgeslagen na wat de consulent zag (409 met de reden als veld).
    if (antwoord.status === 409 && (await conceptVeranderd(antwoord))) return { geweigerd: 'concept veranderd' };
    if (antwoord.status === 422) {
      const { reden, leeg } = (await antwoord.json()) as { reden?: unknown; leeg?: unknown };
      if (reden === 'leeg onderwerp' && Array.isArray(leeg) && leeg.every((l) => typeof l === 'string')) {
        return { geweigerd: 'leeg onderwerp', leeg };
      }
      if (reden === 'geen instemming') return { geweigerd: 'geen instemming' };
      // Een vaste waarde, geen inhoud: veilig in de foutmelding, en de falende specificatie zegt dan waarom.
      throw new Error(`POST /meldingen/:id/verslag/verstrekken: onverwacht 422, reden ${JSON.stringify(reden)}`);
    }
    throw new Error(`POST /meldingen/:id/verslag/verstrekken: onverwacht ${antwoord.status}`);
  }

  async verwerkCorrectie(melding: string, correctie: string): Promise<UitkomstAfhandelen> {
    return afhandeling(
      await this.#vraag(
        `/meldingen/${encodeURIComponent(melding)}/verslag/correcties/${encodeURIComponent(correctie)}/verwerken`,
        'POST',
        { onderwerpen: LETTERS.map((l) => onderwerp(l, l === 'a')), bijgewerkt: await this.#gezien(melding) },
      ),
    );
  }

  async neemCorrectieNietOver(melding: string, correctie: string, uitleg: string): Promise<UitkomstAfhandelen> {
    return afhandeling(
      await this.#vraag(
        `/meldingen/${encodeURIComponent(melding)}/verslag/correcties/${encodeURIComponent(correctie)}/niet-overnemen`,
        'POST',
        { uitleg },
      ),
    );
  }

  async takenBij(melding: string): Promise<readonly Taak[]> {
    const antwoord = await this.#vraag(`/meldingen/${encodeURIComponent(apiId(melding))}`);
    if (antwoord.status !== 200) throw new Error(`GET /meldingen/:id: ${antwoord.status}`);
    const ik = await gebruikerId(gemeenteVan(this.#consulent), gebruikersnaam(this.#consulent));
    const { taken } = (await antwoord.json()) as {
      taken: {
        soort: string;
        correctieverzoek: string | null;
        status: 'open' | 'afgehandeld';
        eigenaar: string | null;
      }[];
    };
    return taken.map((t) => ({
      soort: t.soort,
      correctieverzoek: t.correctieverzoek,
      status: t.status,
      vanMij: t.eigenaar === ik,
    }));
  }

  async openOverdrachtenInMijnTaken(melding: string): Promise<number> {
    const antwoord = await this.#vraag('/taken');
    if (antwoord.status !== 200) throw new Error(`GET /taken: onverwacht ${antwoord.status}`);
    const { taken } = (await antwoord.json()) as { taken: { soort: string; melding: string }[] };
    return taken.filter((t) => t.soort === 'overdracht' && t.melding === apiId(melding)).length;
  }

  async vorigeConsulentenInMijnTaken(melding: string): Promise<readonly (string | null)[]> {
    const antwoord = await this.#vraag('/taken');
    if (antwoord.status !== 200) throw new Error(`GET /taken: onverwacht ${antwoord.status}`);
    const { taken } = (await antwoord.json()) as {
      taken: { soort: string; melding: string; vorigeConsulent: { naam: string | null } | null }[];
    };
    return taken
      .filter((t) => t.soort === 'overdracht' && t.melding === apiId(melding))
      .map((t) => t.vorigeConsulent?.naam ?? null);
  }

  async #dubbelen(melding: string): Promise<{ id: string }[]> {
    const antwoord = await this.#vraag('/taken');
    if (antwoord.status !== 200) throw new Error(`GET /taken: onverwacht ${antwoord.status}`);
    const { taken } = (await antwoord.json()) as { taken: { id: string; soort: string; melding: string }[] };
    return taken.filter((t) => t.soort === 'mogelijke dubbele persoon' && t.melding === apiId(melding));
  }

  async mogelijkeDubbelen(melding: string): Promise<number> {
    return (await this.#dubbelen(melding)).length;
  }

  async legGeenDubbeleVast(melding: string, reden: RedenGeenDubbele): Promise<VergelekenPersonen> {
    const [taak] = await this.#dubbelen(melding);
    if (taak === undefined) throw new Error(`Geen open taak over een mogelijke dubbele persoon bij ${melding}`);
    const pad = `/meldingen/${encodeURIComponent(apiId(melding))}/taken/${encodeURIComponent(taak.id)}`;
    const vergeleken = await this.#vraag(`${pad}/vergelijking`);
    if (vergeleken.status !== 200) throw new Error(`GET .../vergelijking: onverwacht ${vergeleken.status}`);
    const { voornamen, postcode, huisnummer } = (await vergeleken.json()) as VergelekenPersonen;
    const antwoord = await this.#vraag(`${pad}/geen-dubbele`, 'POST', { reden });
    if (antwoord.status !== 200) throw new Error(`POST .../geen-dubbele: onverwacht ${antwoord.status}`);
    return { voornamen, postcode, huisnummer };
  }

  async herverdeel(
    melding: string,
    naar: string,
    reden: string | null,
    toelichting: string | null,
  ): Promise<UitkomstHerverdelen> {
    const id = apiId(melding);
    const antwoord = await this.#vraag(`/meldingen/${encodeURIComponent(id)}/herverdelen`, 'POST', {
      // Besluit 11 (ADR-0027, aanvulling 2026-12-06): bij wie de melding lag in de lijst, zoals het scherm dat stuurt.
      van: await this.#toegewezenInDeTeamwerkvoorraad(id),
      naar: await gebruikerId(gemeenteVan(naar), gebruikersnaam(naar)),
      ...(reden === null ? {} : { reden }),
      ...(toelichting === null ? {} : { toelichting }),
    });
    if (antwoord.status === 200) return 'herverdeeld';
    // 404: geen teamleider van het team, of de nieuwe consulent zit er niet in; 422: een invoerfout (R-010).
    if (antwoord.status === 404 || antwoord.status === 422) return 'geweigerd';
    throw new Error(`POST /meldingen/:id/herverdelen: onverwacht ${antwoord.status}`);
  }

  async draagAanAnderTeamOver(melding: string, team: string, reden: string | null): Promise<UitkomstNaarAnderTeam> {
    const id = apiId(melding);
    const antwoord = await this.#vraag(`/meldingen/${encodeURIComponent(id)}/ander-team`, 'POST', {
      van: await this.#toegewezenInDeTeamwerkvoorraad(id),
      naar: idVanTeam(team),
      ...(reden === null ? {} : { reden }),
    });
    if (antwoord.status === 200) return 'overgedragen';
    // 404: geen teamleider van het team, of geen team van dit domein; 422: een invoerfout (R-010).
    if (antwoord.status === 404 || antwoord.status === 422) return 'geweigerd';
    throw new Error(`POST /meldingen/:id/ander-team: onverwacht ${antwoord.status}`);
  }

  async draagWerkOver(
    team: string,
    van: string,
    naar: string,
    reden: string | null,
    toelichting: string | null,
  ): Promise<UitkomstOverdragen> {
    const gemeente = gemeenteVan(van);
    const antwoord = await this.#vraag(`/teams/${encodeURIComponent(idVanTeam(team))}/overdragen`, 'POST', {
      van: await gebruikerId(gemeente, gebruikersnaam(van)),
      naar: await gebruikerId(gemeenteVan(naar), gebruikersnaam(naar)),
      ...(reden === null ? {} : { reden }),
      ...(toelichting === null ? {} : { toelichting }),
    });
    if (antwoord.status === 200) {
      const { meldingen } = (await antwoord.json()) as { meldingen: readonly unknown[] };
      return { overgedragen: meldingen.length };
    }
    // 403: zonder de rol teamleider (T6); 404: geen teamleider van dit team, of de nieuwe consulent zit er niet in;
    // 422: een invoerfout (R-010).
    if (antwoord.status === 403 || antwoord.status === 404 || antwoord.status === 422) return 'geweigerd';
    throw new Error(`POST /teams/:team/overdragen: onverwacht ${antwoord.status}`);
  }

  async legAfwezigheidVast(
    team: string | null,
    medewerker: string,
    vanaf: 'vandaag' | 'gisteren',
  ): Promise<UitkomstAfwezigheid> {
    const antwoord = await this.#vraag(`/teams/${idVanTeamOfPortaalteam(team)}/afwezigheid`, 'POST', {
      medewerker: await gebruikerId(gemeenteVan(medewerker), gebruikersnaam(medewerker)),
      van: dagUitSpecificatie(vanaf),
      totEnMet: null,
    });
    if (antwoord.status === 201) return 'vastgelegd';
    // 404: geen teamleider van dit team, of geen consulent in dit team (R-022).
    if (antwoord.status === 404) return 'geweigerd';
    throw new Error(`POST /teams/:team/afwezigheid: onverwacht ${antwoord.status}`);
  }

  async legLaatsteDagVast(team: string | null, medewerker: string, dag: 'vandaag' | 'gisteren'): Promise<void> {
    const pad = `/teams/${idVanTeamOfPortaalteam(team)}/afwezigheid`;
    const lijst = await this.#vraag(pad, 'GET');
    if (lijst.status !== 200) throw new Error(`GET /teams/:team/afwezigheid: onverwacht ${lijst.status}`);
    const { afwezigheden } = (await lijst.json()) as { afwezigheden: readonly { id: string; medewerker: string }[] };
    const wie = await gebruikerId(gemeenteVan(medewerker), gebruikersnaam(medewerker));
    const eigen = afwezigheden.filter((a) => a.medewerker === wie);
    if (eigen.length !== 1) throw new Error(`${medewerker} heeft ${eigen.length} afwezigheden in de lijst, verwacht 1`);
    const antwoord = await this.#vraag(`${pad}/${eigen[0]?.id}/einddatum`, 'POST', {
      totEnMet: dagUitSpecificatie(dag),
    });
    if (antwoord.status !== 200) throw new Error(`POST …/einddatum: onverwacht ${antwoord.status}`);
  }

  /**
   * Bij wie de melding nu ligt volgens de teamwerkvoorraad van de actor, zoals de werkplek die toont (besluit 11).
   * Staat ze er niet in, of mag de actor de teamwerkvoorraad niet zien (403), dan null: de API weigert dan al met 404
   * vóór de toets op `van`.
   */
  async #toegewezenInDeTeamwerkvoorraad(id: string): Promise<string | null> {
    const antwoord = await this.#vraag('/teamwerkvoorraad');
    if (antwoord.status !== 200) return null;
    const { meldingen } = (await antwoord.json()) as { meldingen: { id: string; toegewezenAan: string | null }[] };
    return meldingen.find((m) => m.id === id)?.toegewezenAan ?? null;
  }

  // Documenten bij een melding (R-018, ADR-0030). Deze meldingen deed een inwoner in het portaal; ze heten bij hun ID van
  // de API. Elk document-ID legt de driver vast, zodat de auditvragen het vinden.

  async voegDocumentToe(melding: string, document: NieuwDocument): Promise<UitkomstToevoegen> {
    const antwoord = await this.#vraag(`/meldingen/${encodeURIComponent(melding)}/documenten`, 'POST', {
      soort: document.soort,
      herkomst: document.herkomst,
      onderwerp: document.omschrijving,
      inhoud: Buffer.from(document.bestand.inhoud).toString('base64'),
    });
    if (antwoord.status === 201) {
      const { id } = (await antwoord.json()) as { id: string };
      legIdVast(id);
      return { document: id };
    }
    if (antwoord.status === 404) return { geweigerd: 'geen toegang' };
    // De API noemt de eis als vaste waarde in `reden` (ADR-0028, aanvulling 2026-12-04), zoals de werkplek hem leest
    // (apps/werkplek/src/documenteisen.ts). Een andere eis is een fout van de test, geen weigering die de DSL kent.
    if (antwoord.status === 422) {
      const { reden } = (await antwoord.json()) as { reden?: unknown };
      if (reden === 'alleen PDF, JPEG of PNG') return { geweigerd: 'geen PDF, JPEG of PNG' };
      throw new Error(`POST /meldingen/:id/documenten: onverwacht 422, reden ${JSON.stringify(reden)}`);
    }
    throw new Error(`POST /meldingen/:id/documenten: onverwacht ${antwoord.status}`);
  }

  async documentenBij(melding: string): Promise<readonly DocumentBijDeMelding[] | 'geweigerd'> {
    const antwoord = await this.#vraag(`/meldingen/${encodeURIComponent(melding)}/documenten`);
    // 404: niet toegewezen, onbekend of geen consulent (ADR-0020).
    if (antwoord.status === 404) return 'geweigerd';
    if (antwoord.status !== 200) throw new Error(`GET /meldingen/:id/documenten: onverwacht ${antwoord.status}`);
    const { documenten } = (await antwoord.json()) as {
      documenten: {
        id: string;
        soort: Documentsoort;
        herkomst: Herkomst;
        zichtbaarVoorDeInwoner: 'ja' | 'nee';
        bewaring: { categorie: { nummer: string }; vroegsteDagVanVernietigen: string } | null;
      }[];
    };
    return documenten.map((d) => {
      legIdVast(d.id);
      return {
        document: d.id,
        soort: d.soort,
        herkomst: d.herkomst,
        zichtbaarVoorDeInwoner: d.zichtbaarVoorDeInwoner === 'ja',
        bewaring:
          d.bewaring === null
            ? null
            : {
                categorie: d.bewaring.categorie.nummer,
                vroegsteDagVanVernietigen: d.bewaring.vroegsteDagVanVernietigen,
              },
      };
    });
  }

  async geefDocumentVrij(melding: string, document: string): Promise<UitkomstVrijgeven> {
    const antwoord = await this.#vraag(
      `/meldingen/${encodeURIComponent(melding)}/documenten/${encodeURIComponent(document)}/vrijgeven`,
      'POST',
    );
    if (antwoord.status === 200) return 'vrijgegeven';
    // 404: geen toegang; 409: al vrijgegeven (R-018).
    if (antwoord.status === 404 || antwoord.status === 409) return 'geweigerd';
    throw new Error(`POST /meldingen/:id/documenten/:doc/vrijgeven: onverwacht ${antwoord.status}`);
  }

  // Het contactmoment (R-019, ADR-0032). Het BSN gaat alleen in de body; geen fout hier noemt het (CM5). De ID's van
  // het contactmoment en van de melding legt de driver vast, zodat de auditvragen ze vinden.

  async legContactmomentVast(contactmoment: NieuwContactmoment): Promise<UitkomstVastleggen> {
    const bsn = bsnBij(contactmoment.bij);
    const antwoord = await this.#vraag('/contactmomenten', 'POST', {
      kanaal: contactmoment.kanaal,
      onderwerp: contactmoment.onderwerp,
      ...(bsn === undefined ? {} : { bsn }),
    });
    if (antwoord.status === 201) {
      const lichaam = (await antwoord.json()) as Record<string, unknown>;
      const { id, kanaal, onderwerp, tijdstip, aanPersoon } = lichaam;
      if (
        typeof id !== 'string' ||
        typeof kanaal !== 'string' ||
        typeof onderwerp !== 'string' ||
        typeof tijdstip !== 'string' ||
        typeof aanPersoon !== 'boolean'
      ) {
        throw new Error('POST /contactmomenten: 201, maar het antwoord heeft niet de velden van een contactmoment');
      }
      legIdVast(id);
      return {
        contactmoment: id,
        kanaal,
        onderwerp,
        tijdstip,
        aanEenInwoner: aanPersoon,
        // Wie de inwoner is, staat in geen veld: alleen de bekende velden, en nergens het BSN (CM1, CM5).
        noemtWie:
          Object.keys(lichaam).some((veld) => !VELDEN_VAN_EEN_CONTACTMOMENT.includes(veld)) ||
          (bsn !== undefined && JSON.stringify(lichaam).includes(bsn)),
      };
    }
    // 403: geen consulent (CM3).
    if (antwoord.status === 403) return 'geweigerd';
    // 422: de gemeente kent de persoon niet (R-019). [A] De API noemt de reden alleen als zin, zoals bij een document;
    // een andere 422 (een onbekend kanaal of onderwerp) is een fout van de test, geen weigering die de DSL kent. De
    // zin komt niet in de fout hieronder.
    if (antwoord.status === 422) {
      const { message } = (await antwoord.json()) as { message?: unknown };
      if (message === PERSOON_NIET_BEKEND) return 'geweigerd';
      throw new Error('POST /contactmomenten: onverwacht 422, niet om een persoon die de gemeente niet kent');
    }
    throw new Error(`POST /contactmomenten: onverwacht ${antwoord.status}`);
  }

  async registreerAlsMelding(contactmoment: string): Promise<UitkomstRegistreren> {
    const antwoord = await this.#vraag(`/contactmomenten/${encodeURIComponent(contactmoment)}/melding`, 'POST');
    if (antwoord.status === 201) {
      const { melding, meldingsdatum } = (await antwoord.json()) as { melding?: unknown; meldingsdatum?: unknown };
      if (typeof melding !== 'string' || typeof meldingsdatum !== 'string') {
        throw new Error('POST /contactmomenten/:id/melding: 201, maar zonder melding en meldingsdatum');
      }
      legIdVast(melding);
      return { melding, meldingsdatum };
    }
    // 404: onbekend in deze gemeente; 409: al een melding (GC-034, CM7); 422: anoniem (GC-033, GC-035).
    if ([404, 409, 422].includes(antwoord.status)) return 'geweigerd';
    throw new Error(`POST /contactmomenten/:id/melding: onverwacht ${antwoord.status}`);
  }

  // De eigen teams van de teamleider (ADR-0034) en het beheer van teams en medewerkers (R-023, ADR-0035). Alleen de
  // teams van dit scenario; een team dat de beheerder aanmaakt, heet met het achtervoegsel van het scenario, en zijn ID
  // van het systeem legt de driver vast.

  async mijnTeams(): Promise<readonly EigenTeam[] | 'geweigerd'> {
    const antwoord = await this.#vraag('/mijn-teams');
    if (antwoord.status === 403) return 'geweigerd';
    if (antwoord.status !== 200) throw new Error(`GET /mijn-teams: ${antwoord.status}`);
    const { teams } = (await antwoord.json()) as { teams: { id: string; consulenten: { naam: string | null }[] }[] };
    return teams.flatMap((t) => {
      const team = teamBijId(t.id);
      return team === undefined ? [] : [{ team, consulenten: t.consulenten.map((c) => c.naam) }];
    });
  }

  async inrichting(): Promise<InrichtingVanDeGemeente> {
    const antwoord = await this.#vraag('/beheer/inrichting');
    if (antwoord.status !== 200) throw new Error(`GET /beheer/inrichting: ${antwoord.status}`);
    const { instelling } = (await antwoord.json()) as {
      instelling: { toets: 'altijd' | 'nooit'; ondertekening: { domein: string; functie: string | null }[] } | null;
    };
    if (instelling === null) throw new Error('De gemeente heeft geen instelling');
    return {
      toets: instelling.toets,
      ondertekenaarWmo: instelling.ondertekening.find((o) => o.domein === 'wmo')?.functie ?? null,
    };
  }

  async #ondertekening(): Promise<Ondertekeningsoverzicht> {
    const antwoord = await this.#vraag(ONDERTEKENING_WMO);
    if (antwoord.status !== 200) throw new Error(`GET ${ONDERTEKENING_WMO}: ${antwoord.status}`);
    return (await antwoord.json()) as Ondertekeningsoverzicht;
  }

  async ondertekenaarVanDeWmo(overDagen: number): Promise<string | null> {
    const { nu, gepland } = await this.#ondertekening();
    if (overDagen === 0) return nu.functie;
    return gepland.find(({ ingangsdag }) => ingangsdag === dagInNederland(overDagen))?.functie ?? null;
  }

  async wijzigOndertekeningVanDeWmo(functie: string, overDagen: number): Promise<UitkomstBeheer> {
    const { mandaatbesluit } = (await this.#ondertekening()).nu;
    const ingangsdag = dagInNederland(overDagen);
    geplandeOndertekeningen.push({ gemeente: gemeenteVan(this.#consulent), dag: ingangsdag });
    return beheeruitkomst(
      await this.#vraag(ONDERTEKENING_WMO, 'POST', { functie, mandaatbesluit, ingangsdag }),
      `POST ${ONDERTEKENING_WMO}`,
    );
  }

  async trekOndertekeningVanDeWmoIn(overDagen: number): Promise<UitkomstBeheer> {
    const pad = `${ONDERTEKENING_WMO}/intrekken`;
    return beheeruitkomst(await this.#vraag(pad, 'POST', { ingangsdag: dagInNederland(overDagen) }), `POST ${pad}`);
  }

  async #aanbod(): Promise<Aanbodoverzicht> {
    const antwoord = await this.#vraag(AANBOD);
    if (antwoord.status !== 200) throw new Error(`GET ${AANBOD}: ${antwoord.status}`);
    return (await antwoord.json()) as Aanbodoverzicht;
  }

  async #voorziening(naam: string): Promise<Aanbodoverzicht['voorzieningen'][number]> {
    const voorziening = (await this.#aanbod()).voorzieningen.find((v) => v.naam === naam);
    if (voorziening === undefined) throw new Error(`Voorziening ${naam} staat niet in het aanbod`);
    return voorziening;
  }

  async aanbiedersInHetAanbod(): Promise<readonly string[]> {
    return (await this.#aanbod()).aanbieders.map((a) => a.naam);
  }

  async voegAanbiederToe(naam: string, agbCode: string): Promise<UitkomstBeheer> {
    nieuweAanbieders.push({ gemeente: gemeenteVan(this.#consulent), agbCode });
    return beheeruitkomst(
      await this.#vraag(AANBOD, 'POST', { soort: 'aanbieder toevoegen', naam, agbCode }),
      `POST ${AANBOD}`,
    );
  }

  async productcodeVan(voorziening: string, overDagen: number): Promise<string | null> {
    const { nu, gepland } = await this.#voorziening(voorziening);
    if (overDagen === 0) return nu?.code ?? null;
    return gepland.find(({ ingangsdag }) => ingangsdag === dagInNederland(overDagen))?.code ?? null;
  }

  async wijzigProductcode(voorziening: string, code: string, overDagen: number): Promise<UitkomstBeheer> {
    const { id, nu } = await this.#voorziening(voorziening);
    if (nu === null) throw new Error(`Voorziening ${voorziening} heeft nu geen product`);
    const ingangsdag = dagInNederland(overDagen);
    if (overDagen > 0) geplandeProducten.push({ gemeente: gemeenteVan(this.#consulent), voorziening, dag: ingangsdag });
    const { aanbieder, categorie } = nu;
    return beheeruitkomst(
      await this.#vraag(AANBOD, 'POST', {
        soort: 'product wijzigen',
        voorziening: id,
        aanbieder,
        categorie,
        code,
        ingangsdag,
      }),
      `POST ${AANBOD}`,
    );
  }

  async trekProductwijzigingIn(voorziening: string, overDagen: number): Promise<UitkomstBeheer> {
    const van = { domein: 'wmo', voorziening: (await this.#voorziening(voorziening)).id };
    const ingangsdag = dagInNederland(overDagen);
    return beheeruitkomst(
      await this.#vraag(AANBOD, 'POST', { soort: 'geplande wijziging intrekken', van, ingangsdag }),
      `POST ${AANBOD}`,
    );
  }

  async #verdeelregel(team: string | null): Promise<{ pad: string } & Verdeeloverzicht> {
    const pad = `/beheer/inrichting/verdeelregel/${encodeURIComponent(idVanTeamOfPortaalteam(team))}`;
    const antwoord = await this.#vraag(pad);
    if (antwoord.status !== 200) throw new Error(`GET ${pad}: ${antwoord.status}`);
    return { pad, ...((await antwoord.json()) as Verdeeloverzicht) };
  }

  async verdelingVan(team: string, overDagen: number): Promise<Verdeelwoord | null> {
    const { nu, gepland } = await this.#verdeelregel(team);
    const soort = overDagen === 0 ? nu : gepland.find((g) => g.ingangsdag === dagInNederland(overDagen))?.soort;
    return soort === undefined ? null : VERDEELWOORD[soort];
  }

  async verdeelOpAantalZaken(team: string | null, overDagen: number): Promise<UitkomstBeheer> {
    const { pad, versie } = await this.#verdeelregel(team);
    const keuze = { soort: 'caseload', ingangsdag: dagInNederland(overDagen), versie };
    return beheeruitkomst(await this.#vraag(pad, 'POST', keuze), `POST ${pad}`);
  }

  async trekVerdelingIn(team: string, overDagen: number): Promise<UitkomstBeheer> {
    const { pad, versie } = await this.#verdeelregel(team);
    const gepland = { ingangsdag: dagInNederland(overDagen), versie };
    return beheeruitkomst(await this.#vraag(`${pad}/intrekken`, 'POST', gepland), `POST ${pad}/intrekken`);
  }

  async koppelWijkAanTeam(team: string, overDagen: number): Promise<UitkomstBeheer> {
    const antwoord = await this.#vraag(WIJKEN);
    if (antwoord.status !== 200) throw new Error(`GET ${WIJKEN}: ${antwoord.status}`);
    const { wijken } = (await antwoord.json()) as { wijken: { wijkcode: string; versie: number }[] };
    const wijk = wijken.find((w) => w.wijkcode === SCENARIOWIJK);
    if (wijk === undefined) throw new Error('De wijk van het scenario staat niet in de tabel');
    const keuze = { team: idVanTeam(team), ingangsdag: dagInNederland(overDagen), versie: wijk.versie };
    const pad = `${WIJKEN}/${wijk.wijkcode}`;
    return beheeruitkomst(await this.#vraag(pad, 'POST', keuze), `POST ${pad}`);
  }

  async zetTellenVanGebruik(aan: boolean): Promise<UitkomstBeheer> {
    return beheeruitkomst(await this.#vraag(GEBRUIK, 'POST', { tellen: aan }), `POST ${GEBRUIK}`);
  }

  async gebruikVanHetContactmoment(): Promise<Formuliergebruik | null> {
    const antwoord = await this.#vraag(GEBRUIK);
    if (antwoord.status !== 200) throw new Error(`GET ${GEBRUIK}: ${antwoord.status}`);
    const { maanden } = (await antwoord.json()) as {
      maanden: { formulieren: (Formuliergebruik & { formulier: string })[] }[];
    };
    const formulier = maanden[0]?.formulieren.find((f) => f.formulier === 'contactmoment');
    if (formulier === undefined) return null;
    const { begonnen, nietOpgeslagen, stoptBij } = formulier;
    return { begonnen, nietOpgeslagen, stoptBij };
  }

  /** Wat de werkplek hiervoor stuurt (`apps/werkplek/src/gebruik.ts`). */
  async beginAanEenContactmoment(): Promise<void> {
    for (const gebeurtenis of [
      { soort: 'geopend', scherm: '/contactmoment' },
      { soort: 'begonnen', formulier: 'contactmoment' },
      { soort: 'gestopt', formulier: 'contactmoment', bij: 'kanaal' },
    ]) {
      const antwoord = await this.#vraag('/gebruik', 'POST', gebeurtenis);
      if (antwoord.status !== 204) throw new Error(`POST /gebruik: ${antwoord.status}`);
    }
  }

  async #signaalgrensVanHetOnderzoek(): Promise<Signaalgrensstand> {
    const antwoord = await this.#vraag(SIGNAALGRENZEN);
    if (antwoord.status !== 200) throw new Error(`GET ${SIGNAALGRENZEN}: ${antwoord.status}`);
    const { signaalgrenzen } = (await antwoord.json()) as { signaalgrenzen: Signaalgrensstand[] };
    const grens = signaalgrenzen.find((g) => g.termijn === 'wmo-onderzoek');
    if (grens === undefined) throw new Error('Geen signaalgrens van het onderzoek');
    return grens;
  }

  async signaalgrensVanHetOnderzoek(overDagen: number): Promise<number | null> {
    const { nu, gepland } = await this.#signaalgrensVanHetOnderzoek();
    return overDagen === 0 ? nu : (gepland.find((g) => g.ingangsdag === dagInNederland(overDagen))?.dagen ?? null);
  }

  async wijzigSignaalgrensVanHetOnderzoek(dagen: number, overDagen: number): Promise<UitkomstBeheer> {
    const pad = `${SIGNAALGRENZEN}/wmo-onderzoek`;
    const { versie } = await this.#signaalgrensVanHetOnderzoek();
    gewijzigdeSignaalgrenzen.add(gemeenteVan(this.#consulent));
    const wens = { dagen, ingangsdag: dagInNederland(overDagen), versie };
    return beheeruitkomst(await this.#vraag(pad, 'POST', wens), `POST ${pad}`);
  }

  async trekSignaalgrensVanHetOnderzoekIn(overDagen: number): Promise<UitkomstBeheer> {
    const pad = `${SIGNAALGRENZEN}/wmo-onderzoek/intrekken`;
    const { versie } = await this.#signaalgrensVanHetOnderzoek();
    const gepland = { ingangsdag: dagInNederland(overDagen), versie };
    return beheeruitkomst(await this.#vraag(pad, 'POST', gepland), `POST ${pad}`);
  }

  async #controle(controle: Controlewoord): Promise<Controlestand> {
    const antwoord = await this.#vraag(CONTROLES);
    if (antwoord.status !== 200) throw new Error(`GET ${CONTROLES}: ${antwoord.status}`);
    const { controles } = (await antwoord.json()) as { controles: Controlestand[] };
    const stand = controles.find((c) => c.controle === controle);
    if (stand === undefined) throw new Error(`Geen controle ${controle}`);
    return stand;
  }

  async controleStaatAan(controle: Controlewoord, overDagen: number): Promise<boolean | null> {
    const { aan, gepland } = await this.#controle(controle);
    return overDagen === 0 ? aan : (gepland.find((g) => g.ingangsdag === dagInNederland(overDagen))?.aan ?? null);
  }

  async zetControleAan(controle: Controlewoord, overDagen: number): Promise<UitkomstBeheer> {
    const pad = `${CONTROLES}/${controle}/aanzetten`;
    const { versie } = await this.#controle(controle);
    const wens = { ingangsdag: dagInNederland(overDagen), versie };
    const uitkomst = await beheeruitkomst(await this.#vraag(pad, 'POST', wens), `POST ${pad}`);
    if (uitkomst === 'gelukt')
      gewijzigdeControles.push({ gemeente: gemeenteVan(this.#consulent), controle, dag: wens.ingangsdag });
    return uitkomst;
  }

  async stelUitzettenVoor(controle: Controlewoord, overDagen: number, waarom: string): Promise<UitkomstBeheer> {
    const pad = `${CONTROLES}/${controle}/voorstellen`;
    const { versie } = await this.#controle(controle);
    const wens = { soort: 'uitzetten', ingangsdag: dagInNederland(overDagen), waarom, versie };
    const uitkomst = await beheeruitkomst(await this.#vraag(pad, 'POST', wens), `POST ${pad}`);
    if (uitkomst === 'gelukt')
      gedaneVoorstellen.push({ gemeente: gemeenteVan(this.#consulent), controle, dag: wens.ingangsdag });
    return uitkomst;
  }

  async #beleid(): Promise<Beleidsoverzicht> {
    const antwoord = await this.#vraag(BELEID);
    if (antwoord.status !== 200) throw new Error(`GET ${BELEID}: ${antwoord.status}`);
    const { beleid } = (await antwoord.json()) as { beleid: Beleidsoverzicht | null };
    if (beleid === null) throw new Error('Deze gemeente heeft geen team voor bijzondere bijstand');
    return beleid;
  }

  async stelBeleidVoor(draagkracht: number, overMaanden: number, waarom: string): Promise<UitkomstBeheer> {
    const { versie } = await this.#beleid();
    const { eerste, laatste } = maandInNederland(overMaanden);
    const beleid = {
      vrijgesteldPercentage: 11_000,
      draagkrachtpercentage: draagkracht * 100,
      draagkrachtperiode: 12,
      drempelbedragToepassen: false,
      eigenDrempelbedrag: null,
      aanvraagtermijn: 6,
      // Een eigen bron per scenario: hetzelfde beleid nog een keer voorstellen weigert de API.
      bron: uniekId('Beleidsregels (synthetisch)'),
      ingangsdag: eerste,
      laatsteDag: laatste,
    };
    const pad = `${BELEID}/voorstellen`;
    const uitkomst = await beheeruitkomst(await this.#vraag(pad, 'POST', { beleid, versie, waarom }), `POST ${pad}`);
    if (uitkomst === 'gelukt')
      gedaneVoorstellen.push({ gemeente: gemeenteVan(this.#consulent), controle: null, dag: eerste });
    return uitkomst;
  }

  async draagkrachtInHetBeleid(overMaanden: number): Promise<number | null> {
    const { eerste } = maandInNederland(overMaanden);
    const { perioden } = await this.#beleid();
    const beleid = perioden.find((p) => p.vanaf <= eerste && eerste <= p.totEnMet)?.beleid;
    return beleid ? beleid.draagkrachtpercentage / 100 : null;
  }

  async #voorstelVan(onderwerp: Voorstelonderwerp): Promise<Controlestand['voorstel']> {
    return onderwerp === 'beleid' ? (await this.#beleid()).voorstel : (await this.#controle(onderwerp)).voorstel;
  }

  async laatsteVoorstel(onderwerp: Voorstelonderwerp): Promise<VoorstelVoorDeBeheerder | null> {
    const voorstel = await this.#voorstelVan(onderwerp);
    return voorstel && { status: voorstel.status, reden: voorstel.afgehandeld?.reden ?? null };
  }

  async trekVoorstelIn(onderwerp: Voorstelonderwerp): Promise<UitkomstBeheer> {
    const voorstel = await this.#voorstelVan(onderwerp);
    if (voorstel === null) throw new Error(`Geen voorstel voor ${onderwerp}`);
    const pad = `${onderwerp === 'beleid' ? `${BELEID}/voorstellen` : VOORSTELLEN}/${voorstel.nummer}/intrekken`;
    return beheeruitkomst(await this.#vraag(pad, 'POST', {}), `POST ${pad}`);
  }

  async #voorstelOpDeLijst(onderwerp: Voorstelonderwerp): Promise<Voorstelregel | undefined> {
    const antwoord = await this.#vraag(VOORSTELLEN);
    if (antwoord.status !== 200) throw new Error(`GET ${VOORSTELLEN}: ${antwoord.status}`);
    const { open } = (await antwoord.json()) as { open: Voorstelregel[] };
    return open.find((v) => (v.soort === 'beleid' ? 'beleid' : v.controle) === onderwerp);
  }

  async openVoorstel(onderwerp: Voorstelonderwerp): Promise<OpenVoorstel | null> {
    const voorstel = await this.#voorstelOpDeLijst(onderwerp);
    return voorstel ? { door: voorstel.door?.naam?.split(' ')[0] ?? '', waarom: voorstel.waarom } : null;
  }

  async #beoordeel(onderwerp: Voorstelonderwerp, oordeel: string, lichaam: object): Promise<UitkomstBeheer> {
    const voorstel = await this.#voorstelOpDeLijst(onderwerp);
    if (voorstel === undefined) throw new Error(`Er wacht geen voorstel voor ${onderwerp}`);
    const pad = `${VOORSTELLEN}/${voorstel.nummer}/${oordeel}`;
    return beheeruitkomst(await this.#vraag(pad, 'POST', lichaam), `POST ${pad}`);
  }

  keurVoorstelGoed(onderwerp: Voorstelonderwerp): Promise<UitkomstBeheer> {
    return this.#beoordeel(onderwerp, 'goedkeuren', {});
  }

  wijsVoorstelAf(onderwerp: Voorstelonderwerp, reden: string): Promise<UitkomstBeheer> {
    return this.#beoordeel(onderwerp, 'afwijzen', { reden });
  }

  async verdelingVanEigenTeam(team: string): Promise<Verdeelwoord> {
    const antwoord = await this.#vraag('/mijn-teams');
    if (antwoord.status !== 200) throw new Error(`GET /mijn-teams: ${antwoord.status}`);
    const { teams } = (await antwoord.json()) as { teams: { id: string; verdeling: Verdeling }[] };
    const eigen = teams.find((t) => t.id === idVanTeam(team));
    if (eigen === undefined) throw new Error(`${team} is geen eigen team`);
    return VERDEELWOORD[eigen.verdeling];
  }

  async teamsVanDeGemeente(): Promise<readonly TeamVoorDeBeheerder[]> {
    const antwoord = await this.#vraag('/beheer/teams');
    if (antwoord.status !== 200) throw new Error(`GET /beheer/teams: ${antwoord.status}`);
    const { teams } = (await antwoord.json()) as {
      teams: { id: string; leden: { naam: string | null; rol: Teamrol }[] }[];
    };
    return teams.flatMap((t) => {
      const team = teamBijId(t.id);
      return team === undefined ? [] : [{ team, leden: t.leden.map(({ naam, rol }) => ({ naam, rol })) }];
    });
  }

  async laatsteWijzigingen(team: string): Promise<readonly Teamwijziging[]> {
    const pad = `/beheer/teams/${encodeURIComponent(idVanTeam(team))}`;
    const antwoord = await this.#vraag(pad);
    if (antwoord.status !== 200) throw new Error(`GET ${pad}: ${antwoord.status}`);
    const { wijzigingen } = (await antwoord.json()) as {
      wijzigingen: {
        soort: string;
        door: { id: string; naam: string | null } | null;
        lid: { id: string } | null;
        rol: string | null;
      }[];
    };
    const gemeente = gemeenteVan(this.#consulent);
    return Promise.all(
      wijzigingen.map(async ({ soort, door, lid, rol }) => ({
        wat: WAT[soort] ?? 'iets anders',
        lid: lid && (await wieIs(lid.id, gemeente)),
        rol,
        door: door === null ? 'het beheer' : await wieIs(door.id, gemeente),
        opNaam: typeof door?.naam === 'string',
      })),
    );
  }

  async maakTeam(team: string): Promise<UitkomstBeheer> {
    const antwoord = await this.#vraag('/beheer/teams', 'POST', { naam: team === '' ? '' : teamnaam(team) });
    if (antwoord.status === 201) {
      const { id } = (await antwoord.json()) as { id: string };
      legTeamIdVast(team, id, gemeenteVan(this.#consulent));
      return 'gelukt';
    }
    return beheerweigering(antwoord, 'POST /beheer/teams');
  }

  async hernoemTeam(team: string, nieuweNaam: string): Promise<UitkomstBeheer> {
    const pad = `/beheer/teams/${encodeURIComponent(idVanTeam(team))}/naam`;
    return beheeruitkomst(await this.#vraag(pad, 'PUT', { naam: teamnaam(nieuweNaam) }), `PUT ${pad}`);
  }

  async laatNieuweMeldingenBinnenkomen(team: string): Promise<UitkomstBeheer> {
    const pad = `/beheer/teams/${encodeURIComponent(idVanTeam(team))}/nieuwe-zaken`;
    return beheeruitkomst(await this.#vraag(pad, 'POST'), `POST ${pad}`);
  }

  async voegLidToe(team: string, medewerker: string, rol: Teamrol): Promise<UitkomstBeheer> {
    const pad = `/beheer/teams/${encodeURIComponent(idVanTeam(team))}/leden`;
    const id = await gebruikerId(gemeenteVan(medewerker), gebruikersnaam(medewerker));
    return beheeruitkomst(await this.#vraag(pad, 'POST', { medewerker: id, rol }), `POST ${pad}`);
  }

  async beeindigLidmaatschap(team: string, medewerker: string, rol: Teamrol): Promise<UitkomstBeheer> {
    const pad = `/beheer/teams/${encodeURIComponent(idVanTeam(team))}/leden/beeindigen`;
    const id = await gebruikerId(gemeenteVan(medewerker), gebruikersnaam(medewerker));
    return beheeruitkomst(await this.#vraag(pad, 'POST', { medewerker: id, rol }), `POST ${pad}`);
  }

  async voegMedewerkerToe(
    naam: string,
  ): Promise<{ readonly medewerker: string } | { readonly geweigerd: Beheerweigering }> {
    // Een vers ID in de vorm van een account-ID, dat bij geen account in de realm hoort (beheer.feature).
    const id = randomUUID();
    const uitkomst = await beheeruitkomst(
      await this.#vraag('/beheer/medewerkers', 'POST', { id, naam }),
      'POST /beheer/medewerkers',
    );
    return uitkomst === 'gelukt' ? { medewerker: id } : uitkomst;
  }

  async wijzigNaamVanMedewerker(medewerker: string, naam: string): Promise<UitkomstBeheer> {
    const pad = `/beheer/medewerkers/${encodeURIComponent(medewerker)}/naam`;
    return beheeruitkomst(await this.#vraag(pad, 'PUT', { naam }), `PUT ${pad}`);
  }

  // Aanvragen en beschikken (R-025 tot en met R-030; ADR-0037).

  async registreerAanvraag(
    melding: string,
    voorziening: string,
    ontvangen: 'vandaag' | 'morgen',
  ): Promise<UitkomstAanvragen> {
    const basis = `/meldingen/${encodeURIComponent(melding)}`;
    // De lijst van de gemeente, zoals het scherm Besluit voorbereiden haar toont zolang er geen aanvraag is.
    const lijst = await this.#vraag(`${basis}/beschikking`);
    if (lijst.status !== 200) throw new Error(`GET ${basis}/beschikking: ${lijst.status}`);
    const { voorzieningen } = (await lijst.json()) as { voorzieningen?: { id: string; naam: string }[] };
    const id = voorzieningen?.find((v) => v.naam === voorziening)?.id ?? voorziening;
    const antwoord = await this.#vraag(`${basis}/aanvraag`, 'POST', {
      voorziening: id,
      weg: 'post',
      dagVanOntvangst: dagInNederland(ontvangen === 'morgen' ? 1 : 0),
    });
    if (antwoord.status === 201) {
      const { id: aanvraag, bevestiging } = (await antwoord.json()) as {
        id: string;
        bevestiging: { aanvraagdatum: string; beslistermijn: { einddatum: string } };
      };
      // Het ID komt van de API: vastleggen, zodat de auditvragen de regels over de aanvraag vinden.
      legIdVast(aanvraag);
      return { aanvraag, aanvraagdatum: bevestiging.aanvraagdatum, uitersteDatum: bevestiging.beslistermijn.einddatum };
    }
    if (antwoord.status === 404) return { geweigerd: 'niet gevonden' };
    if (antwoord.status === 409) return { geweigerd: 'al aangevraagd' };
    if (antwoord.status === 422) return { geweigerd: ((await antwoord.json()) as { reden: string }).reden };
    throw new Error(`POST ${basis}/aanvraag: onverwacht ${antwoord.status}`);
  }

  async bereidToekenningVoor(melding: string, motivering: string | null): Promise<void> {
    const pad = `/meldingen/${encodeURIComponent(melding)}/beschikking/concept`;
    const antwoord = await this.#vraag(pad, 'PUT', {
      ...TOEKENNING,
      motivering,
      conceptversie: (await this.#beschikking(melding)).concept?.versie ?? null,
    });
    if (antwoord.status !== 200) throw new Error(`PUT ${pad}: ${antwoord.status}`);
  }

  async bereidAfwijzingVoor(melding: string, afwijzing: Afwijzingsconcept): Promise<void> {
    const pad = `/meldingen/${encodeURIComponent(melding)}/beschikking/concept`;
    const antwoord = await this.#vraag(pad, 'PUT', {
      uitkomst: 'afwijzing',
      motivering: afwijzing.motivering,
      afwijzing: {
        gronden: afwijzing.metGrond ? ['eigen mogelijkheden'] : [],
        steuntOpAfwijkendeGegevens: afwijzing.steuntOpAfwijkendeGegevens,
      },
      conceptversie: (await this.#beschikking(melding)).concept?.versie ?? null,
    });
    if (antwoord.status !== 200) throw new Error(`PUT ${pad}: ${antwoord.status}`);
  }

  /** Eén handeling bij de conceptbeschikking die lukt; geeft het antwoord (R-089). */
  async #bijDeBeschikking(melding: string, handeling: string, invoer: object): Promise<unknown> {
    const pad = `/meldingen/${encodeURIComponent(melding)}/beschikking/${handeling}`;
    const antwoord = await this.#vraag(pad, 'POST', invoer);
    if (antwoord.status !== 200 && antwoord.status !== 201) throw new Error(`POST ${pad}: ${antwoord.status}`);
    return antwoord.json();
  }

  async vraagReactie(melding: string, { afwijking, uiterlijk }: ReactievraagVoorDeInwoner): Promise<void> {
    await this.#bijDeBeschikking(melding, 'reactieverzoek', { afwijking, uiterlijk });
  }

  async legReactieVast(melding: string, dag: string, inhoud: string): Promise<void> {
    await this.#bijDeBeschikking(melding, 'reactie', { vraag: 1, dag, weg: 'telefoon', inhoud });
  }

  async legUitstelVast(melding: string, eersteDag: string, laatsteDag: string): Promise<string> {
    const invoer = { ingestemdOp: eersteDag, weg: 'e-mail', eersteDag, laatsteDag };
    return ((await this.#bijDeBeschikking(melding, 'uitstel', invoer)) as { uitersteDatum: string }).uitersteDatum;
  }

  async vraagAanvulling(melding: string, { stukken, uiterlijk }: AanvulvraagVoorDeInwoner): Promise<void> {
    await this.#bijDeBeschikking(melding, 'aanvulverzoek', { stukken, uiterlijk });
  }

  async legAanvullingVast(melding: string, dag: string): Promise<void> {
    await this.#bijDeBeschikking(melding, 'aanvulling', { stuk: 1, dag, weg: 'e-mail' });
  }

  async bereidNietBehandelenVoor(melding: string, motivering: string): Promise<UitkomstBesluit> {
    const pad = `/meldingen/${encodeURIComponent(melding)}/beschikking/concept`;
    const conceptversie = (await this.#beschikking(melding)).concept?.versie ?? null;
    const antwoord = await this.#vraag(pad, 'PUT', { uitkomst: 'niet behandelen', motivering, conceptversie });
    if (antwoord.status === 200) return { stand: 'concept' };
    if (antwoord.status === 422)
      return { geweigerd: ((await antwoord.json()) as { reden: string }).reden, ontbreekt: [] };
    throw new Error(`PUT ${pad}: ${antwoord.status}`);
  }

  async bereidToekenningVoorBuitenHetBerichtenverkeer(
    melding: string,
    motivering: string,
    reden: string | null,
  ): Promise<UitkomstBesluit> {
    const pad = `/meldingen/${encodeURIComponent(melding)}/beschikking/concept`;
    const antwoord = await this.#vraag(pad, 'PUT', {
      ...TOEKENNING,
      conceptversie: (await this.#beschikking(melding)).concept?.versie ?? null,
      motivering,
      nietViaBerichtenverkeer: true,
      ...(reden === null ? {} : { redenNietViaBerichtenverkeer: reden }),
    });
    if (antwoord.status === 200) return { stand: ((await antwoord.json()) as { stand: string | null }).stand ?? '' };
    return uitkomstVanHetBesluit(pad, antwoord);
  }

  async retourtakenInMijnTaken(melding: string): Promise<readonly RetourtaakInMijnTaken[]> {
    const antwoord = await this.#vraag('/taken');
    if (antwoord.status !== 200) throw new Error(`GET /taken: onverwacht ${antwoord.status}`);
    const { taken } = (await antwoord.json()) as {
      taken: {
        soort: string;
        melding: string;
        retourbericht?: { aanleiding: RetourtaakInMijnTaken['aanleiding']; retourcodes: string[] } | null;
      }[];
    };
    return taken
      .filter((t) => t.soort === 'retourbericht' && t.melding === apiId(melding))
      .map((t) => {
        if (!t.retourbericht) throw new Error('Een taak retourbericht zonder aanleiding in GET /taken');
        return { ...t.retourbericht, tekst: JSON.stringify(t) };
      });
  }

  async verstuurToewijzingOpnieuw(melding: string, taak: string): Promise<UitkomstOpnieuwVersturen> {
    const pad = `/meldingen/${encodeURIComponent(apiId(melding))}/taken/${encodeURIComponent(taak)}/opnieuw-versturen`;
    const antwoord = await this.#vraag(pad, 'POST');
    if (antwoord.status === 200) {
      const { opnieuwVerstuurd } = (await antwoord.json()) as { opnieuwVerstuurd: boolean };
      if (!opnieuwVerstuurd) throw new Error(`POST ${pad}: de taak is afgehandeld zonder nieuw bericht`);
      return 'opnieuw verstuurd';
    }
    // 404: de melding is er voor deze consulent niet, met een auditregel (R-033).
    if (antwoord.status === 404) return 'geweigerd';
    throw new Error(`POST ${pad}: onverwacht ${antwoord.status}`);
  }

  async #beschikking(melding: string): Promise<BeschikkingVanDeApi> {
    const pad = `/meldingen/${encodeURIComponent(melding)}/beschikking`;
    const antwoord = await this.#vraag(pad);
    if (antwoord.status !== 200) throw new Error(`GET ${pad}: ${antwoord.status}`);
    return (await antwoord.json()) as BeschikkingVanDeApi;
  }

  async biedConceptAan(melding: string): Promise<UitkomstBesluit> {
    // De versies van het concept en het verslag die de consulent zag, zoals het scherm ze meestuurt.
    const { concept, vast } = await this.#beschikking(melding);
    const pad = `/meldingen/${encodeURIComponent(melding)}/beschikking/aanbieden`;
    const gezien = { versie: concept?.versie, verslagversie: vast.verslag?.versie ?? null };
    return uitkomstVanHetBesluit(pad, await this.#vraag(pad, 'POST', gezien));
  }

  async conceptbeschikking(melding: string): Promise<Conceptstand> {
    const { stand, teruggestuurd } = await this.#beschikking(melding);
    return { stand, teruggestuurdMet: teruggestuurd?.reden ?? null };
  }

  async besluiten(): Promise<readonly BesluitInDeLijst[]> {
    const antwoord = await this.#vraag('/besluiten');
    if (antwoord.status !== 200) throw new Error(`GET /besluiten: ${antwoord.status}`);
    const { besluiten } = (await antwoord.json()) as {
      besluiten: { melding: string; uitersteDatum: string; stand: string }[];
    };
    return besluiten
      .filter((b) => isVanDitScenario(b.melding))
      .map((b) => ({ melding: idUitSpecificatie(b.melding), uitersteDatum: b.uitersteDatum, stand: b.stand }));
  }

  async bekijkBesluit(aanvraag: string): Promise<BesluitVoorDeToets | 'geweigerd'> {
    const pad = `/besluiten/${encodeURIComponent(aanvraag)}`;
    const antwoord = await this.#vraag(pad);
    // 403: zonder de rol; 404: onbekend of niets te toetsen of vast te stellen. Beide met een auditregel (R-029).
    if (antwoord.status === 403 || antwoord.status === 404) return 'geweigerd';
    if (antwoord.status !== 200) throw new Error(`GET ${pad}: onverwacht ${antwoord.status}`);
    const tekst = await antwoord.text();
    const besluit = JSON.parse(tekst) as {
      aanvraag: { aanvraagdatum: string; voorziening: { naam: string } };
      concept: { motivering: string | null };
      verslag: { versie: number } | null;
    };
    return {
      voorziening: besluit.aanvraag.voorziening.naam,
      aanvraagdatum: besluit.aanvraag.aanvraagdatum,
      verslagversie: besluit.verslag?.versie ?? null,
      motivering: besluit.concept.motivering,
      tekst,
    };
  }

  /**
   * De versies van het concept en het verslag zoals de toetser of besluitvormer ze ziet als hij het besluit opent. Wie
   * het besluit niet mag zien, heeft geen versies; de API weigert dan op de rol.
   */
  async #gezienOpHetBesluit(aanvraag: string): Promise<object> {
    const antwoord = await this.#vraag(`/besluiten/${encodeURIComponent(aanvraag)}`);
    if (antwoord.status !== 200) return {};
    const { concept, verslag } = (await antwoord.json()) as {
      concept: { versie: number };
      verslag: { versie: number } | null;
    };
    return { versie: concept.versie, verslagversie: verslag?.versie ?? null };
  }

  /** Een handeling op één besluit, met de versies die op het scherm staan. */
  async #opHetBesluit(aanvraag: string, handeling: string, extra: object = {}): Promise<UitkomstBesluit> {
    const gezien = await this.#gezienOpHetBesluit(aanvraag);
    const pad = `/besluiten/${encodeURIComponent(aanvraag)}/${handeling}`;
    return uitkomstVanHetBesluit(pad, await this.#vraag(pad, 'POST', { ...gezien, ...extra }));
  }

  keurGoed(aanvraag: string): Promise<UitkomstBesluit> {
    return this.#opHetBesluit(aanvraag, 'goedkeuren');
  }

  stuurTerug(aanvraag: string, reden: string | null): Promise<UitkomstBesluit> {
    return this.#opHetBesluit(aanvraag, 'terugsturen', { reden: reden ?? '' });
  }

  stelVast(aanvraag: string): Promise<UitkomstBesluit> {
    return this.#opHetBesluit(aanvraag, 'vaststellen');
  }

  async verstuurBeschikkingPerPost(melding: string, dag: string): Promise<string> {
    const pad = `/meldingen/${encodeURIComponent(melding)}/beschikking`;
    const brief = await this.#vraag(`${pad}/brief`, 'POST', {});
    if (brief.status !== 200) throw new Error(`POST ${pad}/brief: ${brief.status}`);
    const verzending = await this.#vraag(`${pad}/verzending`, 'POST', { dag });
    if (verzending.status !== 200) throw new Error(`POST ${pad}/verzending: ${verzending.status}`);
    return brief.text();
  }

  async trekAanvraagIn(melding: string, dag: string): Promise<void> {
    const pad = `/meldingen/${encodeURIComponent(melding)}/aanvraag/intrekking`;
    const antwoord = await this.#vraag(pad, 'POST', { dag, weg: 'telefoon' });
    if (antwoord.status !== 201) throw new Error(`POST ${pad}: ${antwoord.status}`);
  }

  async stuurDoor(melding: string, { naar, op, reden }: Doorsturing): Promise<UitkomstBesluit> {
    const pad = `/meldingen/${encodeURIComponent(melding)}/doorsturen`;
    const antwoord = await this.#vraag(pad, 'POST', { soort: 'andere gemeente', naar, dag: op, reden });
    if (antwoord.status === 201) return { stand: 'doorgestuurd' };
    if (antwoord.status === 409)
      return { geweigerd: ((await antwoord.json()) as { reden: string }).reden, ontbreekt: [] };
    throw new Error(`POST ${pad}: ${antwoord.status}`);
  }

  async sluitZaak(melding: string, waarom: Sluitwijze): Promise<void> {
    const pad = `/meldingen/${encodeURIComponent(melding)}/sluiten`;
    const invoer =
      waarom.reden === 'overleden' ? waarom : { reden: 'cliënt wil niet verder', dag: waarom.dag, weg: 'telefoon' };
    const antwoord = await this.#vraag(pad, 'POST', invoer);
    if (antwoord.status !== 201) throw new Error(`POST ${pad}: ${antwoord.status}`);
  }

  async heropenZaak(melding: string): Promise<void> {
    const pad = `/meldingen/${encodeURIComponent(melding)}/heropenen`;
    const antwoord = await this.#vraag(pad, 'POST', {});
    if (antwoord.status !== 201) throw new Error(`POST ${pad}: ${antwoord.status}`);
  }

  /** Per aanvraag wat het scherm toonde toen de besluitvormer het opende. */
  readonly #openBesluiten = new Map<string, object>();

  async openOmVastTeStellen(aanvraag: string): Promise<void> {
    this.#openBesluiten.set(aanvraag, await this.#gezienOpHetBesluit(aanvraag));
  }

  async stelVastVanafHetOpenScherm(aanvraag: string): Promise<UitkomstBesluit> {
    const gezien = this.#openBesluiten.get(aanvraag);
    if (gezien === undefined) throw new Error('De beschikking is niet eerst geopend om haar vast te stellen');
    const pad = `/besluiten/${encodeURIComponent(aanvraag)}/vaststellen`;
    return uitkomstVanHetBesluit(pad, await this.#vraag(pad, 'POST', gezien));
  }

  // De vernietigingslijst en de controle (R-035; ADR-0041). Een zaak bij haar nummer zoals de gemeente het kent.

  async vernietigingslijst(): Promise<readonly ZaakOpDeVernietigingslijst[] | 'geweigerd'> {
    const antwoord = await this.#vraag('/vernietigingslijst');
    // 403: zonder de rol teamleider.
    if (antwoord.status === 403) return 'geweigerd';
    if (antwoord.status !== 200) throw new Error(`GET /vernietigingslijst: onverwacht ${antwoord.status}`);
    const { zaken } = (await antwoord.json()) as {
      zaken: (BewaringVanDeApi & { zaak: string; stand: ZaakOpDeVernietigingslijst['stand'] })[];
    };
    return zaken.map((z) => ({ zaak: z.zaak, stand: z.stand, ...bewaringUit(z), tekst: JSON.stringify(z) }));
  }

  async geefAkkoordOpVernietigen(zaak: string): Promise<UitkomstOordeel> {
    const antwoord = await this.#vraag(`/vernietigingslijst/${encodeURIComponent(zaak)}/akkoord`, 'POST');
    if (antwoord.status === 200) return 'vastgelegd';
    // 403: geen teamleider; 404: niet van een eigen team; 409: niet op de lijst of al akkoord.
    if ([403, 404, 409].includes(antwoord.status)) return 'geweigerd';
    throw new Error(`POST /vernietigingslijst/:zaak/akkoord: onverwacht ${antwoord.status}`);
  }

  zonderUitVanVernietigen(zaak: string, reden: string | null, einddatum: string): Promise<UitkomstOordeel> {
    return this.#zonderUit(zaak, reden, einddatum);
  }

  async kiesAndereEinddatum(zaak: string, { totEnMet, reden }: UitzonderingVanDeZaak): Promise<UitkomstOordeel> {
    return this.#zonderUit(zaak, reden, totEnMet, (await this.#uitgezonderd(zaak))?.uitzondering);
  }

  async uitzonderingVan(zaak: string): Promise<UitzonderingVanDeZaak | null> {
    const uitgezonderd = await this.#uitgezonderd(zaak);
    return uitgezonderd ? { totEnMet: uitgezonderd.uitgezonderdTotEnMet, reden: uitgezonderd.reden } : null;
  }

  async #uitgezonderd(zaak: string): Promise<UitgezonderdeZaakVanDeApi | undefined> {
    const antwoord = await this.#vraag('/vernietigingslijst/uitgezonderd');
    if (antwoord.status !== 200) throw new Error(`GET /vernietigingslijst/uitgezonderd: onverwacht ${antwoord.status}`);
    const { zaken } = (await antwoord.json()) as { zaken: UitgezonderdeZaakVanDeApi[] };
    return zaken.find((z) => z.zaak === zaak);
  }

  async #zonderUit(zaak: string, reden: string | null, einddatum: string, vervangt?: number): Promise<UitkomstOordeel> {
    const antwoord = await this.#vraag(`/vernietigingslijst/${encodeURIComponent(zaak)}/uitzonderen`, 'POST', {
      ...(reden === null ? {} : { reden }),
      einddatum,
      ...(vervangt === undefined ? {} : { vervangt }),
    });
    if (antwoord.status === 200) return 'vastgelegd';
    // 422: zonder reden of zonder einddatum in de toekomst; verder zoals akkoord.
    if ([403, 404, 409, 422].includes(antwoord.status)) return 'geweigerd';
    throw new Error(`POST /vernietigingslijst/:zaak/uitzonderen: onverwacht ${antwoord.status}`);
  }
}

/** Wat de API over een vastgelegd contactmoment teruggeeft (`Vastgelegd` in application/contactmoment.ts). */
const VELDEN_VAN_EEN_CONTACTMOMENT = ['soort', 'id', 'kanaal', 'onderwerp', 'tijdstip', 'aanPersoon'];

/** De zin van de API bij een BSN dat de gemeente niet kent (`ContactmomentVastleggen`). */
const PERSOON_NIET_BEKEND = 'Ongeldige invoer: de gemeente kent deze persoon niet; leg het contactmoment anoniem vast';

const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

/** Een synthetisch onderwerp van het verslag (testen.md); aangepast na een correctie. */
const onderwerp = (letter: string, aangepast = false) => ({
  letter,
  inhoud: `Synthetisch: de uitkomst van het onderzoek voor onderwerp ${letter}${aangepast ? ', aangepast na de correctie' : ''}.`,
  herkomst: 'gesprek',
});

/** Of een 409 de reden `concept veranderd` noemt (besluit B5); leest de body, dus daarna niet opnieuw. */
async function conceptVeranderd(antwoord: Response): Promise<boolean> {
  const { reden } = (await antwoord.json()) as { reden?: unknown };
  return reden === 'concept veranderd';
}

/** 200 is afgehandeld; 404 (geen toegang), 409 (al afgehandeld) en 422 (invoer) zijn geweigerd (R-017). */
async function afhandeling(antwoord: Response): Promise<UitkomstAfhandelen> {
  if (antwoord.status === 200) return 'afgehandeld';
  if ([404, 409, 422].includes(antwoord.status)) return 'geweigerd';
  throw new Error(`Een correctie afhandelen: onverwacht ${antwoord.status}`);
}

const ONDERTEKENING_WMO = '/beheer/inrichting/ondertekening/wmo';
/** Wat deze driver ervan leest (`ONDERTEKENING_VELDEN` in apps/api/src/beheer/application/ondertekening-beheren.ts). */
interface Ondertekeningsoverzicht {
  nu: { functie: string | null; mandaatbesluit: string | null };
  gepland: { ingangsdag: string; functie: string | null }[];
}

const VERDEELWOORD: Readonly<Record<Verdeling, Verdeelwoord>> = {
  caseload: 'op aantal zaken',
  geen: 'niet automatisch',
};
/** Wat deze driver ervan leest (`VERDEELREGEL_VELDEN` in apps/api/src/beheer/application/verdeelregel-beheren.ts). */
interface Verdeeloverzicht {
  nu: Verdeling;
  gepland: { ingangsdag: string; soort: Verdeling }[];
  versie: number;
}

const WIJKEN = '/beheer/inrichting/wijken';
const GEBRUIK = '/beheer/inrichting/gebruik';
const SIGNAALGRENZEN = '/beheer/inrichting/signaalgrenzen';
/** Wat deze driver ervan leest (`SIGNAALGRENS_VELDEN` in apps/api/src/beheer/application/signaalgrenzen-beheren.ts). */
interface Signaalgrensstand {
  termijn: string;
  nu: number;
  gepland: { ingangsdag: string; dagen: number }[];
  versie: number;
}

const CONTROLES = '/beheer/inrichting/controles';
/** Wat deze driver ervan leest (`CONTROLE_VELDEN` in apps/api/src/beheer/application/controles-beheren.ts). */
interface Controlestand {
  controle: string;
  aan: boolean;
  gepland: { ingangsdag: string; aan: boolean }[];
  versie: number;
  voorstel: {
    nummer: number;
    status: VoorstelVoorDeBeheerder['status'];
    afgehandeld: { reden: string | null } | null;
  } | null;
}

const VOORSTELLEN = '/beheer/voorstellen';
/** Wat deze driver leest van een voorstel op de lijst van de goedkeurder (`VOORSTELVELDEN` in apps/api/src/beheer/application/voorstelbeeld.ts). */
interface Voorstelregel {
  nummer: number;
  soort: string;
  /** Alleen bij een voorstel over een controle. */
  controle?: string;
  waarom: string;
  door: { naam: string | null } | null;
}

const BELEID = '/beheer/inrichting/beleid';
/** Wat deze driver ervan leest (`BELEID_VELDEN` in apps/api/src/beheer/application/beleid-beheren.ts). */
interface Beleidsoverzicht {
  versie: number;
  perioden: { vanaf: string; totEnMet: string; beleid: { draagkrachtpercentage: number } | null }[];
  voorstel: Controlestand['voorstel'];
}

const AANBOD = '/beheer/inrichting/aanbod';
/** Wat deze driver ervan leest (`AANBOD_VELDEN` in apps/api/src/beheer/application/aanbod-beheren.ts). */
interface Aanbodoverzicht {
  aanbieders: { naam: string }[];
  voorzieningen: {
    id: string;
    naam: string;
    nu: { aanbieder: string; categorie: string; code: string } | null;
    gepland: { ingangsdag: string; code: string }[];
  }[];
}

/** De vaste redenen van een 422 bij het beheer (`BEHEERFOUTEN` in apps/api/src/beheer/domain/beheer.ts). */
const BEHEERFOUTEN: readonly Beheerweigering[] = [
  'naam ongeldig',
  'al lid',
  'geen lid',
  'medewerker bestaat al',
  'nog werk in dit team',
  'laatste teamleider',
  'team zonder teamleider',
  'dag in het verleden',
  'eigen voorstel',
];

/** 200 of 201 is gelukt; anders de weigering (R-023, BE-R2). */
async function beheeruitkomst(antwoord: Response, wat: string): Promise<UitkomstBeheer> {
  if (antwoord.status === 200 || antwoord.status === 201) return 'gelukt';
  return beheerweigering(antwoord, wat);
}

/** 403 zonder de rol beheerder, 404 onbekend in de eigen gemeente, 422 met een vaste reden; anders een fout. */
async function beheerweigering(antwoord: Response, wat: string): Promise<{ readonly geweigerd: Beheerweigering }> {
  if (antwoord.status === 403) return { geweigerd: 'geen beheerder' };
  if (antwoord.status === 404) return { geweigerd: 'niet gevonden' };
  if (antwoord.status === 422) {
    const { reden } = (await antwoord.json()) as { reden?: unknown };
    const bekend = BEHEERFOUTEN.find((f) => f === reden);
    if (bekend) return { geweigerd: bekend };
    throw new Error(`${wat}: onverwacht 422, reden ${JSON.stringify(reden)}`);
  }
  throw new Error(`${wat}: onverwacht ${antwoord.status}`);
}

/**
 * Het antwoord op aanbieden, goedkeuren, terugsturen of vaststellen: 200 met de stand; 403 zonder de rol; 404 mag niet
 * of bestaat niet; 409 en 422 met de vaste reden en, bij `onvolledig`, wat ontbreekt. Elke weigering met een auditregel.
 */
async function uitkomstVanHetBesluit(pad: string, antwoord: Response): Promise<UitkomstBesluit> {
  if (antwoord.status === 200) return { stand: ((await antwoord.json()) as { stand: string }).stand };
  if (antwoord.status === 403) return { geweigerd: 'geen rol', ontbreekt: [] };
  if (antwoord.status === 404) return { geweigerd: 'niet gevonden', ontbreekt: [] };
  if (antwoord.status === 409 || antwoord.status === 422) {
    const { reden, ontbreekt } = (await antwoord.json()) as { reden: string; ontbreekt?: string[] };
    return { geweigerd: reden, ontbreekt: ontbreekt ?? [] };
  }
  throw new Error(`POST ${pad}: onverwacht ${antwoord.status}`);
}
