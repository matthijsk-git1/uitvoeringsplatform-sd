import {
  magOpnieuwVersturen,
  openToewijzingstaak,
  standVanToewijzing,
  type Toewijzingsreden,
  type Toewijzingsstand,
} from '../domain/aanbiedertoewijzing.js';
import { leesTelefoonnummer } from '../domain/besluit.js';
import type { Berichtaanleiding, VastgelegdeToewijzing } from './aanbiedertoewijzingsopslag.js';
import { JeugdbesluitOnvolledig } from './besluitstukken.js';
import { JeugdinvoerGeweigerd, JeugdstandPastNiet, werkAanEigenAanvraag } from './eigen-aanvraag.js';
import type { Jeugdmedewerker } from './jeugdmedewerker.js';
import type { Jeugdwerktransacties, Taakafsluiting } from './jeugdwerkopslag.js';
import { JEUGDTOEWIJZING, type Toewijzingsberichten } from './toewijzingsberichten.js';

// R-044 en R-045 Wat de consulent van de toewijzing aan de aanbieder ziet, en opnieuw versturen (docs/context/jeugd/regels.md).
// Nooit iets uit een bericht: alleen wanneer het ging, waarom, en wat het antwoord was.

export interface ToewijzingVoorDeConsulent {
  readonly toewijzingsnummer: number;
  readonly aanbieder: string;
  readonly stand: Toewijzingsstand;
  /** Waarom de toewijzing niet via het berichtenverkeer ging, of null. */
  readonly redenNietViaBerichtenverkeer: string | null;
  /** Kan de consulent nu een nieuw bericht laten maken? */
  readonly magOpnieuwVersturen: boolean;
  /** De nieuwste eerst; de stand is die van dat ene bericht. */
  readonly berichten: readonly {
    readonly aanleiding: Berichtaanleiding;
    /** ISO-tijdstip. */
    readonly gemaaktOp: string;
    readonly stand: Toewijzingsstand;
    readonly retourcodes: readonly string[];
  }[];
}

const openTaakVan = (vastgelegd: VastgelegdeToewijzing, afgesloten: readonly Taakafsluiting[]) =>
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
      berichten: berichten
        .map((bericht) => ({
          aanleiding: bericht.aanleiding,
          gemaaktOp: bericht.gemaaktOp,
          stand: standVanToewijzing({ berichten: [bericht], taken }),
          retourcodes: bericht.retour?.codes ?? [],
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
