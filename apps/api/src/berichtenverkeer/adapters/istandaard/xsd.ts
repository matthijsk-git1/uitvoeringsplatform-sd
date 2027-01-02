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
import type { Formaatfout } from '../../application/berichtenformaat.js';

// De XSD's van een iStandaard (iWmo: B-056, iJw: B-062) en de toets ertegen (ADR-0039; ADR-0044, optie 3A). De bestanden staan
// niet in de repository: een script haalt ze op en toetst hun checksum. Hier nog eens per bestand, zodat de API nooit tegen een
// ander schema toetst dan het schema dat is gelezen en vastgelegd. Welke bestanden dat zijn, zegt het domein.
//
// libxml2 draait als WebAssembly en kan niet bij het bestandssysteem of het netwerk; het basisschema dat de XSD van
// een bericht importeert, komt uit het geheugen. Een document met een DTD wordt geweigerd: een retourbericht komt
// van buiten, en zonder DTD zijn er geen eigen entiteiten (XXE, een entiteitenbom).

interface Xsdbestand {
  readonly bestand: string;
  readonly ns: string;
  readonly sha256: string;
}

/** Een berichtsoort van de standaard, met haar vaste berichtcode. */
interface Berichtdefinitie extends Xsdbestand {
  readonly code: string;
}

/** Eén iStandaard: haar XSD's, en met welk bericht de gemeente toewijst en welk er op terugkomt. */
export interface Standaard<S extends string = string> {
  /** Zoals ze in een melding heet, met de release. */
  readonly naam: string;
  /** Het voorvoegsel van het basisschema in de XML en in de XSD's. */
  readonly voorvoegsel: string;
  /** Waar de checksums zijn vastgelegd. */
  readonly bron: string;
  /** Het script dat de bestanden ophaalt. */
  readonly script: string;
  readonly basisschema: Xsdbestand;
  readonly berichten: Readonly<Record<S, Berichtdefinitie>>;
  readonly heen: S;
  readonly retour: S;
}

/** De versies van de XSD's, zoals ze in de header van een bericht gaan. */
export interface Xsdversies {
  readonly basisschema: string;
  readonly bericht: string;
}

/** Een bericht van de keten is klein; wat groter is, wordt niet gelezen. */
export const BERICHT_MAX_BYTES = 1_000_000;

/** Naast `src/` en naast `dist/`: `apps/api/<naam>`, en in het image `/app/<naam>`. */
export const mapNaastDeCode = (naam: string): string => join(import.meta.dirname, '..', '..', '..', '..', naam);

export class XsdOntbreekt extends Error {
  constructor({ naam, script }: Pick<Standaard, 'naam' | 'script'>, map: string, wat: string) {
    super(
      `De XSD's van ${naam} staan niet (goed) in ${map}: ${wat}. Ze staan niet in de repository (ADR-0039); ` +
        `haal ze op met \`bash ${script}\`.`,
    );
    this.name = 'XsdOntbreekt';
  }
}

function lees(standaard: Standaard, map: string, { bestand, sha256 }: Xsdbestand): Buffer {
  let inhoud: Buffer;
  try {
    inhoud = readFileSync(join(map, bestand));
  } catch {
    throw new XsdOntbreekt(standaard, map, `${bestand} ontbreekt`);
  }
  if (createHash('sha256').update(inhoud).digest('hex') !== sha256) {
    throw new XsdOntbreekt(standaard, map, `${bestand} heeft een andere checksum dan ${standaard.bron}`);
  }
  return inhoud;
}

// De XSD van een bericht importeert `basisschema.xsd`, in kleine letters; het bestand kan `Basisschema.xsd` heten (B-056).
// libxml2 vraagt het op naast de XSD van het bericht; dit adres bestaat alleen in het geheugen, per standaard een ander.
const adresVan = ({ voorvoegsel }: Standaard): string => `${voorvoegsel}-xsd:/`;
const basisschemas = new XmlBufferInputProvider({});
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
export class BerichtenXsd<S extends string = string> {
  readonly #validators = new Map<string, XsdValidator>();
  readonly versies: Readonly<Record<S, Xsdversies>>;

  constructor(
    readonly standaard: Standaard<S>,
    map: string,
  ) {
    const adres = adresVan(standaard);
    basisschemas.addBuffer(`${adres}basisschema.xsd`, lees(standaard, map, standaard.basisschema));
    if (!geregistreerd) {
      xmlRegisterInputProvider(basisschemas);
      geregistreerd = true;
    }
    const versies: Partial<Record<S, Xsdversies>> = {};
    for (const soort of Object.keys(standaard.berichten) as S[]) {
      const definitie = standaard.berichten[soort];
      const xsd = XmlDocument.fromBuffer(lees(standaard, map, definitie), { url: `${adres}${definitie.bestand}` });
      try {
        const versie = (naam: string): string => {
          const waarde = xsd.get(`//v:${naam}`, { v: standaard.basisschema.ns })?.content;
          if (!waarde) throw new XsdOntbreekt(standaard, map, `${definitie.bestand} noemt geen ${naam}`);
          return waarde;
        };
        versies[soort] = { basisschema: versie('BasisschemaXsdVersie'), bericht: versie('BerichtXsdVersie') };
        this.#validators.set(soort, XsdValidator.fromDoc(xsd));
      } finally {
        xsd.dispose();
      }
    }
    this.versies = versies as Record<S, Xsdversies>;
  }

  /**
   * Leest de XML, toetst haar tegen de XSD van de soort en geeft het document aan `gebruik`; daarna is het document
   * vrijgegeven. Een fout in de vorm komt terug als lijst, zonder waarden uit het bericht.
   */
  metGeldigDocument<T>(
    soort: S,
    xml: string,
    gebruik: (document: XmlDocument) => T,
  ):
    | { readonly geldig: true; readonly uitkomst: T }
    | { readonly geldig: false; readonly fouten: readonly Formaatfout[] } {
    const gelezen = this.metDocument(xml, (document) => {
      try {
        this.#validators.get(soort)?.validate(document);
      } catch (e) {
        if (e instanceof XmlValidateError)
          return { geldig: false, fouten: e.details.map((d) => fout(d.message)) } as const;
        throw e;
      }
      return { geldig: true, uitkomst: gebruik(document) } as const;
    });
    return gelezen.geldig ? gelezen.uitkomst : gelezen;
  }

  /** Leest de XML zonder haar tegen een XSD te toetsen: alleen om te zien van wie een kapot bericht is. */
  metDocument<T>(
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
      return { geldig: true, uitkomst: gebruik(document) };
    } finally {
      document.dispose();
    }
  }

  sluit(): void {
    for (const validator of this.#validators.values()) validator.dispose();
  }
}
