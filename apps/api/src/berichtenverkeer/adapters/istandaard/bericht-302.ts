import type { XmlDocument } from 'libxml2-wasm';
import type { Retourbericht } from '../../domain/retourbericht.js';
import { type Berichtheader, leesHeader, lezer, SUBVERSIE, VERSIE } from './bericht-301.js';
import { type Knoop, document } from './xml.js';
import type { Standaard, Xsdversies } from './xsd.js';

// Het retourbericht van een iStandaard, release 3.2: de WMO302 (B-002, B-056; R-032) en de JW302 (B-061, B-062; R-045 van jeugd).
// Ook het retourbericht dat de gemeente zelf geeft op een verzoek (JW316; R-110 van jeugd) heeft deze header.
// Het neemt de header van het heenbericht over en voegt de eigen identificatie, de dagtekening en zo nodig retourcodes toe.

/** [F] B-056, B-062: "geen opmerking over deze berichtklasse"; staat bij een klasse waar niets mis mee is. */
const GEEN_OPMERKING = '0200';

/**
 * Leest een retourbericht dat al tegen de XSD is getoetst. [F] B-002 IV028 en OP065, B-061 IV028: zonder retourcodes is het
 * heenbericht goedgekeurd; met een code op de header of met een cliënt erin is het hele bericht afgekeurd.
 */
export function leesRetour(standaard: Standaard, xml: XmlDocument): Retourbericht {
  const ns = { b: standaard.berichten[standaard.retour]?.ns ?? '' };
  const waarde = lezer(standaard, standaard.retour, xml);
  const codes = xml.find('//b:RetourCode', ns).map((k) => k.content);
  const afgekeurd = codes.length > 0 || xml.get('/b:Bericht/b:Client', ns) !== null;
  return {
    ...leesHeader(standaard, standaard.retour, xml),
    identificatieRetour: waarde('/b:Bericht/b:Header/b:IdentificatieRetour'),
    dagtekeningRetour: waarde('/b:Bericht/b:Header/b:DagtekeningRetour'),
    uitkomst: afgekeurd ? 'afgekeurd' : 'goedgekeurd',
    retourcodes: [...new Set(codes)].filter((c) => c !== GEEN_OPMERKING),
  };
}

/** Een antwoord op een bericht: alleen de header, met of zonder retourcodes (IV028, de niveaus 1 en 2). */
export interface Retour extends Berichtheader {
  readonly identificatieRetour: string;
  readonly dagtekeningRetour: string;
  /** Leeg: goedgekeurd. */
  readonly retourcodes: readonly string[];
}

export function schrijfRetour(
  standaard: Standaard,
  /** De soort van het retourbericht. */
  soort: string,
  retour: Retour,
  versies: { readonly heen: Xsdversies; readonly retour: Xsdversies },
): string {
  const { ns, code } = standaard.berichten[soort] as Standaard['berichten'][string];
  const v = (naam: string): string => `${standaard.voorvoegsel}:${naam}`;
  const xsdVersie = (naam: string, versie: Xsdversies): Knoop => [
    naam,
    [
      [v('BasisschemaXsdVersie'), versie.basisschema],
      [v('BerichtXsdVersie'), versie.bericht],
    ],
  ];
  return document('Bericht', { '': ns, [standaard.voorvoegsel]: standaard.basisschema.ns }, [
    [
      'Header',
      [
        ['BerichtCode', code],
        ['BerichtVersie', VERSIE],
        ['BerichtSubversie', SUBVERSIE],
        ['Afzender', retour.afzender],
        ['Ontvanger', retour.ontvanger],
        [
          'BerichtIdentificatie',
          [
            [v('Identificatie'), retour.identificatie],
            [v('Dagtekening'), retour.dagtekening],
          ],
        ],
        xsdVersie('XsdVersie', versies.heen),
        ['IdentificatieRetour', retour.identificatieRetour],
        ['DagtekeningRetour', retour.dagtekeningRetour],
        xsdVersie('XsdVersieRetour', versies.retour),
        retour.retourcodes.length > 0
          ? ['RetourCodes', retour.retourcodes.map((retourcode): Knoop => ['RetourCode', retourcode])]
          : undefined,
      ],
    ],
  ]);
}
