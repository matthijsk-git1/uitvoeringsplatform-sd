import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { WMO_PRODUCTCATEGORIEEN } from '../../domain/productcategorie.js';

// R-075 van wmo-melding: de productcategorieën waar de beheerder uit kiest, zijn die van de standaard (B-056). De XSD staat niet in de repository
// (ADR-0039): ontbreekt hij, draai dan `bash scripts/ci/iwmo-xsd.sh`.
it('de productcategorieën zijn die uit de XSD van iWmo, met dezelfde namen', () => {
  const xsd = readFileSync(fileURLToPath(new URL('../../../../iwmo-xsd/Basisschema.xsd', import.meta.url)), 'utf8');
  const type = /<xs:simpleType name="LDT_ProductCategorie">[\s\S]*?<\/xs:simpleType>/.exec(xsd)?.[0] ?? '';
  const waarden = [
    ...type.matchAll(/<xs:enumeration value="(\d\d)">[\s\S]*?<xs:documentation>([^<]*)<\/xs:documentation>/g),
  ];
  expect(waarden.map(([, code, naam]) => ({ code, naam: naam?.trim() }))).toEqual(WMO_PRODUCTCATEGORIEEN);
});
