import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Regelversie, Verdeelsoort } from './verdeelregel.js';

/** Eén versie van een verdeelregel voor een test (R-076); synthetisch. Een ingangsdag null geldt vanaf het begin. */
export const regelversie = (
  versie: number,
  soort: Verdeelsoort,
  geldtVan: string | null,
  ingetrokken = false,
): Regelversie => ({
  id: 'VR-N1',
  versie,
  soort,
  geldtVan: geldtVan === null ? null : kalenderdatum(geldtVan),
  ingetrokken,
});
