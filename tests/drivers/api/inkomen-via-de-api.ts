import { type BijstandBevestigd, type Bijstandskeuzes, VraagBijstandInHetPortaal } from '../../dsl/poorten-inkomen.ts';
import { alsTekst, gelukt, metToken, type Verzoek } from './verzoek.ts';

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

  async ontvangstbevestigingBij(aanvraag: string) {
    type InDeLijst = { id: string; domein: string; soort: string; aanvraag?: string };
    const bericht = (await gelukt<InDeLijst[]>(this.#verzoek, 'GET', '/portaal/berichten')).find(
      (b) => b.domein === 'inkomen' && b.aanvraag === aanvraag && b.soort === 'ontvangstbevestiging',
    );
    if (bericht === undefined) return null;
    const { inhoud } = await gelukt<{ inhoud: Bevestiging }>(
      this.#verzoek,
      'GET',
      `/portaal/berichten/${encodeURIComponent(bericht.id)}`,
    );
    return { ontvangenOp: inhoud.datumVanOntvangst, beslissingUiterlijk: inhoud.beslissing.einddatum };
  }
}
