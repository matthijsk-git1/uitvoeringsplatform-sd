import type { XmlDocument, XmlNode } from 'libxml2-wasm';
import {
  EENHEID,
  FREQUENTIE,
  GESLACHT,
  leesHeader,
  optioneel,
  SUBVERSIE,
  VERSIE,
} from '../../../berichtenverkeer/adapters/istandaard/bericht-301.js';
import { document, type Knoop } from '../../../berichtenverkeer/adapters/istandaard/xml.js';
import type { Standaard, Xsdversies } from '../../../berichtenverkeer/adapters/istandaard/xsd.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type { Berichtkenmerk, GevraagdProduct, Verwijzertype, Verzoekbericht } from '../../domain/verzoek.js';
import type { Berichtsoort } from './xsd.js';

// Het verzoek om toewijzing van een aanbieder, de JW315 van iJw 3.2 (B-061, B-062; R-110). De gemeente leest hem; schrijven doet alleen de
// nagebootste aanbieder (demo, tests en specificaties). De codes van de standaard staan alleen hier en in `bericht-301.ts`.
// Niet gelezen, want de gemeente doet er deze ronde niets mee: het nummer en de ingangsdatum van een open beschikking, en of er een landelijk raamcontract is.

/** [F] B-062, `LDT_TypeVerwijzer`. */
const VERWIJZERTYPE: Readonly<Record<Verwijzertype, string>> = {
  gemeente: '01',
  huisarts: '02',
  jeugdarts: '03',
  'gecertificeerde instelling': '04',
  'medisch specialist': '05',
  'geen verwijzer': '06',
  'rechter of justitie': '08',
};
/** [F] B-062, `LDT_JaNee`. */
const JA = '1';
const NEE = '2';

function uitCode<T extends string>(codes: Readonly<Record<T, string>>, code: string): T {
  const gevonden = (Object.keys(codes) as T[]).find((waarde) => codes[waarde] === code);
  // De XSD laat geen andere code toe; kent deze adapter haar niet, dan is de lijst hierboven niet compleet.
  if (gevonden === undefined) throw new Error('Een code uit de standaard die de adapter niet kent');
  return gevonden;
}

/** Leest een JW315 die al tegen de XSD is getoetst. Een datum die de kalender niet kent, geeft een fout. */
export function leesVerzoek(standaard: Standaard<Berichtsoort>, xml: XmlDocument): Verzoekbericht {
  const ns = { b: standaard.berichten.JW315.ns, v: standaard.basisschema.ns };
  const lezerVan = (knoop: XmlNode) => {
    // Alles wat verplicht is, eiste de XSD al. Spaties om een datum of getal laat ze toe.
    const mag = (pad: string): string | null => knoop.get(pad, ns)?.content.trim() ?? null;
    return { mag, moet: (pad: string): string => mag(pad) ?? '' };
  };
  const { mag, moet } = lezerVan(xml.root);
  const overHetKind = mag('b:Client/b:Commentaar');

  const producten = xml.find('/b:Bericht/b:Client/b:AangevraagdeProducten/b:AangevraagdProduct', ns).map((knoop) => {
    const product = lezerVan(knoop);
    const einddatum = product.mag('b:ToewijzingEinddatum');
    const volume = product.mag('b:Omvang/v:Volume');
    const budget = product.mag('b:Budget');
    const commentaar = [overHetKind, product.mag('b:Commentaar')].filter((deel) => deel !== null);
    return {
      referentie: product.moet('b:ReferentieAanbieder'),
      categorie: product.mag('b:Product/v:Categorie'),
      code: product.mag('b:Product/v:Code'),
      ingangsdatum: kalenderdatum(product.moet('b:ToewijzingIngangsdatum')),
      einddatum: einddatum === null ? null : kalenderdatum(einddatum),
      omvang:
        volume === null
          ? null
          : {
              volume: Number(volume),
              eenheid: uitCode(EENHEID, product.moet('b:Omvang/v:Eenheid')),
              frequentie: uitCode(FREQUENTIE, product.moet('b:Omvang/v:Frequentie')),
            },
      budget: budget === null ? null : Number(budget),
      verwijzer: {
        type: uitCode(VERWIJZERTYPE, product.moet('b:Verwijzer/v:Type')),
        naam: product.mag('b:Verwijzer/v:Naam'),
        code: product.mag('b:Verwijzer/v:ZorgverlenerCode'),
      },
      commentaar: commentaar.length === 0 ? null : commentaar.join('\n\n'),
    } satisfies GevraagdProduct;
  });
  const bekend = mag('b:Client/b:GezagsdragerBekend');
  return {
    ...leesHeader(standaard, 'JW315', xml),
    kind: { bsn: moet('b:Client/b:Bsn'), geboortedatum: moet('b:Client/b:Geboortedatum/v:Datum') },
    gezagsdragerBekend: bekend === null ? null : bekend === JA,
    producten,
  };
}

/** Van wie een bericht is dat niet door de XSD kwam, of undefined als dat niet te lezen is (R-110). De vorm is die van de XSD. */
export function leesKenmerk(standaard: Standaard<Berichtsoort>, xml: XmlDocument): Berichtkenmerk | undefined {
  const ns = { b: standaard.berichten.JW315.ns, v: standaard.basisschema.ns };
  const waarde = (pad: string): string => xml.get(`/b:Bericht/b:Header/${pad}`, ns)?.content ?? '';
  const kenmerk = {
    afzender: waarde('b:Afzender'),
    ontvanger: waarde('b:Ontvanger'),
    identificatie: waarde('b:BerichtIdentificatie/v:Identificatie'),
    dagtekening: waarde('b:BerichtIdentificatie/v:Dagtekening').trim(),
  };
  try {
    kalenderdatum(kenmerk.dagtekening);
  } catch {
    return undefined;
  }
  return /^\d{8}$/.test(kenmerk.afzender) &&
    /^\d{4}$/.test(kenmerk.ontvanger) &&
    /^.{1,12}$/u.test(kenmerk.identificatie) &&
    kenmerk.identificatie.trim() !== ''
    ? kenmerk
    : undefined;
}

/** Een verzoek zoals een aanbieder het stuurt: met de naam van het kind, die de gemeente niet leest. */
export interface VerzoekVanAanbieder extends Verzoekbericht {
  readonly kind: Verzoekbericht['kind'] & { readonly geslachtsnaam: string; readonly voornamen?: string | undefined };
}

export function schrijfVerzoek(
  standaard: Standaard<Berichtsoort>,
  verzoek: VerzoekVanAanbieder,
  versies: Xsdversies,
): string {
  const { ns, code } = standaard.berichten.JW315;
  const v = (naam: string): string => `${standaard.voorvoegsel}:${naam}`;
  const { kind, gezagsdragerBekend } = verzoek;
  return document('Bericht', { '': ns, [standaard.voorvoegsel]: standaard.basisschema.ns }, [
    [
      'Header',
      [
        ['BerichtCode', code],
        ['BerichtVersie', VERSIE],
        ['BerichtSubversie', SUBVERSIE],
        ['Afzender', verzoek.afzender],
        ['Ontvanger', verzoek.ontvanger],
        [
          'BerichtIdentificatie',
          [
            [v('Identificatie'), verzoek.identificatie],
            [v('Dagtekening'), verzoek.dagtekening],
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
        ['Bsn', kind.bsn],
        ['Geboortedatum', [[v('Datum'), kind.geboortedatum]]],
        ['Geslacht', GESLACHT.onbekend],
        [
          'Naam',
          [[v('Geslachtsnaam'), [[v('Achternaam'), kind.geslachtsnaam]]], optioneel(v('Voornamen'), kind.voornamen)],
        ],
        gezagsdragerBekend === null ? undefined : ['GezagsdragerBekend', gezagsdragerBekend ? JA : NEE],
        [
          'AangevraagdeProducten',
          verzoek.producten.map((product): Knoop => {
            const { categorie, omvang, verwijzer } = product;
            return [
              'AangevraagdProduct',
              [
                ['ReferentieAanbieder', product.referentie],
                categorie === null
                  ? undefined
                  : ['Product', [[v('Categorie'), categorie], optioneel(v('Code'), product.code)]],
                ['ToewijzingIngangsdatum', product.ingangsdatum],
                optioneel('ToewijzingEinddatum', product.einddatum),
                omvang === null
                  ? undefined
                  : [
                      'Omvang',
                      [
                        [v('Volume'), omvang.volume],
                        [v('Eenheid'), EENHEID[omvang.eenheid]],
                        [v('Frequentie'), FREQUENTIE[omvang.frequentie]],
                      ],
                    ],
                optioneel('Budget', product.budget),
                [
                  'Verwijzer',
                  [
                    [v('Type'), VERWIJZERTYPE[verwijzer.type]],
                    optioneel(v('Naam'), verwijzer.naam),
                    optioneel(v('ZorgverlenerCode'), verwijzer.code),
                  ],
                ],
                optioneel('Commentaar', product.commentaar),
              ],
            ];
          }),
        ],
      ],
    ],
  ]);
}
