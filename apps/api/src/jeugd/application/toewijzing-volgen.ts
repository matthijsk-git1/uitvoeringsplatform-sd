import {
  magOpnieuwVersturen,
  magZelfAfronden,
  openToewijzingstaak,
  standVanToewijzing,
  type Toewijzingsreden,
  type Toewijzingsstand,
} from '../domain/aanbiedertoewijzing.js';
import { type Afrondingsinvoer, type Afrondingsuitkomst, toetsAfronding } from '../domain/afronding.js';
import { leesTelefoonnummer } from '../domain/besluit.js';
import type { Berichtaanleiding, VastgelegdeToewijzing } from './aanbiedertoewijzingsopslag.js';
import { JeugdbesluitOnvolledig } from './besluitstukken.js';
import { JeugdinvoerGeweigerd, JeugdstandPastNiet, werkAanEigenAanvraag } from './eigen-aanvraag.js';
import type { Jeugdmedewerker } from './jeugdmedewerker.js';
import type { Jeugdwerktransacties, Taakafsluiting } from './jeugdwerkopslag.js';
import { JEUGDTOEWIJZING, type Toewijzingsberichten } from './toewijzingsberichten.js';

// R-044 en R-045 Wat de consulent van de toewijzing aan de aanbieder ziet, opnieuw versturen en zelf afronden (docs/context/jeugd/regels.md).
// Nooit iets uit een bericht: alleen wanneer het ging, waarom, en wat het antwoord was.

export interface ToewijzingVoorDeConsulent {
  readonly toewijzingsnummer: number;
  readonly aanbieder: string;
  readonly stand: Toewijzingsstand;
  /** Waarom de toewijzing niet via het berichtenverkeer ging, of null. */
  readonly redenNietViaBerichtenverkeer: string | null;
  /** Kan de consulent nu een nieuw bericht laten maken? */
  readonly magOpnieuwVersturen: boolean;
  /** Kan de consulent het wachtende bericht intrekken en de toewijzing zelf afronden (R-044)? */
  readonly magZelfAfronden: boolean;
  /** Hoe het verder ging, bij elke taak die de consulent afsloot; de nieuwste eerst. */
  readonly afrondingen: readonly {
    readonly reden: Toewijzingsreden;
    readonly uitkomst: Afrondingsuitkomst;
    readonly toelichting: string;
    /** ISO-tijdstip. */
    readonly vastgelegdOp: string;
  }[];
  /** De nieuwste eerst; de stand is die van dat ene bericht. */
  readonly berichten: readonly {
    readonly aanleiding: Berichtaanleiding;
    /** ISO-tijdstip. */
    readonly gemaaktOp: string;
    readonly stand: Toewijzingsstand;
    readonly retourcodes: readonly string[];
    /** ISO-tijdstip van de laatste poging waarvan niet vaststaat of het bericht aankwam (R-045), of null. */
    readonly uitkomstOnbekendOp: string | null;
  }[];
}

/** De taak over de toewijzing die nu openstaat, of null (R-044). */
export const openTaakVan = (vastgelegd: VastgelegdeToewijzing, afgesloten: readonly Taakafsluiting[]) =>
  openToewijzingstaak(
    vastgelegd,
    afgesloten.flatMap((a) => a.toewijzingstaak ?? []),
  );

export function toewijzingVoorDeConsulent(
  vastgelegd: VastgelegdeToewijzing | undefined,
  afgesloten: readonly Taakafsluiting[],
): { readonly toewijzing: ToewijzingVoorDeConsulent | null; readonly reden: Toewijzingsreden | null } {
  if (vastgelegd === undefined) return { toewijzing: null, reden: null };
  const { toewijzing, naamAanbieder, berichten, taken } = vastgelegd;
  const open = openTaakVan(vastgelegd, afgesloten);
  return {
    reden: open?.reden ?? null,
    toewijzing: {
      toewijzingsnummer: toewijzing.toewijzingsnummer,
      aanbieder: naamAanbieder,
      stand: standVanToewijzing(vastgelegd),
      redenNietViaBerichtenverkeer: toewijzing.redenNietViaBerichtenverkeer,
      magOpnieuwVersturen: magOpnieuwVersturen(open),
      magZelfAfronden: magZelfAfronden(open),
      afrondingen: afgesloten
        .flatMap(({ afronding, toewijzingstaak, tijdstip }) => {
          const taak = taken.find((t) => t.id === toewijzingstaak);
          return afronding && taak ? [{ reden: taak.reden, ...afronding, vastgelegdOp: tijdstip }] : [];
        })
        .reverse(),
      berichten: berichten
        .map((bericht) => ({
          aanleiding: bericht.aanleiding,
          gemaaktOp: bericht.gemaaktOp,
          stand: standVanToewijzing({ berichten: [bericht], taken }),
          retourcodes: bericht.retour?.codes ?? [],
          uitkomstOnbekendOp: bericht.uitkomstOnbekendOp,
        }))
        .reverse(),
    },
  };
}

export class ToewijzingOpnieuwVersturen {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    private readonly berichten: Toewijzingsberichten,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /**
   * Een nieuw bericht bij dezelfde toewijzing: een nieuwe identificatie, hetzelfde nummer (V-J18). Of het gezag nog klopt, toetst de
   * verzender vlak voor het weggaat. Een tweede verzoek vindt geen taak meer en verandert niets.
   */
  verstuurOpnieuw(
    consulent: Jeugdmedewerker,
    id: string,
    /** Een ander contactgegeven van de ouder; leeg: wat de consulent bij het besluit koos. */
    telefoon: string,
  ): Promise<{ readonly id: string; readonly stand: Toewijzingsstand }> {
    return werkAanEigenAanvraag(this.transacties, consulent, id, 'opnieuw versturen', async (opslag, aanvraag) => {
      const vastgelegd = await opslag.aanbiedertoewijzing(id);
      if (vastgelegd === undefined) return { weigering: new JeugdstandPastNiet('niets te versturen') };
      const { toewijzing } = vastgelegd;
      const object = { objecttype: JEUGDTOEWIJZING, objectId: toewijzing.id };
      if (!magOpnieuwVersturen(openTaakVan(vastgelegd, await opslag.taakafsluitingen(id)))) {
        const onderweg = standVanToewijzing(vastgelegd) === 'klaargezet';
        return {
          weigering: new JeugdstandPastNiet(onderweg ? 'bericht nog niet verzonden' : 'niets te versturen'),
          object,
        };
      }
      const gekozen = leesTelefoonnummer(telefoon);
      if (gekozen === undefined) {
        return { weigering: new JeugdinvoerGeweigerd('geen Nederlands telefoonnummer'), object };
      }
      const nummer = gekozen ?? (await opslag.besluitstukken(id)).laatste?.inhoud.telefoonOuder ?? null;
      const ontbreekt = await this.berichten.zetKlaar(
        opslag,
        consulent.gemeente,
        aanvraag,
        toewijzing,
        nummer,
        this.nu(),
        'opnieuw versturen',
      );
      if (ontbreekt.length > 0) return { weigering: new JeugdbesluitOnvolledig(ontbreekt), object };
      return { klaar: { id, stand: 'klaargezet' as const }, object };
    });
  }
}

export class ToewijzingZelfAfronden {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /**
   * R-044 Het bericht wacht nog en komt misschien nooit weg. De consulent trekt het in en zegt hoe het met de hulp verder gaat (AUD-027 en
   * AUD-028). Niet terug te draaien. Is de verzender net met het bericht bezig, dan wint wie het eerst was: het slot op het bericht is dat
   * van de verzender, en pas daarna telt wat er met het bericht is gebeurd.
   */
  rondAf(
    consulent: Jeugdmedewerker,
    id: string,
    invoer: Afrondingsinvoer,
  ): Promise<{ readonly id: string; readonly stand: Toewijzingsstand }> {
    return werkAanEigenAanvraag(this.transacties, consulent, id, 'toewijzing zelf afronden', async (opslag) => {
      const toets = toetsAfronding(invoer);
      if ('fout' in toets) return { weigering: new JeugdinvoerGeweigerd(toets.fout) };
      const wachtend = (await opslag.aanbiedertoewijzing(id))?.berichten.at(-1);
      if (wachtend === undefined) return { weigering: new JeugdstandPastNiet('niets af te ronden') };
      await opslag.vergrendelUitgaandBericht(wachtend.id);
      const vastgelegd = await opslag.aanbiedertoewijzing(id);
      if (vastgelegd === undefined) return { weigering: new JeugdstandPastNiet('niets af te ronden') };
      const object = { objecttype: JEUGDTOEWIJZING, objectId: vastgelegd.toewijzing.id };
      const open = openTaakVan(vastgelegd, await opslag.taakafsluitingen(id));
      if (!magZelfAfronden(open)) {
        const verzonden = vastgelegd.berichten.at(-1)?.aangenomen;
        return { weigering: new JeugdstandPastNiet(verzonden ? 'bericht al verzonden' : 'niets af te ronden'), object };
      }
      await opslag.voegTaakafsluitingToe({
        aanvraag: id,
        taak: 'toewijzing',
        toewijzingstaak: open.id,
        retourenGezien: null,
        afronding: toets.afronding,
        ingetrokkenBericht: open.bericht,
        tijdstip: this.nu(),
        actor: consulent.id,
      });
      return { klaar: { id, stand: 'ingetrokken' as const }, object };
    });
  }
}
