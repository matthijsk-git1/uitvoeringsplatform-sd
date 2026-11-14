import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { gemeentenSchema } from '../bff/gemeenten';
import { ikSchema } from '../bff/ik';
import { meldingSchema } from '../bff/melding';
import { werkvoorraadSchema } from '../bff/werkvoorraad';

// Elk voorbeeldbestand exporteert alleen voorbeelden van één soort antwoord van de BFF; hier staat welk
// schema bij welk bestand hoort. Zo lopen de voorbeelden (en daarmee de nep-BFF en het schermenboek) niet
// uiteen met wat de werkplek van de BFF verwacht. Een nieuw voorbeeldbestand zonder schema hier laat de
// test falen.
const SCHEMA_PER_BESTAND: Record<string, z.ZodType> = {
  './gemeenten.ts': gemeentenSchema,
  './ik.ts': ikSchema,
  './melding.ts': meldingSchema,
  './werkvoorraad.ts': werkvoorraadSchema,
};

const bestanden = import.meta.glob<Record<string, unknown>>(['./*.ts', '!./*.test.ts'], { eager: true });

describe('voorbeelden', () => {
  it('elk voorbeeld past bij het schema van zijn scherm', () => {
    const fouten: string[] = [];
    for (const [bestand, voorbeelden] of Object.entries(bestanden)) {
      const schema = SCHEMA_PER_BESTAND[bestand];
      if (!schema) {
        fouten.push(`${bestand}: geen schema in SCHEMA_PER_BESTAND`);
        continue;
      }
      if (Object.keys(voorbeelden).length === 0) fouten.push(`${bestand}: geen voorbeelden`);
      for (const [naam, voorbeeld] of Object.entries(voorbeelden)) {
        const uitkomst = schema.safeParse(voorbeeld);
        if (!uitkomst.success) fouten.push(`${bestand} ${naam}: ${uitkomst.error.message}`);
      }
    }

    expect(Object.keys(bestanden).sort()).toEqual(Object.keys(SCHEMA_PER_BESTAND).sort());
    expect(fouten).toEqual([]);
  });
});
