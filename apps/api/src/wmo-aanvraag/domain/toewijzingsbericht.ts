// R-031 De toewijzing naar de aanbieder en R-032 Het retourbericht (docs/context/wmo-aanvraag/regels.md; ADR-0038).
// Wat er in een toewijzingsbericht gaat, in de woorden van het domein: de verplichte delen en het product, niet meer
// (K6; B-001 art. 5.2.1 lid 2 onder a; B-020 art. 5 lid 1 onder c). Hoe dat XML wordt, weet alleen de adapter
// (ADR-0039): het domein kent geen XML en geen codes van de standaard.
//
// [F] B-002 en B-056 (de XSD van de WMO301): de header, de cliënt met BSN, geboortedatum, geslacht, naam en ten minste
// één adres (TR061), en per toegewezen product het toewijzingsnummer, het product, de toewijzingsdatum en -tijd, de
// ingangsdatum, en onder voorwaarden de einddatum en de omvang (CD041, CD076, CD079).

/** JJJJ-MM-DD, een kalenderdag in Nederlandse tijd. */
type Dag = string;

/** [F] B-056: de standaard kent `onbekend` naast `man` en `vrouw`. */
export const GESLACHTEN = ['onbekend', 'man', 'vrouw'] as const;
export type Geslacht = (typeof GESLACHTEN)[number];

/** [F] B-056: de eenheden waarin de standaard een omvang uitdrukt. */
export const EENHEDEN = ['minuut', 'uur', 'etmaal', 'dagdeel', 'stuks (output)', 'euro', 'stuks (inspanning)'] as const;
export type Eenheid = (typeof EENHEDEN)[number];

/** [F] B-056: per dag, per week, per maand of het totaal binnen de geldigheidsduur van de toewijzing. */
export const FREQUENTIES = ['per dag', 'per week', 'per maand', 'totaal'] as const;
export type Frequentie = (typeof FREQUENTIES)[number];

/** [F] R-031 (TR332, OP275; B-056): een getal van hoogstens negen cijfers, uniek binnen de gemeente. */
export const TOEWIJZINGSNUMMER_MAX = 999_999_999;

export interface NaamInBericht {
  readonly geslachtsnaam: string;
  readonly voorvoegsel?: string | undefined;
  readonly voornamen?: string | undefined;
}

/** Het adres uit de BRP (TR061). */
export interface AdresInBericht {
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
  readonly adres: AdresInBericht;
}

export interface ToegewezenProduct {
  readonly toewijzingsnummer: number;
  /** De productcategorie uit de lijst van de gemeente, twee cijfers (R-031: 01 hulp bij het huishouden, 02 begeleiding). */
  readonly categorie: string;
  /** De productcode van de gemeente, hoogstens vijf posities. */
  readonly code: string;
  /** [P] R-031: het tijdstip van bekendmaken, als dag en als tijd (UU:MM:SS) in Nederlandse tijd. */
  readonly toewijzingsdatum: Dag;
  readonly toewijzingstijd: string;
  readonly ingangsdatum: Dag;
  readonly einddatum: Dag;
  readonly omvang: { readonly volume: number; readonly eenheid: Eenheid; readonly frequentie: Frequentie };
}

/** Eén toewijzingsbericht: één cliënt, één toegewezen product (R-031: één toewijzing per toekenning). */
export interface Toewijzingsbericht {
  /** De synthetische gemeentecode, vier cijfers. */
  readonly afzender: string;
  /** De synthetische AGB-code van de aanbieder, acht cijfers. */
  readonly ontvanger: string;
  /** De berichtidentificatie, hoogstens twaalf posities. */
  readonly identificatie: string;
  readonly dagtekening: Dag;
  readonly client: ClientInBericht;
  readonly product: ToegewezenProduct;
}

/**
 * Wat een retourbericht zegt (R-032). [F] B-002 IV028: zonder retourcodes is het heenbericht volledig goedgekeurd;
 * met een code op de header, of met een cliënt erin (OP065: alleen cliënten met een afgekeurde berichtklasse), is het
 * hele bericht afgekeurd (OP286: het geldt dan als niet verzonden).
 */
export interface Retourbericht {
  readonly afzender: string;
  readonly ontvanger: string;
  /** De identificatie en dagtekening van het heenbericht waar dit het antwoord op is. */
  readonly identificatie: string;
  readonly dagtekening: Dag;
  readonly identificatieRetour: string;
  readonly dagtekeningRetour: Dag;
  readonly uitkomst: 'goedgekeurd' | 'afgekeurd';
  /** De codes van de afkeur, elk één keer, zonder de code voor "geen opmerking over deze berichtklasse". */
  readonly retourcodes: readonly string[];
}
