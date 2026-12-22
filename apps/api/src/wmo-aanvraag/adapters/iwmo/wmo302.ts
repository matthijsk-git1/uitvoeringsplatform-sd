import type { XmlDocument } from 'libxml2-wasm';
import type { Retourbericht } from '../../../berichtenverkeer/domain/retourbericht.js';
import { SUBVERSIE, VERSIE } from './wmo301.js';
import { type Knoop, document } from './xml.js';
import { BASISSCHEMA_NS, BERICHTEN } from './xsd.js';

// De WMO302 van iWmo 3.2 (B-002, B-056; R-032): het retourbericht op een WMO301. Het neemt de header van het
// heenbericht over en voegt de eigen identificatie, de dagtekening en zo nodig retourcodes toe.

/** [F] B-056: de berichtcode van de WMO302. */
export const WMO302_CODE = '415';
/** [F] B-056: "geen opmerking over deze berichtklasse"; staat bij een klasse waar niets mis mee is. */
const GEEN_OPMERKING = '0200';

const NS = { w: BERICHTEN.WMO302.ns, iwmo: BASISSCHEMA_NS };

/**
 * Leest een WMO302 die al tegen de XSD is getoetst. [F] B-002 IV028 en OP065: zonder retourcodes is het heenbericht
 * goedgekeurd; met een code op de header of met een cliënt erin is het hele bericht afgekeurd.
 */
export function leesWmo302(xml: XmlDocument): Retourbericht {
  const waarde = (pad: string): string => {
    const knoop = xml.get(pad, NS);
    // De XSD eist elk van deze elementen; ontbreekt er een, dan is de toets overgeslagen.
    if (!knoop) throw new Error(`WMO302 zonder ${pad}: het bericht is niet tegen de XSD getoetst`);
    return knoop.content;
  };
  const codes = xml.find('//w:RetourCode', NS).map((k) => k.content);
  const afgekeurd = codes.length > 0 || xml.get('/w:Bericht/w:Client', NS) !== null;
  return {
    afzender: waarde('/w:Bericht/w:Header/w:Afzender'),
    ontvanger: waarde('/w:Bericht/w:Header/w:Ontvanger'),
    identificatie: waarde('/w:Bericht/w:Header/w:BerichtIdentificatie/iwmo:Identificatie'),
    dagtekening: waarde('/w:Bericht/w:Header/w:BerichtIdentificatie/iwmo:Dagtekening'),
    identificatieRetour: waarde('/w:Bericht/w:Header/w:IdentificatieRetour'),
    dagtekeningRetour: waarde('/w:Bericht/w:Header/w:DagtekeningRetour'),
    uitkomst: afgekeurd ? 'afgekeurd' : 'goedgekeurd',
    retourcodes: [...new Set(codes)].filter((c) => c !== GEEN_OPMERKING),
  };
}

/** Wat de nagebootste keten antwoordt: alleen de header, met of zonder retourcodes (B-002 IV028, de niveaus 1 en 2). */
export interface Retour {
  /** Afzender, ontvanger, identificatie en dagtekening van het heenbericht, ongewijzigd. */
  readonly afzender: string;
  readonly ontvanger: string;
  readonly identificatie: string;
  readonly dagtekening: string;
  readonly identificatieRetour: string;
  readonly dagtekeningRetour: string;
  /** Leeg: goedgekeurd. */
  readonly retourcodes: readonly string[];
}

export function schrijfWmo302(
  retour: Retour,
  versies: {
    readonly heen: { readonly basisschema: string; readonly bericht: string };
    readonly retour: { readonly basisschema: string; readonly bericht: string };
  },
): string {
  const xsdVersie = (naam: string, v: { readonly basisschema: string; readonly bericht: string }): Knoop => [
    naam,
    [
      ['iwmo:BasisschemaXsdVersie', v.basisschema],
      ['iwmo:BerichtXsdVersie', v.bericht],
    ],
  ];
  return document('Bericht', { '': BERICHTEN.WMO302.ns, iwmo: BASISSCHEMA_NS }, [
    [
      'Header',
      [
        ['BerichtCode', WMO302_CODE],
        ['BerichtVersie', VERSIE],
        ['BerichtSubversie', SUBVERSIE],
        ['Afzender', retour.afzender],
        ['Ontvanger', retour.ontvanger],
        [
          'BerichtIdentificatie',
          [
            ['iwmo:Identificatie', retour.identificatie],
            ['iwmo:Dagtekening', retour.dagtekening],
          ],
        ],
        xsdVersie('XsdVersie', versies.heen),
        ['IdentificatieRetour', retour.identificatieRetour],
        ['DagtekeningRetour', retour.dagtekeningRetour],
        xsdVersie('XsdVersieRetour', versies.retour),
        retour.retourcodes.length > 0
          ? ['RetourCodes', retour.retourcodes.map((code): Knoop => ['RetourCode', code])]
          : undefined,
      ],
    ],
  ]);
}
