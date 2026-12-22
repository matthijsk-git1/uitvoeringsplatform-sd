import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { meldingsdatumUit } from '../../wmo-melding/domain/meldingsdatum.js';
import type { Conceptinhoud } from './conceptbeschikking.js';
import type {
  Eenheid,
  Frequentie,
  Geslacht,
  Toewijzingsbericht,
} from '../../berichtenverkeer/domain/toewijzingsbericht.js';

// R-031 De toewijzing naar de aanbieder (docs/context/wmo-aanvraag/regels.md; ADR-0038, optie 2A en 3A).
// - [P] K1, K9: bij het bekendmaken van een toekenning in natura ontstaat precies één toewijzing, met één
//   toewijzingsnummer; de omvang, de ingangsdatum en de einddatum komen uit de beschikking (R-028).
// - [P] De toewijzingsdatum en -tijd zijn het tijdstip van bekendmaken, in Nederlandse tijd; de dagtekening van het
//   bericht is de dag van bekendmaken.
// - [F] B-002 OP003: met "niet via het berichtenverkeer" is er wel een toewijzing, maar geen bericht.
// - [F] B-056, K6: de cliënt met BSN, geboortedatum, geslacht, naam en het adres uit de BRP; niets uit het verslag,
//   de motivering of de hulpvraag.
// Het domein leest de klok niet: het tijdstip van bekendmaken komt binnen als parameter.

/** Het product dat de gemeente bij een voorziening toewijst, met de aanbieder die het levert (K8; synthetisch). */
export interface ProductVanGemeente {
  /** Het interne ID van de aanbieder. */
  readonly aanbieder: string;
  /** De synthetische AGB-code van de aanbieder, acht cijfers. */
  readonly agbCode: string;
  readonly categorie: string;
  readonly code: string;
}

/** De toewijzing zoals ze bij het bekendmaken ontstaat; ze verandert daarna nooit (K9). */
export interface Toewijzing {
  readonly id: string;
  /** De beschikking; haar sleutel is de aanvraag. */
  readonly aanvraag: string;
  readonly melding: string;
  readonly toewijzingsnummer: number;
  readonly aanbieder: string;
  readonly categorie: string;
  readonly code: string;
  /** ISO-tijdstip van bekendmaken. */
  readonly toegewezenOp: string;
  readonly ingangsdatum: Kalenderdatum;
  readonly einddatum: Kalenderdatum;
  readonly omvang: { readonly volume: number; readonly eenheid: Eenheid; readonly frequentie: Frequentie };
  /** Niet null: de toewijzing gaat niet via het berichtenverkeer (OP003); er is dan geen bericht. */
  readonly redenNietViaBerichtenverkeer: string | null;
}

/**
 * De toewijzing bij een beschikking. Undefined als de inhoud niet volledig is; vaststellen toetst dat eerder (R-030),
 * dus dat is dan een fout in de aanroeper.
 */
export function maakToewijzing(gegevens: {
  readonly id: string;
  readonly aanvraag: string;
  readonly melding: string;
  readonly toewijzingsnummer: number;
  readonly product: ProductVanGemeente;
  /** ISO-tijdstip van bekendmaken. */
  readonly bekendgemaaktOp: string;
  readonly inhoud: Conceptinhoud;
}): Toewijzing | undefined {
  const { inhoud, product } = gegevens;
  const { volume, eenheid, frequentie } = inhoud.omvang;
  if (inhoud.ingangsdatum === null || inhoud.einddatum === null) return undefined;
  if (volume === null || eenheid === null || frequentie === null) return undefined;
  return {
    id: gegevens.id,
    aanvraag: gegevens.aanvraag,
    melding: gegevens.melding,
    toewijzingsnummer: gegevens.toewijzingsnummer,
    aanbieder: product.aanbieder,
    categorie: product.categorie,
    code: product.code,
    toegewezenOp: gegevens.bekendgemaaktOp,
    ingangsdatum: inhoud.ingangsdatum,
    einddatum: inhoud.einddatum,
    omvang: { volume, eenheid, frequentie },
    redenNietViaBerichtenverkeer: inhoud.redenNietViaBerichtenverkeer,
  };
}

/** De cliënt zoals de BRP hem geeft, met zijn BSN: wat het bericht over hem noemt, niet meer (K6). */
export interface CliëntVoorBericht {
  readonly bsn: string;
  readonly geboortedatum: string;
  readonly geslacht: Geslacht;
  readonly voornamen: string;
  readonly voorvoegsel?: string | undefined;
  readonly geslachtsnaam: string;
  readonly straat: string;
  readonly huisnummer: number;
  readonly huisletter?: string | undefined;
  readonly postcode: string;
  readonly plaats: string;
}

const NEDERLANDSE_TIJD = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Amsterdam',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

/** De tijd in Nederland op een ISO-tijdstip met tijdzone, als UU:MM:SS. */
export function tijdInNederland(tijdstip: string): string {
  // Toetst de vorm en de tijdzone, zoals bij de dag.
  meldingsdatumUit(tijdstip);
  return NEDERLANDSE_TIJD.format(new Date(tijdstip));
}

/**
 * Het toewijzingsbericht bij een toewijzing (R-031): de header, de cliënt en het ene toegewezen product. Voor een
 * toewijzing die niet via het berichtenverkeer gaat, is er geen bericht: undefined.
 */
export function stelToewijzingsberichtOp(gegevens: {
  readonly toewijzing: Toewijzing;
  /** De synthetische gemeentecode, vier cijfers. */
  readonly gemeentecode: string;
  readonly agbCode: string;
  /** De berichtidentificatie, uniek per soort bericht. */
  readonly identificatie: string;
  readonly cliënt: CliëntVoorBericht;
  /**
   * De dag waarop het bericht is gemaakt. Zonder: de dag van bekendmaken (het eerste bericht). Bij opnieuw versturen
   * (R-033) de dag van die handeling; de toewijzingsdatum en -tijd blijven het tijdstip van bekendmaken.
   */
  readonly dagtekening?: Kalenderdatum | undefined;
}): Toewijzingsbericht | undefined {
  const { toewijzing, cliënt } = gegevens;
  if (toewijzing.redenNietViaBerichtenverkeer !== null) return undefined;
  const dag = meldingsdatumUit(toewijzing.toegewezenOp);
  return {
    afzender: gegevens.gemeentecode,
    ontvanger: gegevens.agbCode,
    identificatie: gegevens.identificatie,
    dagtekening: gegevens.dagtekening ?? dag,
    client: {
      bsn: cliënt.bsn,
      geboortedatum: cliënt.geboortedatum,
      geslacht: cliënt.geslacht,
      naam: {
        geslachtsnaam: cliënt.geslachtsnaam,
        ...(cliënt.voorvoegsel === undefined ? {} : { voorvoegsel: cliënt.voorvoegsel }),
        voornamen: cliënt.voornamen,
      },
      adres: {
        straat: cliënt.straat,
        huisnummer: cliënt.huisnummer,
        ...(cliënt.huisletter === undefined ? {} : { huisletter: cliënt.huisletter }),
        postcode: cliënt.postcode,
        plaats: cliënt.plaats,
      },
    },
    product: {
      toewijzingsnummer: toewijzing.toewijzingsnummer,
      categorie: toewijzing.categorie,
      code: toewijzing.code,
      toewijzingsdatum: dag,
      toewijzingstijd: tijdInNederland(toewijzing.toegewezenOp),
      ingangsdatum: toewijzing.ingangsdatum,
      einddatum: toewijzing.einddatum,
      omvang: { ...toewijzing.omvang },
    },
  };
}
