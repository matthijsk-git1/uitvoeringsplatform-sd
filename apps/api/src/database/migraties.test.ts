import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// Een migratie geldt voor elke gemeente. Wat per gemeente verschilt, staat in haar inrichtingsbestand (R-050; ADR-0014 en ADR-0051, aanvulling
// 2026-12-25; AUD-050). Deze zeven vulden de inrichting van de twee testgemeenten, van vóór dat bestand. De lijst groeit niet.
const VAN_VOOR_HET_BESTAND = ['0029', '0032', '0037', '0049', '0053', '0067', '0068'];

it('alleen de zeven migraties van vóór het inrichtingsbestand noemen een gemeente bij naam (AUD-050)', () => {
  const map = new URL('./migraties/', import.meta.url);
  const noemen = readdirSync(map)
    .filter((naam) => /^\d{4}-.*\.ts$/.test(naam))
    .filter((naam) => /vlietdorp|heuvelstad|polderveen/i.test(readFileSync(new URL(naam, map), 'utf8')))
    .map((naam) => naam.slice(0, 4));
  expect(noemen.sort()).toEqual(VAN_VOOR_HET_BESTAND);
});
