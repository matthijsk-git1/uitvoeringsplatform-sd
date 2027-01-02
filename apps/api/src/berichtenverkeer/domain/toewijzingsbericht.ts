// Wat er in een toewijzingsbericht gaat, in de woorden van het domein: de verplichte delen en het product, niet meer. Voor de Wmo
// R-031 (docs/context/wmo-aanvraag/regels.md; K6; B-001 art. 5.2.1 lid 2 onder a), voor Jeugd R-044
// (docs/context/jeugd/regels.md); voor beide B-020 art. 5 lid 1 onder c. Hoe dat XML wordt, weet alleen de adapter (ADR-0039):
// hier geen XML en geen codes van de standaard.
//
// [F] B-002 en B-056 (WMO301), B-061 en B-062 (JW301): de header, de cliënt met BSN, geboortedatum, geslacht, naam en ten
// minste één adres (TR061), en per toegewezen product het toewijzingsnummer, het product, de toewijzingsdatum en -tijd, de
// ingangsdatum, en onder voorwaarden de einddatum en de omvang (CD041, CD076, CD079).

/** JJJJ-MM-DD, een kalenderdag in Nederlandse tijd. */
type Dag = string;

/** [F] B-056, B-062: de standaard kent `onbekend` naast `man` en `vrouw`. */
export const GESLACHTEN = ['onbekend', 'man', 'vrouw'] as const;
export type Geslacht = (typeof GESLACHTEN)[number];

/** [F] B-056, B-062: de eenheden waarin de standaard een omvang uitdrukt. */
export const EENHEDEN = ['minuut', 'uur', 'etmaal', 'dagdeel', 'stuks (output)', 'euro', 'stuks (inspanning)'] as const;
export type Eenheid = (typeof EENHEDEN)[number];

/** [F] B-056, B-062: per dag, per week, per maand of het totaal binnen de geldigheidsduur van de toewijzing. */
export const FREQUENTIES = ['per dag', 'per week', 'per maand', 'totaal'] as const;
export type Frequentie = (typeof FREQUENTIES)[number];

/** [F] TR332, OP275 (B-002, B-061): een getal van hoogstens negen cijfers, uniek binnen de gemeente. */
export const TOEWIJZINGSNUMMER_MAX = 999_999_999;

export interface NaamInBericht {
  readonly geslachtsnaam: string;
  readonly voorvoegsel?: string | undefined;
  readonly voornamen?: string | undefined;
}

/** Het adres uit de BRP (TR061). */
export interface Adresgegevens {
  readonly straat: string;
  readonly huisnummer: number;
  readonly huisletter?: string | undefined;
  readonly toevoeging?: string | undefined;
  readonly postcode: string;
  readonly plaats: string;
}

export interface ClientInBericht {
  readonly bsn: string;
  readonly geboortedatum: Dag;
  readonly geslacht: Geslacht;
  readonly naam: NaamInBericht;
  readonly adres: Adresgegevens;
}

export interface ToegewezenProduct {
  readonly toewijzingsnummer: number;
  /** De referentie uit het verzoek van de aanbieder, als hij erom vroeg (R-114 van jeugd; B-061 TR379). */
  readonly referentieAanbieder?: string | undefined;
  /** De productcategorie uit de lijst van de gemeente, twee cijfers (R-031, R-044). */
  readonly categorie: string;
  /** De productcode van de gemeente, hoogstens vijf posities. */
  readonly code: string;
  /** [P] R-031, R-044: het tijdstip van bekendmaken, als dag en als tijd (UU:MM:SS) in Nederlandse tijd. */
  readonly toewijzingsdatum: Dag;
  readonly toewijzingstijd: string;
  readonly ingangsdatum: Dag;
  readonly einddatum: Dag;
  readonly omvang: { readonly volume: number; readonly eenheid: Eenheid; readonly frequentie: Frequentie };
}

/** Een telefoonnummer zonder landnummer, alleen cijfers, met het landnummer apart. */
export interface Telefoonnummer {
  readonly landnummer: string;
  readonly nummer: string;
}

/** [F] B-061 OP130: een adres of een telefoonnummer is genoeg. */
export type Contactgegeven = { readonly adres: Adresgegevens } | { readonly telefoon: Telefoonnummer };

/** Iemand rond de cliënt die in het bericht staat (B-061 OP001, OP002). Alleen Jeugd vult dit. */
export interface RelatieInBericht {
  /** Een nummer binnen het bericht, geen BSN. */
  readonly nummer: string;
  readonly soort: 'ouder';
  readonly naam: NaamInBericht;
  readonly contact: Contactgegeven;
}

/** Eén toewijzingsbericht: één cliënt, één toegewezen product (R-031, R-044: één toewijzing per toekenning). */
export interface Toewijzingsbericht {
  /** De synthetische gemeentecode, vier cijfers. */
  readonly afzender: string;
  /** De synthetische AGB-code van de aanbieder, acht cijfers. */
  readonly ontvanger: string;
  /** De berichtidentificatie, hoogstens twaalf posities. */
  readonly identificatie: string;
  readonly dagtekening: Dag;
  readonly client: ClientInBericht;
  /** Zonder: het bericht noemt geen relaties. */
  readonly relaties?: readonly RelatieInBericht[] | undefined;
  /** De aanbieder zei dat hij de gezagsdrager kent; dan hoeft die niet mee (B-061 OP002x1). Alleen Jeugd. */
  readonly gezagsdragerBekend?: boolean | undefined;
  readonly product: ToegewezenProduct;
}
