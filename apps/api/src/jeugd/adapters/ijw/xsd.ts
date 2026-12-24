import { BerichtenXsd, mapNaastDeCode, type Standaard } from '../../../berichtenverkeer/adapters/istandaard/xsd.js';

export type Berichtsoort = 'JW301' | 'JW302';

/** iJw 3.2.0 (B-062): de namespaces, de berichtcodes en de sha256 per bestand. */
export const IJW: Standaard<Berichtsoort> = {
  naam: 'iJw 3.2',
  voorvoegsel: 'ijw',
  bron: 'B-062',
  script: 'scripts/ci/ijw-xsd.sh',
  basisschema: {
    bestand: 'basisschema.xsd',
    ns: 'http://www.istandaarden.nl/ijw/3_2/basisschema/schema',
    sha256: 'f5be0f4fc68d30549fabf090cf5940aaeb3a02b8053c6ed99404cf7144a408db',
  },
  berichten: {
    JW301: {
      bestand: 'JW301.xsd',
      ns: 'http://www.istandaarden.nl/ijw/3_2/jw301/schema',
      sha256: '122a1e3831d1368ac9567a5ade65a809fbad6521b89462efe1eaaba66aa75d49',
      code: '436',
    },
    JW302: {
      bestand: 'JW302.xsd',
      ns: 'http://www.istandaarden.nl/ijw/3_2/jw302/schema',
      sha256: 'ce8c041dc12bccd7f9b8d2a25997586bc2bab9f37eecd280f01883fea0ca1f4c',
      code: '437',
    },
  },
  heen: 'JW301',
  retour: 'JW302',
};

export class IjwXsd extends BerichtenXsd<Berichtsoort> {
  static laad(map: string = mapNaastDeCode('ijw-xsd')): IjwXsd {
    return new IjwXsd(IJW, map);
  }
}
