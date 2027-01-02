import { randomUUID } from 'node:crypto';
import {
  BehandelBijstand,
  type BijstandBevestigd,
  type Bijstandsbrief,
  type Bijstandskeuzes,
  type Bijstandsstuk,
  type GelezenBesluit,
  type GevraagdeStukken,
  type Partneropgave,
  type Toestemming,
  VraagBijstandInHetPortaal,
  type UitzonderingVanVernietigen,
} from '../../dsl/poorten-inkomen.ts';
import { bsnVan, partnergegevens } from '../bsn.ts';
import { gemeenteVan } from '../context.ts';
import { betaalkenmerkVan } from '../database/inkomenstestgegevens.ts';
import { medewerkerId } from '../database/testgegevens-via-de-database.ts';
import { alsTekst, type Antwoord, gelukt, metToken, type Verzoek } from './verzoek.ts';
import { aanvraagInStap } from './waar-ligt-het-werk.ts';

// API-driver van Inkomen (ADR-0016): alle paden, statuscodes en velden staan hier. Met een eigen token, of door de BFF heen met de sessie van een
// ingelogde browser (`../browser/inkomen-via-de-browser.ts`).

/** Wat de inwoner invult: de bedragen van Nora uit V-I1, en het voorbeeld-IBAN uit het register (B-104). */
export const INGEVULD = { maandinkomen: '1448,05', rekeningnummer: 'NL91 ABNA 0417 1643 00' } as const;
/** Een klein synthetisch bestand. */
export const BESLUIT_VAN_DE_RAAD = Buffer.from('%PDF-1.4 synthetisch besluit van de Raad voor de specificaties');

/** De scan van een brief (R-097); synthetisch. */
export const SCAN = Buffer.from('%PDF-1.4 synthetische brief voor de specificaties');

const AANVRAGEN = '/portaal/inkomen/aanvragen';
const aanvraagpad = (aanvraag: string): string => `${AANVRAGEN}/${encodeURIComponent(aanvraag)}`;

interface Bevestiging {
  datumVanOntvangst: string;
  beslissing: { einddatum: string; uitleg: string };
  behandeling: { uitleg: string } | null;
}

/** Een vraag om stukken, voor zover de drivers haar lezen; de inwoner en de consulent krijgen dezelfde velden. */
interface Gevraagd {
  uiterlijk: string;
  stukken: { soort: string; ontvangenOp: string | null }[];
}

/** Een bekendgemaakt besluit, voor zover de drivers het lezen; bij de aanvraag en in het bericht dezelfde velden. */
interface Besluit {
  besluit: string;
  motivering: string;
  berekening: readonly { stap: string; uitkomst: string }[];
  uitleg: readonly string[];
  bezwaarTot: string;
}
const gelezen = ({ besluit, motivering, berekening, uitleg, bezwaarTot }: Besluit): GelezenBesluit => ({
  tekst: [besluit, motivering, ...berekening.flatMap(({ stap, uitkomst }) => [stap, uitkomst]), ...uitleg].join('\n'),
  bezwaarTot,
});

const opgave = (partner: Partneropgave): object =>
  'naam' in partner
    ? { soort: 'gegevens', ...partnergegevens(partner.naam, partner.geboortedatumKlopt) }
    : { soort: partner.nietGenoemdOm };

export class VraagBijstandInHetPortaalViaDeApi extends VraagBijstandInHetPortaal {
  readonly #verzoek: Verzoek;

  constructor(inwoner: string, verzoek: Verzoek = metToken(inwoner)) {
    super();
    this.#verzoek = verzoek;
  }

  async #verstuur({ metPartner, berichtenViaHetPortaal, partner, maandinkomen }: Bijstandskeuzes): Promise<Antwoord> {
    interface Formulier {
      inkomensmaand: string;
      vermogensgrens: number;
      vermogensgrensMetPartner: number | null;
    }
    const pad = '/portaal/inkomen/formulier';
    const { formulier } = await gelukt<{ formulier: Formulier | null }>(this.#verzoek, 'GET', pad);
    if (formulier === null) throw new Error('Aanvragen kan nu niet in deze gemeente');
    const samen = partner !== undefined && 'naam' in partner;
    return this.#verzoek('POST', AANVRAGEN, {
      leefvorm: metPartner ? 'met partner' : 'alleen',
      inkomensmaand: formulier.inkomensmaand,
      maandinkomen: maandinkomen ?? Math.round(Number(INGEVULD.maandinkomen.replace(',', '.')) * 100),
      getoondeGrens: samen ? formulier.vermogensgrensMetPartner : formulier.vermogensgrens,
      vermogen: null,
      rekeningnummer: INGEVULD.rekeningnummer,
      instemmingPortaal: berichtenViaHetPortaal,
      ...(partner !== undefined && { partner: opgave(partner) }),
    });
  }

  async redenVanWeigeren(keuzes: Bijstandskeuzes): Promise<string> {
    const { status, tekst } = await this.#verstuur(keuzes);
    if (status !== 422) throw new Error(`De aanvraag is niet geweigerd: ${status}`);
    return (JSON.parse(tekst) as { reden: string }).reden;
  }

  #geefToestemming(aanvraag: string, toestemming: Toestemming): Promise<Antwoord> {
    return this.#verzoek('POST', `${aanvraagpad(aanvraag)}/toestemming`, { toestemming });
  }

  async antwoordAlsPartner(aanvraag: string, toestemming: Toestemming): Promise<void> {
    const { status } = await this.#geefToestemming(aanvraag, toestemming);
    if (status !== 204) throw new Error(`Het antwoord van de partner is niet vastgelegd: ${status}`);
  }

  async antwoordOpToestemming(aanvraag: string): Promise<string> {
    return alsTekst(await this.#geefToestemming(aanvraag, 'ja'));
  }

  async vraagAan(keuzes: Bijstandskeuzes): Promise<BijstandBevestigd> {
    const { status, tekst } = await this.#verstuur(keuzes);
    if (status !== 201) throw new Error(`De aanvraag is niet ontvangen: ${status}`);
    const { id, ontvangstbevestiging: bevestiging } = JSON.parse(tekst) as {
      id: string;
      ontvangstbevestiging: Bevestiging;
    };
    return {
      aanvraag: id,
      ontvangenOp: bevestiging.datumVanOntvangst,
      beslissingUiterlijk: bevestiging.beslissing.einddatum,
      vervolg: [bevestiging.beslissing, bevestiging.behandeling].map((deel) => deel?.uitleg ?? '').join('\n'),
    };
  }

  async staatBijDeZaken(aanvraag: string): Promise<boolean> {
    return (await gelukt<{ id: string }[]>(this.#verzoek, 'GET', AANVRAGEN)).some(({ id }) => id === aanvraag);
  }

  async aantalAanvragen(): Promise<number> {
    return (await gelukt<unknown[]>(this.#verzoek, 'GET', AANVRAGEN)).length;
  }

  async antwoordOpAanvraag(aanvraag: string): Promise<string> {
    return alsTekst(await this.#verzoek('GET', aanvraagpad(aanvraag)));
  }

  async voegBesluitVanDeRaadToe(aanvraag: string): Promise<void> {
    await gelukt(this.#verzoek, 'POST', `${aanvraagpad(aanvraag)}/documenten`, {
      inhoud: BESLUIT_VAN_DE_RAAD.toString('base64'),
    });
  }

  async aantalBesluitenVanDeRaad(aanvraag: string): Promise<number> {
    const { documenten } = await gelukt<{ documenten: { soort: string }[] }>(
      this.#verzoek,
      'GET',
      aanvraagpad(aanvraag),
    );
    return documenten.filter(({ soort }) => soort === 'besluit van de Raad').length;
  }

  /** De inhoud van het bericht van deze soort bij deze aanvraag, of null zonder bericht. */
  async #bericht<T>(aanvraag: string, soort: string): Promise<T | null> {
    type InDeLijst = { id: string; domein: string; soort: string; aanvraag?: string };
    const bericht = (await gelukt<InDeLijst[]>(this.#verzoek, 'GET', '/portaal/berichten')).find(
      (b) => b.domein === 'inkomen' && b.aanvraag === aanvraag && b.soort === soort,
    );
    if (bericht === undefined) return null;
    const pad = `/portaal/berichten/${encodeURIComponent(bericht.id)}`;
    return (await gelukt<{ inhoud: T }>(this.#verzoek, 'GET', pad)).inhoud;
  }

  async ontvangstbevestigingBij(aanvraag: string) {
    const inhoud = await this.#bericht<Bevestiging>(aanvraag, 'ontvangstbevestiging');
    return inhoud && { ontvangenOp: inhoud.datumVanOntvangst, beslissingUiterlijk: inhoud.beslissing.einddatum };
  }

  async gevraagdeStukken(aanvraag: string): Promise<GevraagdeStukken | null> {
    const { aanvulling } = await gelukt<{ aanvulling: Gevraagd | null }>(this.#verzoek, 'GET', aanvraagpad(aanvraag));
    return (
      aanvulling && {
        uiterlijk: aanvulling.uiterlijk,
        ontbreken: aanvulling.stukken.filter(({ ontvangenOp }) => ontvangenOp === null).length,
      }
    );
  }

  async besluitBij(aanvraag: string): Promise<GelezenBesluit | null> {
    const [eerste] = await this.#besluiten(aanvraag);
    return eerste === undefined ? null : gelezen(eerste);
  }

  async laterBesluitBij(aanvraag: string): Promise<GelezenBesluit | null> {
    const laatste = (await this.#besluiten(aanvraag)).slice(1).at(-1);
    return laatste === undefined ? null : gelezen(laatste);
  }

  /** Op volgorde; het eerste blijft staan als er een later besluit naast komt (R-070). */
  async #besluiten(aanvraag: string): Promise<readonly Besluit[]> {
    return (await gelukt<{ besluiten: Besluit[] }>(this.#verzoek, 'GET', aanvraagpad(aanvraag))).besluiten;
  }

  async besluitberichtBij(aanvraag: string): Promise<GelezenBesluit | null> {
    const inhoud = await this.#bericht<Besluit>(aanvraag, 'besluit');
    return inhoud && gelezen(inhoud);
  }

  async vraagOmStukkenBij(aanvraag: string): Promise<string | null> {
    return (await this.#bericht<{ uiterlijk: string }>(aanvraag, 'aanvulling gevraagd'))?.uiterlijk ?? null;
  }
}

/** Wat er verder in een besluit van de Raad staat; synthetisch. */
export const RAADSBESLUIT = { kenmerk: 'synthetisch-1', soort: 'gewone toevoeging', verlaging: false } as const;
/** Van het besluit van de Raad dat later kwam. */
export const NIEUW_KENMERK = 'synthetisch-2';
export const BEWIJS_VAN_TERUGGAVE = 'Synthetische brief van de Raad over de teruggave';
const BETALINGEN = '/inkomen/betalingen';
const VERNIETIGINGSLIJST = '/inkomen/vernietigingslijst';
/** Wat er na het besluit bekend werd, voor zover de driver het leest. */
interface Vervolg {
  /** Het volgnummer van het laatste feit. */
  gezien: number;
  stukken: { id: string; afgehandeld: object | null }[];
}
const hoogste = (feiten: readonly { volgnummer: number }[]): number =>
  Math.max(0, ...feiten.map(({ volgnummer }) => volgnummer));
interface Uitgezonderd {
  readonly id: string;
  readonly uitgezonderdTotEnMet: string;
  readonly reden: string;
  readonly uitzondering: number;
}
const werkpad = (aanvraag: string, deel = ''): string => `/inkomen/aanvragen/${encodeURIComponent(aanvraag)}${deel}`;

const besluitpad = (aanvraag: string, deel = ''): string => `/inkomen/besluiten/${encodeURIComponent(aanvraag)}${deel}`;

export class BehandelBijstandViaDeApi extends BehandelBijstand {
  readonly #verzoek: Verzoek;
  readonly #medewerker: string;

  constructor(medewerker: string, verzoek: Verzoek = metToken(medewerker)) {
    super();
    this.#verzoek = verzoek;
    this.#medewerker = medewerker;
  }

  async inDeStap(aanvraag: string, stap: string): Promise<string | null> {
    return aanvraagInStap(this.#verzoek, '/inkomen', this.#medewerker, aanvraag, stap);
  }

  async neemBriefOver({ inwoner, ontvangenOp, partner }: Bijstandsbrief): Promise<{ aanvraag: string } | 'geweigerd'> {
    const antwoord = await this.#verzoek('POST', '/inkomen/papieren-aanvragen', {
      bsn: bsnVan(inwoner),
      weg: 'post',
      ontvangenOp,
      ...(partner === undefined
        ? { leefvorm: 'alleen' }
        : {
            leefvorm: 'met partner',
            partner: { soort: 'gegevens', bsn: bsnVan(partner), toestemming: false },
          }),
      maandinkomen: Math.round(Number(INGEVULD.maandinkomen.replace(',', '.')) * 100),
      vermogen: null,
      rekeningnummer: null,
      kantoor: null,
      scan: SCAN.toString('base64'),
      inzending: randomUUID(),
    });
    if (antwoord.status === 403) return 'geweigerd';
    if (antwoord.status !== 201) throw new Error(`De brief is niet overgenomen: ${antwoord.status}`);
    return { aanvraag: (JSON.parse(antwoord.tekst) as { id: string }).id };
  }

  async datumsVan(aanvraag: string) {
    const { datumVanOntvangst, beslissing } = await gelukt<{
      datumVanOntvangst: string;
      beslissing: { einddatum: string };
    }>(this.#verzoek, 'GET', werkpad(aanvraag));
    return { ontvangenOp: datumVanOntvangst, beslissingUiterlijk: beslissing.einddatum };
  }

  async geefAan(aanvraag: string, consulent: string): Promise<void> {
    await gelukt(this.#verzoek, 'POST', werkpad(aanvraag, '/toewijzen'), {
      van: null,
      naar: await medewerkerId(consulent),
    });
  }

  async pakOp(aanvraag: string): Promise<void> {
    await gelukt(this.#verzoek, 'POST', werkpad(aanvraag, '/oppakken'), {});
  }

  async vraagOmStukken(aanvraag: string, stukken: readonly Bijstandsstuk[], uiterlijk: string): Promise<void> {
    await gelukt(this.#verzoek, 'POST', werkpad(aanvraag, '/aanvulling'), { stukken, uiterlijk });
  }

  async ontvangenStukken(aanvraag: string): Promise<readonly string[]> {
    const { aanvulling } = await gelukt<{ aanvulling: Gevraagd | null }>(this.#verzoek, 'GET', werkpad(aanvraag));
    return (aanvulling?.stukken ?? []).filter(({ ontvangenOp }) => ontvangenOp !== null).map(({ soort }) => soort);
  }

  async antwoordOpAanvraag(aanvraag: string): Promise<string> {
    return alsTekst(await this.#verzoek('GET', werkpad(aanvraag)));
  }

  /** Nee op de eerste vraag: daar stopt de beoordeling, en er is niets te rekenen. */
  protected async beoordeelGeenKosten(aanvraag: string, toelichting: string): Promise<void> {
    const open = { antwoord: null, toelichting: '' };
    await gelukt(this.#verzoek, 'PUT', werkpad(aanvraag, '/beoordeling'), {
      versie: 0,
      kosten: { antwoord: 'nee', toelichting },
      noodzaak: open,
      omstandigheden: open,
      uitzondering: open,
    });
  }

  async biedAfwijzingAan(aanvraag: string, toelichting: string, motivering: string): Promise<void> {
    await this.beoordeelGeenKosten(aanvraag, toelichting);
    await this.#biedAan(aanvraag, { motivering, nietBehandelen: false });
  }

  biedNietBehandelenAan(aanvraag: string, motivering: string): Promise<void> {
    return this.#biedAan(aanvraag, { motivering, nietBehandelen: true });
  }

  async redenenBuitenDeRoute(aanvraag: string): Promise<readonly string[]> {
    return (await gelukt<{ buitenDeRoute: string[] }>(this.#verzoek, 'GET', werkpad(aanvraag))).buitenDeRoute;
  }

  /** Het volgnummer van het laatste feit dat de consulent ziet. */
  async #laatsteFeit(aanvraag: string): Promise<number> {
    const pad = werkpad(aanvraag, '/beoordeling');
    return hoogste((await gelukt<{ feiten: { volgnummer: number }[] }>(this.#verzoek, 'GET', pad)).feiten);
  }

  async legToestemmingVast(aanvraag: string, toestemming: Toestemming, dag: string): Promise<void> {
    await gelukt(this.#verzoek, 'POST', werkpad(aanvraag, '/feiten'), {
      gezien: await this.#laatsteFeit(aanvraag),
      bekendOp: dag,
      vervangt: null,
      geldtVanaf: dag,
      waarde: { soort: 'toestemming partner', toestemming },
    });
  }

  async ontbreektVoorDeBerekening(aanvraag: string): Promise<readonly string[]> {
    const proef = await gelukt<{ soort: string; feiten?: string[] }>(
      this.#verzoek,
      'POST',
      werkpad(aanvraag, '/proefberekening'),
      { andereKosten: [], eerdereKosten: null, verlaging: null },
    );
    return proef.feiten ?? [];
  }

  async neemRaadsbesluitOver(aanvraag: string, eigenBijdrage: number, dag: string): Promise<void> {
    await gelukt(this.#verzoek, 'POST', werkpad(aanvraag, '/raadsbesluit'), {
      gezien: await this.#laatsteFeit(aanvraag),
      bekendOp: dag,
      vervangt: null,
      eigenBijdrage,
      besluit: { ...RAADSBESLUIT, datum: dag, ontvangenDoorAdvocaat: null },
    });
  }

  async beantwoordAllesMetJa(aanvraag: string): Promise<void> {
    const ja = { antwoord: 'ja', toelichting: '' };
    await gelukt(this.#verzoek, 'PUT', werkpad(aanvraag, '/beoordeling'), {
      versie: 0,
      kosten: ja,
      noodzaak: ja,
      omstandigheden: ja,
      // Die vraag is er alleen als de aanvraag te laat was (R-064).
      uitzondering: { antwoord: null, toelichting: '' },
    });
  }

  async bereken(aanvraag: string): Promise<number> {
    const opgave = { andereKosten: [], eerdereKosten: null, verlaging: null };
    const proef = await gelukt<{ soort: string; berekening?: { bijstand: number } }>(
      this.#verzoek,
      'POST',
      werkpad(aanvraag, '/proefberekening'),
      opgave,
    );
    if (proef.berekening === undefined) throw new Error(`Er is niet gerekend: ${proef.soort}`);
    const { bijstand } = proef.berekening;
    await gelukt(this.#verzoek, 'POST', werkpad(aanvraag, '/berekening'), { ...opgave, gezien: 0, bijstand });
    return bijstand;
  }

  biedToekenningAan(aanvraag: string, motivering: string): Promise<void> {
    return this.#biedAan(aanvraag, { motivering, nietBehandelen: false });
  }

  async geefBetalingVrij(aanvraag: string): Promise<void> {
    const kenmerk = await betaalkenmerkVan(gemeenteVan(this.#medewerker), aanvraag);
    const { betalingen } = await gelukt<{ betalingen: { kenmerk: string; rekening: number }[] }>(
      this.#verzoek,
      'GET',
      BETALINGEN,
    );
    const betaling = betalingen.find((b) => b.kenmerk === kenmerk);
    if (betaling === undefined) throw new Error('De betaling staat niet in de lijst');
    await gelukt(this.#verzoek, 'POST', `${BETALINGEN}/${kenmerk}/vrijgeven`, { rekening: betaling.rekening });
  }

  async betaalstand(aanvraag: string): Promise<string | null> {
    return (await gelukt<{ stand: string | null }>(this.#verzoek, 'GET', werkpad(aanvraag, '/betaling'))).stand;
  }

  #vervolg(aanvraag: string): Promise<Vervolg> {
    return gelukt<Vervolg>(this.#verzoek, 'GET', werkpad(aanvraag, '/vervolg'));
  }

  async aantalTeBeoordelenStukken(aanvraag: string): Promise<number> {
    return (await this.#vervolg(aanvraag)).stukken.filter((s) => s.afgehandeld === null).length;
  }

  async #legVervolgVast(aanvraag: string, dag: string, nieuw: object, uitStuk?: string): Promise<void> {
    const { gezien } = await this.#vervolg(aanvraag);
    await gelukt(this.#verzoek, 'POST', werkpad(aanvraag, '/vervolg/feiten'), {
      gezien,
      bekendOp: dag,
      vervangt: null,
      nieuw,
      ...(uitStuk !== undefined && { uitStuk }),
    });
  }

  async neemNieuwRaadsbesluitOver(aanvraag: string, eigenBijdrage: number, dag: string): Promise<void> {
    const stuk = (await this.#vervolg(aanvraag)).stukken.find((s) => s.afgehandeld === null);
    if (stuk === undefined) throw new Error('Er is geen stuk om te beoordelen');
    const besluit = { ...RAADSBESLUIT, kenmerk: NIEUW_KENMERK, datum: dag };
    await this.#legVervolgVast(aanvraag, dag, { soort: 'besluit van de Raad', eigenBijdrage, besluit }, stuk.id);
  }

  async legTeruggaveVast(aanvraag: string, bedrag: number, dag: string): Promise<void> {
    await this.#legVervolgVast(aanvraag, dag, {
      soort: 'teruggave',
      bedrag,
      betaaldDoor: 'Raad',
      stuk: BEWIJS_VAN_TERUGGAVE,
      geldtVanaf: dag,
    });
  }

  async biedTerugvorderingAan(aanvraag: string, bedrag: number, motivering: string): Promise<void> {
    const pad = werkpad(aanvraag, '/vervolgbesluit');
    const { volgnummer, versie, feit } = await gelukt<{ volgnummer: number; versie: number; feit: number }>(
      this.#verzoek,
      'GET',
      pad,
    );
    await gelukt(this.#verzoek, 'PUT', pad, { volgnummer, versie, feit, bedrag, motivering, aanbieden: true });
  }

  async watSluitenTegenhoudt(aanvraag: string): Promise<readonly string[]> {
    return (await gelukt<{ openstaand: string[] }>(this.#verzoek, 'GET', werkpad(aanvraag, '/dossier'))).openstaand;
  }

  async sluitDossier(aanvraag: string): Promise<void> {
    await gelukt(this.#verzoek, 'POST', werkpad(aanvraag, '/sluiting'));
  }

  async inDeEigenWerkvoorraad(aanvraag: string): Promise<boolean> {
    return (await gelukt<{ id: string }[]>(this.#verzoek, 'GET', '/inkomen/werkvoorraad')).some(
      ({ id }) => id === aanvraag,
    );
  }

  async #biedAan(aanvraag: string, keuzes: { motivering: string; nietBehandelen: boolean }): Promise<void> {
    const { versie, rustOp } = await gelukt<{ versie: number; rustOp: object }>(
      this.#verzoek,
      'GET',
      werkpad(aanvraag, '/besluit'),
    );
    await gelukt(this.#verzoek, 'PUT', werkpad(aanvraag, '/besluit'), {
      versie,
      rustOp,
      ...keuzes,
      weigertOmDrempel: null,
      afwijking: null,
      aanbieden: true,
    });
  }

  /** Het besluit en de versie die de besluitvormer ziet. */
  async #gezien(aanvraag: string): Promise<{ volgnummer: number; versie: number }> {
    const { volgnummer, versie } = await gelukt<{ volgnummer: number; versie: number }>(
      this.#verzoek,
      'GET',
      besluitpad(aanvraag),
    );
    return { volgnummer, versie };
  }

  async stelBesluitVast(aanvraag: string): Promise<void> {
    await gelukt(this.#verzoek, 'POST', besluitpad(aanvraag, '/vaststellen'), await this.#gezien(aanvraag));
  }

  /** Zonder eerst te lezen: wie het niet mag, ziet ook de versie niet. */
  async antwoordOpVaststellen(aanvraag: string): Promise<string> {
    return alsTekst(await this.#verzoek('POST', besluitpad(aanvraag, '/vaststellen'), { volgnummer: 1, versie: 1 }));
  }

  async stuurBesluitTerug(aanvraag: string, reden: string): Promise<void> {
    const gezien = await this.#gezien(aanvraag);
    await gelukt(this.#verzoek, 'POST', besluitpad(aanvraag, '/terugsturen'), { ...gezien, reden });
  }

  async redenVanTerugsturen(aanvraag: string): Promise<string | null> {
    const { teruggestuurd } = await gelukt<{ teruggestuurd: { reden: string } | null }>(
      this.#verzoek,
      'GET',
      werkpad(aanvraag, '/besluit'),
    );
    return teruggestuurd?.reden ?? null;
  }

  async legVerzendingVast(aanvraag: string, dag: string): Promise<void> {
    await gelukt(this.#verzoek, 'POST', werkpad(aanvraag, '/besluit/verzending'), { dag });
  }

  async opDeVernietigingslijst(aanvraag: string): Promise<'wacht op controle' | 'akkoord' | null> {
    const lijst = await gelukt<{ id: string; stand: 'wacht op controle' | 'akkoord' }[]>(
      this.#verzoek,
      'GET',
      VERNIETIGINGSLIJST,
    );
    return lijst.find(({ id }) => id === aanvraag)?.stand ?? null;
  }

  async antwoordOpVernietigingslijst(): Promise<string> {
    return alsTekst(await this.#verzoek('GET', VERNIETIGINGSLIJST));
  }

  zonderUitVanVernietigen(aanvraag: string, uitzondering: UitzonderingVanVernietigen): Promise<void> {
    return this.#zonderUit(aanvraag, uitzondering);
  }

  async kiesAndereLaatsteDag(aanvraag: string, uitzondering: UitzonderingVanVernietigen): Promise<void> {
    await this.#zonderUit(aanvraag, uitzondering, (await this.#uitgezonderd(aanvraag))?.uitzondering);
  }

  async uitzonderingVan(aanvraag: string): Promise<UitzonderingVanVernietigen | null> {
    const dossier = await this.#uitgezonderd(aanvraag);
    return dossier ? { totEnMet: dossier.uitgezonderdTotEnMet, reden: dossier.reden } : null;
  }

  async #uitgezonderd(aanvraag: string): Promise<Uitgezonderd | undefined> {
    const lijst = await gelukt<Uitgezonderd[]>(this.#verzoek, 'GET', `${VERNIETIGINGSLIJST}/uitgezonderd`);
    return lijst.find(({ id }) => id === aanvraag);
  }

  async #zonderUit(aanvraag: string, uitzondering: UitzonderingVanVernietigen, vervangt?: number): Promise<void> {
    const { totEnMet: einddatum, reden } = uitzondering;
    await gelukt(this.#verzoek, 'POST', `${VERNIETIGINGSLIJST}/${encodeURIComponent(aanvraag)}/uitzonderen`, {
      reden,
      einddatum,
      ...(vervangt !== undefined && { vervangt }),
    });
  }

  async geefAkkoordOpVernietigen(aanvraag: string, nagegaan: boolean): Promise<'vastgelegd' | 'geweigerd'> {
    const pad = `${VERNIETIGINGSLIJST}/${encodeURIComponent(aanvraag)}/akkoord`;
    const { status } = await this.#verzoek('POST', pad, { geenBezwaar: nagegaan });
    if (status === 200 || status === 201) return 'vastgelegd';
    if (status === 422) return 'geweigerd';
    throw new Error(`POST ${pad}: onverwacht ${status}`);
  }
}
