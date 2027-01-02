import {
  type AndereOuderUitkomst,
  type Geweigerd,
  type JeugdaanvraagBevestigd,
  type JeugdbesluitVoorDeOuder,
  type JeugdintrekkingVoorDeOuder,
  type JeugddossierVoorDeConsulent,
  type JeugdaanvulvraagVoorDeOuder,
  type JeugdreactievraagVoorDeOuder,
  type JeugdzaakVoorDeConsulent,
  type JeugdhulpAfronding,
  type Jeugddoorsturing,
  type JeugddoorsturingVoorDeOuder,
  type JeugdsluitingVoorDeOuder,
  type Jeugdsluitwijze,
  type ZaakInDeTeamlijst,
  TEKSTEN,
  VraagJeugdhulpInHetPortaal,
  WerkMetJeugd,
} from '../../dsl/poorten-jeugd.ts';
import { gebruikersnaam, gemeenteVan } from '../context.ts';
import { zaaknummerVan } from '../database/zaaknummers.ts';
import { gebruikerId } from './aanmelden.ts';
import { alsTekst, type Antwoord, gelukt, metToken, type Verzoek } from './verzoek.ts';
import { aanvraagInStap } from './waar-ligt-het-werk.ts';

// API-driver van Jeugd (ADR-0016): alle paden, statuscodes en velden staan hier. Hoe een verzoek de API bereikt, krijgt de
// driver mee: met een eigen token (hieronder), of door de BFF heen met de sessie van een ingelogde browser
// (`../browser/jeugd-via-de-browser.ts`). Zo lopen de stappen die een scenario alleen klaarzetten in beide runs gelijk.

/** Een toekenning met elk verplicht deel (R-043), met vaste datums. */
const TOEKENNING = {
  aanbieder: 'aanbieder-vlietdorp',
  motivering: TEKSTEN.motivering,
  ingangsdatum: '2027-04-01',
  einddatum: '2027-09-30',
  omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
} as const;

const BEOORDELING = {
  ...Object.fromEntries(
    ['hulpvraag', 'problemen', 'nodigeHulp', 'eigenMogelijkheden', 'andereWet', 'betrokkenheidKind'].map((deel) => [
      deel,
      TEKSTEN.beoordeling,
    ]),
  ),
  verantwoordelijke: 'Synthetische jeugdprofessional',
};

/** Een klein synthetisch document. */
const PDF = Buffer.from('%PDF-1.4 synthetisch document voor de specificaties').toString('base64');

export class WerkMetJeugdViaDeApi extends WerkMetJeugd {
  readonly #verzoek: Verzoek;
  readonly #medewerker: string;

  constructor(medewerker: string, verzoek: Verzoek = metToken(medewerker)) {
    super();
    this.#verzoek = verzoek;
    this.#medewerker = medewerker;
  }

  async inDeStap(aanvraag: string, stap: string): Promise<string | null> {
    return aanvraagInStap(this.#verzoek, '/jeugd', this.#medewerker, aanvraag, stap);
  }

  async #doe<T>(methode: 'GET' | 'POST' | 'PUT', aanvraag: string, pad: string, body?: unknown): Promise<T> {
    return gelukt<T>(this.#verzoek, methode, `/jeugd/aanvragen/${encodeURIComponent(aanvraag)}${pad}`, body);
  }

  async pakOp(aanvraag: string): Promise<void> {
    await this.#doe('POST', aanvraag, '/oppakken', {});
  }

  async antwoordOpAanvraag(aanvraag: string): Promise<string> {
    return alsTekst(await this.#verzoek('GET', `/jeugd/aanvragen/${encodeURIComponent(aanvraag)}`));
  }

  async antwoordOpMelding(melding: string): Promise<string> {
    return alsTekst(await this.#verzoek('GET', `/meldingen/${encodeURIComponent(melding)}`));
  }

  async eigenWerk(domein: 'Wmo' | 'Jeugd'): Promise<string> {
    const lijsten = domein === 'Wmo' ? ['/werkvoorraad', '/taken'] : ['/jeugd/werkvoorraad'];
    const antwoorden = [];
    for (const lijst of lijsten) antwoorden.push(await gelukt<unknown>(this.#verzoek, 'GET', lijst));
    return JSON.stringify(antwoorden);
  }

  async zaak(aanvraag: string): Promise<JeugdzaakVoorDeConsulent> {
    const { taken, toewijzing } = await this.#doe<{
      taken: string[];
      toewijzing: { stand: string; afrondingen: JeugdhulpAfronding[] } | null;
    }>('GET', aanvraag, '');
    return { taken, toewijzing: toewijzing?.stand ?? null, afrondingen: toewijzing?.afrondingen ?? [] };
  }

  async dossier(aanvraag: string): Promise<JeugddossierVoorDeConsulent> {
    const { dossier } = await this.#doe<{
      dossier: {
        geslotenOp: string | null;
        bezwaarTot: string | null;
        bewaring: { bewaartermijnJaren: number } | 'geen categorie' | null;
      };
    }>('GET', aanvraag, '');
    const { geslotenOp, bezwaarTot, bewaring } = dossier;
    return {
      gesloten: geslotenOp !== null,
      bezwaarTot,
      bewaartermijnJaren: bewaring === null || bewaring === 'geen categorie' ? null : bewaring.bewaartermijnJaren,
    };
  }

  async legUitkomstAndereOuderVast(aanvraag: string, uitkomst: AndereOuderUitkomst, dag: string): Promise<void> {
    await this.#doe('POST', aanvraag, '/andere-ouder', { uitkomst, dag, manier: 'telefoon' });
  }

  async beoordeel(aanvraag: string): Promise<'opgeslagen' | 'geweigerd'> {
    const pad = `/jeugd/aanvragen/${encodeURIComponent(aanvraag)}/beoordeling`;
    const nu = await this.#verzoek('GET', pad);
    // Wie de aanvraag niet heeft, krijgt ook de versie niet te zien; de poging om op te slaan toetst het schrijven zelf.
    const versie = nu.status === 200 ? (JSON.parse(nu.tekst) as { versie: number }).versie : 1;
    const { status } = await this.#verzoek('PUT', pad, { ...BEOORDELING, versie });
    if (status === 200) return 'opgeslagen';
    if (status === 404) return 'geweigerd';
    throw new Error(`PUT ${pad}: onverwacht ${status}`);
  }

  async deelDocument(aanvraag: string): Promise<string> {
    const { id } = await this.#doe<{ id: string }>('POST', aanvraag, '/documenten', {
      soort: 'informatie van school',
      inhoud: PDF,
    });
    await this.#doe('POST', aanvraag, `/documenten/${encodeURIComponent(id)}/vrijgeven`, {});
    return id;
  }

  /** Wat elk besluit nodig heeft: de woonplaats en een volledige beoordeling. */
  protected async bereidBesluitVoor(aanvraag: string): Promise<void> {
    await this.#doe('POST', aanvraag, '/woonplaats', { uitkomst: 'in deze gemeente', grond: 'woonadres' });
    if ((await this.beoordeel(aanvraag)) !== 'opgeslagen') throw new Error('De beoordeling is niet opgeslagen');
  }

  /** Een handeling bij het besluit die de API met een reden kan weigeren. */
  async #ofGeweigerd(aanvraag: string, pad: string, body: unknown): Promise<Geweigerd | null> {
    const { status, tekst } = await this.#verzoek(
      'POST',
      `/jeugd/aanvragen/${encodeURIComponent(aanvraag)}${pad}`,
      body,
    );
    if (status === 200) return null;
    if (status === 422) return { geweigerd: (JSON.parse(tekst) as { reden: string }).reden };
    throw new Error(`POST ${pad}: onverwacht ${status}`);
  }

  async bereidAfwijzingVoor(aanvraag: string, steuntOpAfwijkendeGegevens: boolean): Promise<void> {
    await this.bereidBesluitVoor(aanvraag);
    await this.#doe('PUT', aanvraag, '/besluit', {
      versie: 0,
      uitkomst: 'afwijzing',
      motivering: TEKSTEN.motivering,
      afwijzing: { gronden: ['eigen mogelijkheden'], steuntOpAfwijkendeGegevens },
    });
  }

  async biedBesluitAan(aanvraag: string): Promise<'aangeboden' | Geweigerd> {
    const { versie } = await this.#doe<{ versie: number }>('GET', aanvraag, '/besluit');
    return (await this.#ofGeweigerd(aanvraag, '/besluit/aanbieden', { versie })) ?? 'aangeboden';
  }

  async vraagReactie(
    aanvraag: string,
    { afwijking, uiterlijk }: JeugdreactievraagVoorDeOuder,
  ): Promise<'gevraagd' | Geweigerd> {
    return (await this.#ofGeweigerd(aanvraag, '/besluit/reactieverzoek', { afwijking, uiterlijk })) ?? 'gevraagd';
  }

  async legReactieVast(aanvraag: string, dag: string, inhoud: string): Promise<void> {
    await this.#doe('POST', aanvraag, '/besluit/reactie', { vraag: 1, dag, weg: 'telefoon', inhoud });
  }

  async legUitstelVast(aanvraag: string, eersteDag: string, laatsteDag: string): Promise<string> {
    const invoer = { ingestemdOp: eersteDag, weg: 'e-mail', eersteDag, laatsteDag };
    return (await this.#doe<{ uitersteDatum: string }>('POST', aanvraag, '/besluit/uitstel', invoer)).uitersteDatum;
  }

  async vraagAanvulling(aanvraag: string, { stukken, uiterlijk }: JeugdaanvulvraagVoorDeOuder): Promise<void> {
    await this.#doe('POST', aanvraag, '/besluit/aanvulverzoek', { stukken, uiterlijk });
  }

  async legAanvullingVast(aanvraag: string, dag: string): Promise<void> {
    await this.#doe('POST', aanvraag, '/besluit/aanvulling', { stuk: 1, dag, weg: 'e-mail' });
  }

  async bereidNietBehandelenVoor(aanvraag: string): Promise<void> {
    const concept = { versie: 0, uitkomst: 'niet behandelen', motivering: TEKSTEN.motivering };
    await this.#doe('PUT', aanvraag, '/besluit', concept);
  }

  async aanvragenTerVaststelling(): Promise<readonly string[]> {
    return (await gelukt<{ id: string }[]>(this.#verzoek, 'GET', '/jeugd/besluiten')).map((b) => b.id);
  }

  async besluitTerVaststelling(aanvraag: string): Promise<string> {
    return JSON.stringify(
      await gelukt<unknown>(this.#verzoek, 'GET', `/jeugd/besluiten/${encodeURIComponent(aanvraag)}`),
    );
  }

  async bereidToekenningVoorEnBiedAan(aanvraag: string): Promise<void> {
    await this.bereidBesluitVoor(aanvraag);
    const { versie } = await this.#doe<{ versie: number }>('PUT', aanvraag, '/besluit', { ...TOEKENNING, versie: 0 });
    await this.#doe('POST', aanvraag, '/besluit/aanbieden', { versie });
  }

  async stelVast(aanvraag: string): Promise<{ readonly bezwaarTot: string | null } | Geweigerd> {
    const pad = `/jeugd/besluiten/${encodeURIComponent(aanvraag)}`;
    const { versie, beoordelingsversie } = await gelukt<{ versie: number; beoordelingsversie: number }>(
      this.#verzoek,
      'GET',
      pad,
    );
    const { status, tekst } = await this.#verzoek('POST', `${pad}/vaststellen`, { versie, beoordelingsversie });
    if (status === 200) return { bezwaarTot: (JSON.parse(tekst) as { bezwaarTot: string | null }).bezwaarTot };
    if (status === 422) return { geweigerd: (JSON.parse(tekst) as { reden: string }).reden };
    throw new Error(`POST ${pad}/vaststellen: onverwacht ${status}`);
  }

  async stuurBesluitTerug(aanvraag: string, reden: string): Promise<void> {
    const pad = `/jeugd/besluiten/${encodeURIComponent(aanvraag)}`;
    const { versie, beoordelingsversie } = await gelukt<{ versie: number; beoordelingsversie: number }>(
      this.#verzoek,
      'GET',
      pad,
    );
    await gelukt(this.#verzoek, 'POST', `${pad}/terugsturen`, { versie, beoordelingsversie, reden });
  }

  async redenVanHetTerugsturen(aanvraag: string): Promise<string | null> {
    const { teruggestuurd } = await this.#doe<{ teruggestuurd: { reden: string } | null }>('GET', aanvraag, '/besluit');
    return teruggestuurd?.reden ?? null;
  }

  async verstuurBesluitPerPost(aanvraag: string, dag: string): Promise<{ readonly brief: string }> {
    const brief = await this.#doe<unknown>('POST', aanvraag, '/besluit/brief', {});
    await this.#doe('POST', aanvraag, '/besluit/verzending', { dag });
    return { brief: JSON.stringify(brief) };
  }

  async inDeTeamlijst(aanvraag: string): Promise<ZaakInDeTeamlijst | null> {
    const teams = await gelukt<
      { aanvragen: { id: string; weg: string; beslissing: { einddatum: string | null } }[] }[]
    >(this.#verzoek, 'GET', '/jeugd/teams');
    const zaak = teams.flatMap((team) => team.aanvragen).find(({ id }) => id === aanvraag);
    return zaak === undefined
      ? null
      : { naVerwijzing: zaak.weg === 'verwijzing', uiterlijk: zaak.beslissing.einddatum };
  }

  async verzoekZonderZaak(referentie: string): Promise<string | null> {
    const pad = '/jeugd/verzoeken-zonder-zaak';
    const verzoeken = await gelukt<{ referentie: string; reden: string }[]>(this.#verzoek, 'GET', pad);
    return verzoeken.find((verzoek) => verzoek.referentie === referentie)?.reden ?? null;
  }

  async toetsVerwijzing(aanvraag: string, pastBinnenHetContract: boolean): Promise<void> {
    const { versie } = await this.#doe<{ versie: number }>('GET', aanvraag, '/verwijzing');
    await this.#doe('PUT', aanvraag, '/verwijzing', {
      versie,
      woonplaats: { uitkomst: 'in deze gemeente', grond: 'woonadres' },
      woonplaatsToelichting: '',
      verwijzing: true,
      verwijzingToelichting: '',
      contract: pastBinnenHetContract,
      contractToelichting: TEKSTEN.toelichting,
    });
  }

  async vraagGezagOp(aanvraag: string): Promise<void> {
    const { uitkomst } = await this.#doe<{ uitkomst: string }>('POST', aanvraag, '/gezag', {});
    if (uitkomst !== 'vastgesteld') throw new Error(`Het gezag is niet vastgesteld: ${uitkomst}`);
  }

  async bereidToekenningNaVerwijzingVoor(aanvraag: string): Promise<void> {
    await this.#doe('PUT', aanvraag, '/besluit', { ...TOEKENNING, gezagsdrager: '', versie: 0 });
  }

  async openBriefAan(aanvraag: string, ouder: string): Promise<string> {
    const { verwijzing } = await this.#doe<{
      verwijzing: { gezagsdragers: { id: string; naam: string }[] } | null;
    }>('GET', aanvraag, '');
    const id = verwijzing?.gezagsdragers.find(({ naam }) => naam.startsWith(`${ouder} `))?.id;
    if (id === undefined) throw new Error(`${ouder} krijgt volgens de zaak geen brief`);
    return JSON.stringify(await this.#doe<unknown>('POST', aanvraag, `/besluit/brief/${encodeURIComponent(id)}`, {}));
  }

  async legVerzendingVast(aanvraag: string, dag: string): Promise<'vastgelegd' | Geweigerd> {
    const pad = `/jeugd/aanvragen/${encodeURIComponent(aanvraag)}/besluit/verzending`;
    const { status, tekst } = await this.#verzoek('POST', pad, { dag });
    if (status === 200) return 'vastgelegd';
    if (status === 409 || status === 422) return { geweigerd: (JSON.parse(tekst) as { reden: string }).reden };
    throw new Error(`POST ${pad}: onverwacht ${status}`);
  }

  async legIntrekkenVast(aanvraag: string, dag: string): Promise<'ingetrokken' | Geweigerd> {
    const pad = `/jeugd/aanvragen/${encodeURIComponent(aanvraag)}/intrekking`;
    const { status, tekst } = await this.#verzoek('POST', pad, { dag, weg: 'telefoon' });
    if (status === 200) return 'ingetrokken';
    if (status === 422) return { geweigerd: (JSON.parse(tekst) as { reden: string }).reden };
    throw new Error(`POST ${pad}: onverwacht ${status}`);
  }

  async legWoonplaatsElders(aanvraag: string): Promise<void> {
    await this.#doe('POST', aanvraag, '/woonplaats', { uitkomst: 'in een andere gemeente', grond: 'woonadres' });
  }

  async stuurDoor(aanvraag: string, { naar, op, reden }: Jeugddoorsturing): Promise<'doorgestuurd' | Geweigerd> {
    const pad = `/jeugd/aanvragen/${encodeURIComponent(aanvraag)}/doorsturen`;
    const { status, tekst } = await this.#verzoek('POST', pad, { soort: 'andere gemeente', naar, dag: op, reden });
    if (status === 201) return 'doorgestuurd';
    if (status === 422) return { geweigerd: (JSON.parse(tekst) as { reden: string }).reden };
    throw new Error(`POST ${pad}: onverwacht ${status}`);
  }

  async sluitZaak(aanvraag: string, waarom: Jeugdsluitwijze): Promise<string | null> {
    const andereZaak =
      waarom.reden === 'dubbel'
        ? await zaaknummerVan(gemeenteVan(this.#medewerker), waarom.aanvraagDieDoorloopt)
        : null;
    await this.#doe('POST', aanvraag, '/sluiten-zonder-besluit', {
      reden: waarom.reden,
      andereZaak: andereZaak ?? undefined,
    });
    return andereZaak;
  }

  async heropenZaak(aanvraag: string): Promise<void> {
    await this.#doe('POST', aanvraag, '/heropenen', {});
  }

  async verstuurToewijzingOpnieuw(aanvraag: string): Promise<void> {
    await this.#doe('POST', aanvraag, '/toewijzing/opnieuw-versturen', { telefoon: '' });
  }

  async rondToewijzingZelfAf(aanvraag: string, { uitkomst, toelichting }: JeugdhulpAfronding): Promise<void> {
    await this.#doe('POST', aanvraag, '/toewijzing/zelf-afronden', { uitkomst, toelichting });
  }

  async sluitToewijzingstaakAf(
    aanvraag: string,
    { uitkomst, toelichting }: JeugdhulpAfronding,
  ): Promise<'afgesloten' | Geweigerd> {
    const taak = (await this.zaak(aanvraag)).taken.find((t) => t.startsWith('toewijzing: '));
    if (taak === undefined) throw new Error('Er is geen open taak over de toewijzing');
    const pad = `/jeugd/aanvragen/${encodeURIComponent(aanvraag)}/taken/afhandelen`;
    const { status, tekst } = await this.#verzoek('POST', pad, { taak, uitkomst, toelichting });
    if (status === 200) return 'afgesloten';
    if (status === 422) return { geweigerd: (JSON.parse(tekst) as { reden: string }).reden };
    throw new Error(`POST ${pad}: onverwacht ${status}`);
  }

  async sluitDossier(aanvraag: string): Promise<'gesloten' | (Geweigerd & { readonly openstaand: readonly string[] })> {
    const pad = `/jeugd/aanvragen/${encodeURIComponent(aanvraag)}/sluiten`;
    const { status, tekst } = await this.#verzoek('POST', pad, {});
    if (status === 200) return 'gesloten';
    if (status !== 409) throw new Error(`POST ${pad}: onverwacht ${status}`);
    const { reden, openstaand } = JSON.parse(tekst) as { reden: string; openstaand?: string[] };
    return { geweigerd: reden, openstaand: openstaand ?? [] };
  }

  async herverdeel(aanvraag: string, van: string, naar: string): Promise<void> {
    const id = (consulent: string) => gebruikerId(gemeenteVan(consulent), gebruikersnaam(consulent));
    const verzoek = { van: await id(van), naar: await id(naar), reden: 'afwezig' };
    await this.#doe('POST', aanvraag, '/toewijzen', verzoek);
  }
}

/** Een kind zoals het portaal het aanbiedt: de sleutel is alleen van deze ouder (ADR-0043). */
interface KindInHetPortaal {
  sleutel: string;
  voornaam: string;
}
// De laatst getoonde sleutel per kind. Een poging van een ouder die het kind niet ziet, gebruikt die van de andere ouder,
// zoals iemand die hem afkijkt (dreigingsmodel `jeugd.md`, JG-S2).
const getoondeSleutels = new Map<string, string>();

export class VraagJeugdhulpInHetPortaalViaDeApi extends VraagJeugdhulpInHetPortaal {
  readonly #verzoek: Verzoek;

  constructor(ouder: string, verzoek: Verzoek = metToken(ouder)) {
    super();
    this.#verzoek = verzoek;
  }

  async kinderen(): Promise<readonly string[]> {
    const kinderen = await gelukt<KindInHetPortaal[]>(this.#verzoek, 'GET', '/portaal/jeugd/kinderen');
    for (const { voornaam, sleutel } of kinderen) getoondeSleutels.set(voornaam, sleutel);
    return kinderen.map((k) => k.voornaam);
  }

  async #dienIn(kind: string, instemmingPortaal = true): Promise<Antwoord> {
    await this.kinderen();
    const sleutel = getoondeSleutels.get(kind);
    if (sleutel === undefined) throw new Error(`Het portaal toonde ${kind} nog aan niemand`);
    return this.#verzoek('POST', '/portaal/jeugd/aanvragen', {
      kind: sleutel,
      voorziening: 'jeugdhulp-ambulant',
      hulpvraag: TEKSTEN.hulpvraag,
      instemmingPortaal,
    });
  }

  async vraagAan(kind: string, instemming: boolean): Promise<JeugdaanvraagBevestigd> {
    const { status, tekst } = await this.#dienIn(kind, instemming);
    if (status !== 201) throw new Error(`POST /portaal/jeugd/aanvragen: onverwacht ${status}`);
    const { id, ontvangstbevestiging: bevestiging } = JSON.parse(tekst) as {
      id: string;
      ontvangstbevestiging: {
        datumVanOntvangst: string;
        beslissing: { einddatum: string };
        vertrouwenspersoon: { uitleg: string };
      };
    };
    return {
      aanvraag: id,
      ontvangenOp: bevestiging.datumVanOntvangst,
      beslissingUiterlijk: bevestiging.beslissing.einddatum,
      vertrouwenspersoon: bevestiging.vertrouwenspersoon.uitleg,
    };
  }

  async probeerAanTeVragen(kind: string): Promise<'aangevraagd' | 'geweigerd'> {
    const { status } = await this.#dienIn(kind);
    if (status === 201) return 'aangevraagd';
    if (status === 404) return 'geweigerd';
    throw new Error(`POST /portaal/jeugd/aanvragen: onverwacht ${status}`);
  }

  async stemAlsnogIn(aanvraag: string): Promise<void> {
    const pad = `/portaal/jeugd/aanvragen/${encodeURIComponent(aanvraag)}/instemming`;
    const { status } = await this.#verzoek('POST', pad, {});
    if (status !== 204) throw new Error(`POST ${pad}: onverwacht ${status}`);
  }

  async staatBijDeZaken(aanvraag: string): Promise<boolean> {
    const eigen = await gelukt<{ id: string }[]>(this.#verzoek, 'GET', '/portaal/jeugd/aanvragen');
    return eigen.some((a) => a.id === aanvraag);
  }

  async antwoordOpAanvraag(aanvraag: string): Promise<string> {
    return alsTekst(await this.#verzoek('GET', `/portaal/jeugd/aanvragen/${encodeURIComponent(aanvraag)}`));
  }

  async #berichtenOver(aanvraag: string): Promise<{ id: string; soort: string }[]> {
    type InDeLijst = { id: string; soort: string; aanvraag?: string };
    const berichten = await gelukt<InDeLijst[]>(this.#verzoek, 'GET', '/portaal/berichten');
    return berichten.filter((b) => b.aanvraag === aanvraag);
  }

  async berichtenOver(aanvraag: string): Promise<readonly string[]> {
    return (await this.#berichtenOver(aanvraag)).map((b) => b.soort);
  }

  async #berichtMet<T>(aanvraag: string, soort: string): Promise<{ id: string; inhoud: T } | null> {
    const bericht = (await this.#berichtenOver(aanvraag)).find((b) => b.soort === soort);
    if (bericht === undefined) return null;
    const pad = `/portaal/berichten/${encodeURIComponent(bericht.id)}`;
    const { inhoud } = await gelukt<{ inhoud: T }>(this.#verzoek, 'GET', pad);
    return { id: bericht.id, inhoud };
  }

  async besluitBij(aanvraag: string): Promise<JeugdbesluitVoorDeOuder | null> {
    const bericht = await this.#berichtMet<{ kind: string; bezwaarTot: string }>(aanvraag, 'besluit');
    if (bericht === null) return null;
    const { kind, bezwaarTot } = bericht.inhoud;
    return { bericht: bericht.id, kind, bezwaarTot, tekst: JSON.stringify(bericht.inhoud) };
  }

  async reactievraagBij(aanvraag: string): Promise<JeugdreactievraagVoorDeOuder | null> {
    const bericht = await this.#berichtMet<JeugdreactievraagVoorDeOuder>(aanvraag, 'reactie gevraagd');
    return bericht === null ? null : { afwijking: bericht.inhoud.afwijking, uiterlijk: bericht.inhoud.uiterlijk };
  }

  async aanvulvraagBij(aanvraag: string): Promise<JeugdaanvulvraagVoorDeOuder | null> {
    const bericht = await this.#berichtMet<JeugdaanvulvraagVoorDeOuder>(aanvraag, 'aanvulling gevraagd');
    return bericht === null ? null : { stukken: bericht.inhoud.stukken, uiterlijk: bericht.inhoud.uiterlijk };
  }

  async beslissingUiterlijk(aanvraag: string): Promise<string | null> {
    const pad = `/portaal/jeugd/aanvragen/${encodeURIComponent(aanvraag)}`;
    type Eigen = { beslissing: { einddatum: string | null }; einde: unknown };
    const { beslissing, einde } = await gelukt<Eigen>(this.#verzoek, 'GET', pad);
    // Zoals het scherm: na doorsturen of sluiten komt er geen besluit meer (R-095 en R-096).
    return einde === null ? beslissing.einddatum : null;
  }

  async intrekkingBij(aanvraag: string): Promise<JeugdintrekkingVoorDeOuder | null> {
    const bericht = await this.#berichtMet<JeugdintrekkingVoorDeOuder>(aanvraag, 'aanvraag ingetrokken');
    return bericht === null ? null : { kind: bericht.inhoud.kind, ingetrokkenOp: bericht.inhoud.ingetrokkenOp };
  }

  async ingetrokkenOp(aanvraag: string): Promise<string | null> {
    const pad = `/portaal/jeugd/aanvragen/${encodeURIComponent(aanvraag)}`;
    const { intrekking } = await gelukt<{ intrekking: { ingetrokkenOp: string } | null }>(this.#verzoek, 'GET', pad);
    return intrekking?.ingetrokkenOp ?? null;
  }

  async doorsturingBij(aanvraag: string): Promise<JeugddoorsturingVoorDeOuder | null> {
    type Inhoud = { kind: string; naar: string; doorgestuurdOp: string; reden: string };
    const bericht = await this.#berichtMet<Inhoud>(aanvraag, 'doorgestuurd');
    if (bericht === null) return null;
    const { kind, naar, doorgestuurdOp, reden } = bericht.inhoud;
    return { kind, naar, op: doorgestuurdOp, reden };
  }

  async sluitingBij(aanvraag: string): Promise<JeugdsluitingVoorDeOuder | null> {
    const bericht = await this.#berichtMet<JeugdsluitingVoorDeOuder>(aanvraag, 'zaak gesloten');
    return bericht === null ? null : { geslotenOp: bericht.inhoud.geslotenOp, reden: bericht.inhoud.reden };
  }

  async doorgestuurdOp(aanvraag: string): Promise<string | null> {
    const pad = `/portaal/jeugd/aanvragen/${encodeURIComponent(aanvraag)}`;
    const { einde } = await gelukt<{ einde: { soort: string; op: string } | null }>(this.#verzoek, 'GET', pad);
    return einde?.soort === 'doorgestuurd' ? einde.op : null;
  }

  async besluitVerstuurdOp(aanvraag: string): Promise<string | null> {
    const pad = `/portaal/jeugd/aanvragen/${encodeURIComponent(aanvraag)}`;
    const { besluit } = await gelukt<{ besluit: { verzondenOp: string | null } | null }>(this.#verzoek, 'GET', pad);
    return besluit?.verzondenOp ?? null;
  }

  async gedeeldeDocumenten(aanvraag: string): Promise<readonly string[]> {
    const pad = `/portaal/jeugd/aanvragen/${encodeURIComponent(aanvraag)}/documenten`;
    return (await gelukt<{ id: string }[]>(this.#verzoek, 'GET', pad)).map((d) => d.id);
  }

  async haalDocumentOp(aanvraag: string, document: string): Promise<'opgehaald' | 'geweigerd'> {
    const pad = `/portaal/jeugd/aanvragen/${encodeURIComponent(aanvraag)}/documenten/${encodeURIComponent(document)}`;
    const { status } = await this.#verzoek('GET', pad);
    if (status === 200) return 'opgehaald';
    if (status === 404) return 'geweigerd';
    throw new Error(`GET ${pad}: onverwacht ${status}`);
  }
}
