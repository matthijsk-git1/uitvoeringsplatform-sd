import { BerichtenXsd, mapNaastDeCode, type Standaard } from '../../../berichtenverkeer/adapters/istandaard/xsd.js';

export {
  BERICHT_MAX_BYTES,
  XsdOntbreekt as IwmoXsdOntbreekt,
} from '../../../berichtenverkeer/adapters/istandaard/xsd.js';

export type Berichtsoort = 'WMO301' | 'WMO302';

/** iWmo 3.2 (B-056): de namespaces, de berichtcodes en de sha256 per bestand uit de zip (versie 1.0 van 2022-09-29). */
export const IWMO: Standaard<Berichtsoort> = {
  naam: 'iWmo 3.2',
  voorvoegsel: 'iwmo',
  bron: 'B-056',
  script: 'scripts/ci/iwmo-xsd.sh',
  basisschema: {
    bestand: 'Basisschema.xsd',
    ns: 'http://www.istandaarden.nl/iwmo/3_2/basisschema/schema',
    sha256: 'd03278f3b022f6ad1f56941dd20f3b1ca5172d5363f8a177ed6be3c93d6a2c9d',
  },
  berichten: {
    WMO301: {
      bestand: 'WMO301.xsd',
      ns: 'http://www.istandaarden.nl/iwmo/3_2/wmo301/schema',
      sha256: 'c47ddc3d66cd4304eeed93d4a7f8c9e976ee0638353eb9567dfbd82f3c04522e',
      code: '414',
    },
    WMO302: {
      bestand: 'WMO302.xsd',
      ns: 'http://www.istandaarden.nl/iwmo/3_2/wmo302/schema',
      sha256: '6a2a29e643dce5ee6342c6ee29a9028a0c327566b6b82849dd7ae2e59cc808f2',
      code: '415',
    },
  },
  heen: 'WMO301',
  retour: 'WMO302',
};

export class IwmoXsd extends BerichtenXsd<Berichtsoort> {
  static laad(map: string = mapNaastDeCode('iwmo-xsd')): IwmoXsd {
    return new IwmoXsd(IWMO, map);
  }
}
