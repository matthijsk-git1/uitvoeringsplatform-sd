// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { berichtenSchema, berichtSchema } from './bff';

// De soorten berichten staan dubbel in het portaal (ADR-0028, aanvulling 2026-12-03; #448). Kent het portaal een soort niet, dan valt de hele lijst Berichten
// weg, niet alleen dat ene bericht. Als tekst gelezen, niet geïmporteerd: het portaal hangt niet aan de code van de API.
const soortenInDeApi = (pad: string, naam: string): string[] => {
  const bron = readFileSync(new URL(`../../api/src/${pad}.ts`, import.meta.url), 'utf8');
  const tekst = new RegExp(`export const ${naam} = \\[([^\\]]*)\\]`).exec(bron)?.[1] ?? '';
  return [...tekst.matchAll(/'([^']+)'/g)].map((m) => m[1] ?? '').sort();
};

const [wmoInDeLijst, jeugdInDeLijst, inkomenInDeLijst] = berichtenSchema.element.options;
const [wmo, jeugd, inkomen] = berichtSchema.options;

it.each([
  {
    domein: 'de Wmo',
    api: soortenInDeApi('wmo-melding/domain/bericht', 'BERICHTSOORTEN'),
    lijst: wmoInDeLijst.options.map((o) => o.shape.soort.value),
    bericht: wmo.options.map((o) => o.shape.soort.value),
  },
  {
    domein: 'Jeugd',
    api: soortenInDeApi('jeugd/application/jeugdbericht', 'JEUGDBERICHTSOORTEN'),
    lijst: jeugdInDeLijst.shape.soort.options,
    bericht: jeugd.options.map((o) => o.shape.soort.value),
  },
  {
    domein: 'Inkomen',
    api: soortenInDeApi('inkomen/application/inkomensbericht', 'INKOMENSBERICHTSOORTEN'),
    lijst: inkomenInDeLijst.shape.soort.options,
    bericht: inkomen.options.map((o) => o.shape.soort.value),
  },
])('het portaal kent elke soort bericht van $domein, in de lijst en geopend', ({ api, lijst, bericht }) => {
  expect(api.length).toBeGreaterThanOrEqual(3);
  expect([...lijst].sort()).toEqual(api);
  expect([...bericht].sort()).toEqual(api);
});
