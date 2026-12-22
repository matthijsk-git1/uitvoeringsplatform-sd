import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  XmlBufferInputProvider,
  XmlDocument,
  XmlParseError,
  XmlValidateError,
  XsdValidator,
  xmlRegisterInputProvider,
} from 'libxml2-wasm';
import type { Formaatfout } from '../../../berichtenverkeer/application/berichtenformaat.js';

// De XSD's van iWmo 3.2 (B-056) en de toets ertegen (ADR-0039). De bestanden staan niet in de repository:
// `scripts/ci/iwmo-xsd.sh` haalt ze op en toetst de zip op haar checksum. Hier nog eens per bestand, zodat de API nooit
// tegen een ander schema toetst dan het schema dat is gelezen en vastgelegd.
//
// libxml2 draait als WebAssembly en kan niet bij het bestandssysteem of het netwerk; het basisschema dat de XSD van
// een bericht importeert, komt uit het geheugen. Een document met een DTD wordt geweigerd: een retourbericht komt
// van buiten, en zonder DTD zijn er geen eigen entiteiten (XXE, een entiteitenbom).

export const BASISSCHEMA_NS = 'http://www.istandaarden.nl/iwmo/3_2/basisschema/schema';
export const BERICHTEN = {
  WMO301: { bestand: 'WMO301.xsd', ns: 'http://www.istandaarden.nl/iwmo/3_2/wmo301/schema' },
  WMO302: { bestand: 'WMO302.xsd', ns: 'http://www.istandaarden.nl/iwmo/3_2/wmo302/schema' },
} as const;
export type Berichtsoort = keyof typeof BERICHTEN;

/** sha256 per bestand uit de zip van B-056 (versie 1.0 van 2022-09-29). */
const CHECKSUMS: Readonly<Record<string, string>> = {
  'Basisschema.xsd': 'd03278f3b022f6ad1f56941dd20f3b1ca5172d5363f8a177ed6be3c93d6a2c9d',
  'WMO301.xsd': 'c47ddc3d66cd4304eeed93d4a7f8c9e976ee0638353eb9567dfbd82f3c04522e',
  'WMO302.xsd': '6a2a29e643dce5ee6342c6ee29a9028a0c327566b6b82849dd7ae2e59cc808f2',
};

/** Een bericht van de keten is klein; wat groter is, wordt niet gelezen. */
export const BERICHT_MAX_BYTES = 1_000_000;

/** Naast `src/` en naast `dist/`: `apps/api/iwmo-xsd`, en in het image `/app/iwmo-xsd`. */
export const STANDAARDMAP = join(import.meta.dirname, '..', '..', '..', '..', 'iwmo-xsd');

export class IwmoXsdOntbreekt extends Error {
  constructor(map: string, wat: string) {
    super(
      `De XSD's van iWmo 3.2 staan niet (goed) in ${map}: ${wat}. Ze staan niet in de repository (ADR-0039); ` +
        'haal ze op met `bash scripts/ci/iwmo-xsd.sh`.',
    );
    this.name = 'IwmoXsdOntbreekt';
  }
}

function lees(map: string, bestand: string): Buffer {
  let inhoud: Buffer;
  try {
    inhoud = readFileSync(join(map, bestand));
  } catch {
    throw new IwmoXsdOntbreekt(map, `${bestand} ontbreekt`);
  }
  if (createHash('sha256').update(inhoud).digest('hex') !== CHECKSUMS[bestand]) {
    throw new IwmoXsdOntbreekt(map, `${bestand} heeft een andere checksum dan B-056`);
  }
  return inhoud;
}

// De XSD van een bericht importeert `basisschema.xsd`, in kleine letters; het bestand heet `Basisschema.xsd` (B-056).
// libxml2 vraagt het op naast de XSD van het bericht; dit adres bestaat alleen in het geheugen.
const ADRES = 'iwmo-xsd:/';
const basisschema = new XmlBufferInputProvider({});
let geregistreerd = false;

/** Haalt de namespace en de waarde uit een melding van libxml2; wat overblijft noemt elementen, geen waarden. */
function fout(melding: string): Formaatfout {
  const zonderNs = melding.replaceAll(/\{[^}]*\}/g, '').trim();
  const element = /^Element '([^']+)'/.exec(zonderNs)?.[1] ?? 'document';
  const verwacht = /Expected is (?:one of )?\( ([^)]*) \)/.exec(zonderNs)?.[1];
  const facet = /\[facet '([^']+)'\]/.exec(zonderNs)?.[1];
  if (zonderNs.includes('Missing child element'))
    return { element, fout: `mist een element (verwacht: ${verwacht ?? '?'})` };
  if (zonderNs.includes('This element is not expected')) {
    return { element, fout: verwacht ? `staat hier niet (verwacht: ${verwacht})` : 'staat hier niet' };
  }
  if (facet) return { element, fout: `de waarde past niet (${facet})` };
  if (zonderNs.includes('is not a valid value')) return { element, fout: 'de waarde is ongeldig' };
  if (zonderNs.includes('No matching global declaration')) return { element, fout: 'is geen bericht van deze soort' };
  return { element, fout: 'past niet in het schema' };
}

/** De gelezen XSD's met per berichtsoort een validator. Eén keer laden per proces; `sluit()` geeft het geheugen vrij. */
export class IwmoXsd {
  private constructor(
    private readonly validators: Readonly<Record<Berichtsoort, XsdValidator>>,
    /** De versies van de XSD's, zoals ze in de header van een bericht gaan. */
    readonly versies: Readonly<Record<Berichtsoort, { readonly basisschema: string; readonly bericht: string }>>,
  ) {}

  static laad(map: string = STANDAARDMAP): IwmoXsd {
    basisschema.addBuffer(`${ADRES}basisschema.xsd`, lees(map, 'Basisschema.xsd'));
    if (!geregistreerd) {
      xmlRegisterInputProvider(basisschema);
      geregistreerd = true;
    }
    const validators: Partial<Record<Berichtsoort, XsdValidator>> = {};
    const versies: Partial<Record<Berichtsoort, { basisschema: string; bericht: string }>> = {};
    for (const soort of Object.keys(BERICHTEN) as Berichtsoort[]) {
      const xsd = XmlDocument.fromBuffer(lees(map, BERICHTEN[soort].bestand), {
        url: `${ADRES}${BERICHTEN[soort].bestand}`,
      });
      try {
        const versie = (naam: string): string => {
          const waarde = xsd.get(`//iwmo:${naam}`, { iwmo: BASISSCHEMA_NS })?.content;
          if (!waarde) throw new IwmoXsdOntbreekt(map, `${BERICHTEN[soort].bestand} noemt geen ${naam}`);
          return waarde;
        };
        versies[soort] = { basisschema: versie('BasisschemaXsdVersie'), bericht: versie('BerichtXsdVersie') };
        validators[soort] = XsdValidator.fromDoc(xsd);
      } finally {
        xsd.dispose();
      }
    }
    return new IwmoXsd(
      validators as Record<Berichtsoort, XsdValidator>,
      versies as Record<Berichtsoort, { basisschema: string; bericht: string }>,
    );
  }

  /**
   * Leest de XML, toetst haar tegen de XSD van de soort en geeft het document aan `gebruik`; daarna is het document
   * vrijgegeven. Een fout in de vorm komt terug als lijst, zonder waarden uit het bericht.
   */
  metGeldigDocument<T>(
    soort: Berichtsoort,
    xml: string,
    gebruik: (document: XmlDocument) => T,
  ):
    | { readonly geldig: true; readonly uitkomst: T }
    | { readonly geldig: false; readonly fouten: readonly Formaatfout[] } {
    if (Buffer.byteLength(xml, 'utf8') > BERICHT_MAX_BYTES) {
      return { geldig: false, fouten: [{ element: 'document', fout: 'te groot' }] };
    }
    let document: XmlDocument;
    try {
      document = XmlDocument.fromString(xml);
    } catch (e) {
      if (e instanceof XmlParseError)
        return { geldig: false, fouten: [{ element: 'document', fout: 'geen welgevormde XML' }] };
      throw e;
    }
    try {
      if (document.dtd !== null)
        return { geldig: false, fouten: [{ element: 'document', fout: 'een DTD is niet toegestaan' }] };
      try {
        this.validators[soort].validate(document);
      } catch (e) {
        if (e instanceof XmlValidateError) return { geldig: false, fouten: e.details.map((d) => fout(d.message)) };
        throw e;
      }
      return { geldig: true, uitkomst: gebruik(document) };
    } finally {
      document.dispose();
    }
  }

  sluit(): void {
    for (const validator of Object.values(this.validators)) validator.dispose();
  }
}
