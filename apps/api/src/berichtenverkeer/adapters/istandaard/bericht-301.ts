import type { XmlDocument } from 'libxml2-wasm';
import type {
  Adresgegevens,
  Contactgegeven,
  Eenheid,
  Frequentie,
  Geslacht,
  NaamInBericht,
  Toewijzingsbericht,
} from '../../domain/toewijzingsbericht.js';
import { type Knoop, document } from './xml.js';
import type { Standaard, Xsdversies } from './xsd.js';

// Het toewijzingsbericht van een iStandaard, release 3.2: de WMO301 (B-002, B-056; R-031) en de JW301 (B-061, B-062; R-044
// van jeugd). De elementen en hun volgorde zijn voor beide gelijk; de naamruimten, de berichtcode en de lijst met
// productcategorieën verschillen (ADR-0044). Alleen de verplichte delen, het product, zo nodig de relaties en na een verzoek de referentie van de aanbieder: geen communicatie,
// juridische status, wettelijke vertegenwoordiging of commentaar, en van het adres alleen wat de BRP geeft. De codes van de
// standaard staan alleen hier.

/** [F] B-056, B-062: de release 3.2 (versie 3, subversie 2). */
export const VERSIE = '3';
export const SUBVERSIE = '2';

export const GESLACHT: Readonly<Record<Geslacht, string>> = { onbekend: '0', man: '1', vrouw: '2' };
export const EENHEID: Readonly<Record<Eenheid, string>> = {
  minuut: '01',
  uur: '04',
  etmaal: '14',
  dagdeel: '16',
  'stuks (output)': '82',
  euro: '83',
  'stuks (inspanning)': '84',
};
export const FREQUENTIE: Readonly<Record<Frequentie, string>> = {
  'per dag': '1',
  'per week': '2',
  'per maand': '4',
  totaal: '6',
};
/** [F] B-056, B-062: het adres uit de BRP. */
const ADRESSOORT_BRP = '01';
/** [A] De gesimuleerde BRP kent geen naamgebruik; de eigen naam is de waarde die niets over een partner zegt. */
const NAAMGEBRUIK_EIGEN_NAAM = '1';
/** [F] B-062, `LDT_SoortRelatie`; alleen de soort die een domein gebruikt. */
const RELATIESOORT = { ouder: '10' } as const;

export const optioneel = (naam: string, waarde: string | number | null | undefined): Knoop | undefined =>
  waarde === undefined || waarde === null ? undefined : [naam, waarde];

export function schrijfToewijzing(standaard: Standaard, bericht: Toewijzingsbericht, versies: Xsdversies): string {
  const { ns, code } = standaard.berichten[standaard.heen] as Standaard['berichten'][string];
  /** De naam van een element uit het basisschema. */
  const v = (naam: string): string => `${standaard.voorvoegsel}:${naam}`;

  const geboortedatum = (dag: string): Knoop => ['Geboortedatum', [[v('Datum'), dag]]];
  const naam = (van: NaamInBericht): Knoop => [
    'Naam',
    [
      [v('Geslachtsnaam'), [[v('Achternaam'), van.geslachtsnaam], optioneel(v('Voorvoegsel'), van.voorvoegsel)]],
      optioneel(v('Voornamen'), van.voornamen),
      [v('NaamGebruik'), NAAMGEBRUIK_EIGEN_NAAM],
    ],
  ];
  const adres = (van: Adresgegevens): Knoop => [
    'Adres',
    [
      [
        v('Huis'),
        [
          [v('Huisnummer'), van.huisnummer],
          optioneel(v('Huisletter'), van.huisletter),
          optioneel(v('HuisnummerToevoeging'), van.toevoeging),
        ],
      ],
      [v('Postcode'), van.postcode],
      [v('Straatnaam'), van.straat],
      [v('Plaatsnaam'), van.plaats],
    ],
  ];
  const contact = (van: Contactgegeven): Knoop => [
    'Contact',
    [
      ['Soort', ADRESSOORT_BRP],
      'adres' in van
        ? adres(van.adres)
        : [
            'Telefoon',
            [
              [
                v('Telefoon01'),
                [
                  [v('Telefoonnummer'), van.telefoon.nummer],
                  [v('Landnummer'), van.telefoon.landnummer],
                ],
              ],
            ],
          ],
    ],
  ];

  const { client, product, relaties = [] } = bericht;
  return document('Bericht', { '': ns, [standaard.voorvoegsel]: standaard.basisschema.ns }, [
    [
      'Header',
      [
        ['BerichtCode', code],
        ['BerichtVersie', VERSIE],
        ['BerichtSubversie', SUBVERSIE],
        ['Afzender', bericht.afzender],
        ['Ontvanger', bericht.ontvanger],
        [
          'BerichtIdentificatie',
          [
            [v('Identificatie'), bericht.identificatie],
            [v('Dagtekening'), bericht.dagtekening],
          ],
        ],
        [
          'XsdVersie',
          [
            [v('BasisschemaXsdVersie'), versies.basisschema],
            [v('BerichtXsdVersie'), versies.bericht],
          ],
        ],
      ],
    ],
    [
      'Client',
      [
        ['Bsn', client.bsn],
        geboortedatum(client.geboortedatum),
        ['Geslacht', GESLACHT[client.geslacht]],
        naam(client.naam),
        relaties.length === 0
          ? undefined
          : [
              'Relaties',
              relaties.map((r): Knoop => [
                'Relatie',
                [['Nummer', r.nummer], ['Soort', RELATIESOORT[r.soort]], naam(r.naam), contact(r.contact)],
              ]),
            ],
        ['Contactgegevens', [contact(client)]],
        [
          'ToegewezenProducten',
          [
            [
              'ToegewezenProduct',
              [
                ['ToewijzingNummer', product.toewijzingsnummer],
                optioneel('ReferentieAanbieder', product.referentieAanbieder),
                [
                  'Product',
                  [
                    [v('Categorie'), product.categorie],
                    [v('Code'), product.code],
                  ],
                ],
                ['Toewijzingsdatum', product.toewijzingsdatum],
                ['Toewijzingstijd', product.toewijzingstijd],
                ['Ingangsdatum', product.ingangsdatum],
                ['Einddatum', product.einddatum],
                [
                  'Omvang',
                  [
                    [v('Volume'), product.omvang.volume],
                    [v('Eenheid'), EENHEID[product.omvang.eenheid]],
                    [v('Frequentie'), FREQUENTIE[product.omvang.frequentie]],
                  ],
                ],
              ],
            ],
          ],
        ],
      ],
    ],
  ]);
}

/** De header van een bericht: wat het retourbericht ongewijzigd overneemt. */
export interface Berichtheader {
  readonly afzender: string;
  readonly ontvanger: string;
  readonly identificatie: string;
  readonly dagtekening: string;
}

/** Leest een waarde uit een bericht dat al tegen de XSD is getoetst; `b:` is het bericht, `v:` het basisschema. */
export function lezer(standaard: Standaard, soort: string, xml: XmlDocument): (pad: string) => string {
  const ns = { b: standaard.berichten[soort]?.ns ?? '', v: standaard.basisschema.ns };
  return (pad) => {
    const knoop = xml.get(pad, ns);
    // De XSD eist elk van deze elementen; ontbreekt er een, dan is de toets overgeslagen.
    if (!knoop) throw new Error(`${soort} zonder ${pad}: het bericht is niet tegen de XSD getoetst`);
    return knoop.content;
  };
}

export function leesHeader(standaard: Standaard, soort: string, xml: XmlDocument): Berichtheader {
  const waarde = lezer(standaard, soort, xml);
  return {
    afzender: waarde('/b:Bericht/b:Header/b:Afzender'),
    ontvanger: waarde('/b:Bericht/b:Header/b:Ontvanger'),
    identificatie: waarde('/b:Bericht/b:Header/b:BerichtIdentificatie/v:Identificatie'),
    dagtekening: waarde('/b:Bericht/b:Header/b:BerichtIdentificatie/v:Dagtekening'),
  };
}
