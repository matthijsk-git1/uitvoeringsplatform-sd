import {
  BehandelBijstand,
  type BijstandBevestigd,
  type Bijstandskeuzes,
  type Bijstandsstuk,
  type GelezenBesluit,
  type GevraagdeStukken,
  VraagBijstandInHetPortaal,
  type UitzonderingVanVernietigen,
} from '../../dsl/poorten-inkomen.ts';
import { medewerkerId } from '../database/testgegevens-via-de-database.ts';
import { alsTekst, gelukt, metToken, type Verzoek } from './verzoek.ts';
import { aanvraagInStap } from './waar-ligt-het-werk.ts';

// API-driver van Inkomen (ADR-0016): alle paden, statuscodes en velden staan hier. Met een eigen token, of door de BFF heen met de sessie van een
// ingelogde browser (`../browser/inkomen-via-de-browser.ts`).

/** Wat de inwoner invult: de bedragen van Nora uit V-I1, en het voorbeeld-IBAN uit het register (B-104). */
export const INGEVULD = { maandinkomen: '1448,05', rekeningnummer: 'NL91 ABNA 0417 1643 00' } as const;
/** Een klein synthetisch bestand. */
export const BESLUIT_VAN_DE_RAAD = Buffer.from('%PDF-1.4 synthetisch besluit van de Raad voor de specificaties');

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
  uitleg: readonly string[];
  bezwaarTot: string;
}
const gelezen = ({ besluit, motivering, uitleg, bezwaarTot }: Besluit): GelezenBesluit => ({
  tekst: [besluit, motivering, ...uitleg].join('\n'),
  bezwaarTot,
});

export class VraagBijstandInHetPortaalViaDeApi extends VraagBijstandInHetPortaal {
  readonly #verzoek: Verzoek;

  constructor(inwoner: string, verzoek: Verzoek = metToken(inwoner)) {
    super();
    this.#verzoek = verzoek;
  }

  async vraagAan({ metPartner, berichtenViaHetPortaal }: Bijstandskeuzes): Promise<BijstandBevestigd> {
    const { formulier } = await gelukt<{ formulier: { inkomensmaand: string; vermogensgrens: number } | null }>(
      this.#verzoek,
      'GET',
      '/portaal/inkomen/formulier',
    );
    if (formulier === null) throw new Error('Aanvragen kan nu niet in deze gemeente');
    const { id, ontvangstbevestiging: bevestiging } = await gelukt<{ id: string; ontvangstbevestiging: Bevestiging }>(
      this.#verzoek,
      'POST',
      AANVRAGEN,
      {
        leefvorm: metPartner ? 'met partner' : 'alleen',
        inkomensmaand: formulier.inkomensmaand,
        maandinkomen: Math.round(Number(INGEVULD.maandinkomen.replace(',', '.')) * 100),
        getoondeGrens: formulier.vermogensgrens,
        vermogen: null,
        rekeningnummer: INGEVULD.rekeningnummer,
        instemmingPortaal: berichtenViaHetPortaal,
      },
    );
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
    const { besluiten } = await gelukt<{ besluiten: Besluit[] }>(this.#verzoek, 'GET', aanvraagpad(aanvraag));
    const laatste = besluiten.at(-1);
    return laatste === undefined ? null : gelezen(laatste);
  }

  async besluitberichtBij(aanvraag: string): Promise<GelezenBesluit | null> {
    const inhoud = await this.#bericht<Besluit>(aanvraag, 'besluit');
    return inhoud && gelezen(inhoud);
  }

  async vraagOmStukkenBij(aanvraag: string): Promise<string | null> {
    return (await this.#bericht<{ uiterlijk: string }>(aanvraag, 'aanvulling gevraagd'))?.uiterlijk ?? null;
  }
}

const VERNIETIGINGSLIJST = '/inkomen/vernietigingslijst';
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
