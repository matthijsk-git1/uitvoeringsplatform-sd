import type { XmlDocument } from 'libxml2-wasm';
import type { Eenheid, Frequentie, Geslacht, Toewijzingsbericht } from '../../domain/toewijzingsbericht.js';
import { type Knoop, document } from './xml.js';
import { BASISSCHEMA_NS, BERICHTEN } from './xsd.js';

// De WMO301 van iWmo 3.2 (B-002, B-056; R-031): de elementen in de volgorde van de XSD. Alleen de verplichte delen en
// het product (K6): geen communicatie, juridische status, wettelijke vertegenwoordiging, commentaar of relaties, en van
// het adres alleen wat de BRP geeft. De codes van de standaard staan alleen hier.

/** [F] B-056: de berichtcode van de WMO301 en de release 3.2 (versie 3, subversie 2). */
export const WMO301_CODE = '414';
export const VERSIE = '3';
export const SUBVERSIE = '2';

const GESLACHT: Readonly<Record<Geslacht, string>> = { onbekend: '0', man: '1', vrouw: '2' };
const EENHEID: Readonly<Record<Eenheid, string>> = {
  minuut: '01',
  uur: '04',
  etmaal: '14',
  dagdeel: '16',
  'stuks (output)': '82',
  euro: '83',
  'stuks (inspanning)': '84',
};
const FREQUENTIE: Readonly<Record<Frequentie, string>> = {
  'per dag': '1',
  'per week': '2',
  'per maand': '4',
  totaal: '6',
};
/** [F] B-056: het adres uit de BRP. */
const ADRESSOORT_BRP = '01';
/** [A] De gesimuleerde BRP kent geen naamgebruik; de eigen naam is de waarde die niets over een partner zegt. */
const NAAMGEBRUIK_EIGEN_NAAM = '1';

const optioneel = (naam: string, waarde: string | undefined): Knoop | undefined =>
  waarde === undefined ? undefined : [naam, waarde];

export function schrijfWmo301(
  bericht: Toewijzingsbericht,
  versies: { readonly basisschema: string; readonly bericht: string },
): string {
  const { client, product } = bericht;
  return document('Bericht', { '': BERICHTEN.WMO301.ns, iwmo: BASISSCHEMA_NS }, [
    [
      'Header',
      [
        ['BerichtCode', WMO301_CODE],
        ['BerichtVersie', VERSIE],
        ['BerichtSubversie', SUBVERSIE],
        ['Afzender', bericht.afzender],
        ['Ontvanger', bericht.ontvanger],
        [
          'BerichtIdentificatie',
          [
            ['iwmo:Identificatie', bericht.identificatie],
            ['iwmo:Dagtekening', bericht.dagtekening],
          ],
        ],
        [
          'XsdVersie',
          [
            ['iwmo:BasisschemaXsdVersie', versies.basisschema],
            ['iwmo:BerichtXsdVersie', versies.bericht],
          ],
        ],
      ],
    ],
    [
      'Client',
      [
        ['Bsn', client.bsn],
        ['Geboortedatum', [['iwmo:Datum', client.geboortedatum]]],
        ['Geslacht', GESLACHT[client.geslacht]],
        [
          'Naam',
          [
            [
              'iwmo:Geslachtsnaam',
              [['iwmo:Achternaam', client.naam.geslachtsnaam], optioneel('iwmo:Voorvoegsel', client.naam.voorvoegsel)],
            ],
            optioneel('iwmo:Voornamen', client.naam.voornamen),
            ['iwmo:NaamGebruik', NAAMGEBRUIK_EIGEN_NAAM],
          ],
        ],
        [
          'Contactgegevens',
          [
            [
              'Contact',
              [
                ['Soort', ADRESSOORT_BRP],
                [
                  'Adres',
                  [
                    [
                      'iwmo:Huis',
                      [
                        ['iwmo:Huisnummer', client.adres.huisnummer],
                        optioneel('iwmo:Huisletter', client.adres.huisletter),
                        optioneel('iwmo:HuisnummerToevoeging', client.adres.toevoeging),
                      ],
                    ],
                    ['iwmo:Postcode', client.adres.postcode],
                    ['iwmo:Straatnaam', client.adres.straat],
                    ['iwmo:Plaatsnaam', client.adres.plaats],
                  ],
                ],
              ],
            ],
          ],
        ],
        [
          'ToegewezenProducten',
          [
            [
              'ToegewezenProduct',
              [
                ['ToewijzingNummer', product.toewijzingsnummer],
                [
                  'Product',
                  [
                    ['iwmo:Categorie', product.categorie],
                    ['iwmo:Code', product.code],
                  ],
                ],
                ['Toewijzingsdatum', product.toewijzingsdatum],
                ['Toewijzingstijd', product.toewijzingstijd],
                ['Ingangsdatum', product.ingangsdatum],
                ['Einddatum', product.einddatum],
                [
                  'Omvang',
                  [
                    ['iwmo:Volume', product.omvang.volume],
                    ['iwmo:Eenheid', EENHEID[product.omvang.eenheid]],
                    ['iwmo:Frequentie', FREQUENTIE[product.omvang.frequentie]],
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

/** De header van een WMO301 die al tegen de XSD is getoetst; voor de nagebootste keten, die hem in het retourbericht overneemt. */
export function leesHeaderWmo301(xml: XmlDocument): {
  afzender: string;
  ontvanger: string;
  identificatie: string;
  dagtekening: string;
} {
  const ns = { w: BERICHTEN.WMO301.ns, iwmo: BASISSCHEMA_NS };
  const waarde = (pad: string): string => {
    const knoop = xml.get(pad, ns);
    if (!knoop) throw new Error(`WMO301 zonder ${pad}: het bericht is niet tegen de XSD getoetst`);
    return knoop.content;
  };
  return {
    afzender: waarde('/w:Bericht/w:Header/w:Afzender'),
    ontvanger: waarde('/w:Bericht/w:Header/w:Ontvanger'),
    identificatie: waarde('/w:Bericht/w:Header/w:BerichtIdentificatie/iwmo:Identificatie'),
    dagtekening: waarde('/w:Bericht/w:Header/w:BerichtIdentificatie/iwmo:Dagtekening'),
  };
}
