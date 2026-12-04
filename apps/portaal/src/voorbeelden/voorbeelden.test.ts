import { isDeepStrictEqual } from 'node:util';
import { describe, expect, it } from 'vitest';
import type { z } from 'zod';

// Elk voorbeeldbestand exporteert `schema`, het schema uit `../bff.ts` van het antwoord dat het nadoet; elke andere
// export is een voorbeeld van dat antwoord. De test vindt de bestanden zelf. Zo lopen de voorbeelden (en daarmee
// de nep-BFF en het schermenboek) niet uiteen met wat het portaal van de BFF verwacht. Zod laat een onbekend veld
// stil weg; daarom moet het geparste voorbeeld gelijk zijn aan het voorbeeld zelf.
const bestanden = import.meta.glob<Record<string, unknown>>(['./*.ts', '!./*.test.ts'], { eager: true });

const isSchema = (waarde: unknown): waarde is z.ZodType =>
  typeof (waarde as { safeParse?: unknown } | undefined)?.safeParse === 'function';

describe('voorbeelden', () => {
  it('elk voorbeeld past precies bij het schema van zijn bestand', () => {
    const fouten: string[] = [];
    for (const [bestand, { schema, ...voorbeelden }] of Object.entries(bestanden)) {
      if (!isSchema(schema)) {
        fouten.push(`${bestand}: exporteert geen schema`);
        continue;
      }
      if (Object.keys(voorbeelden).length === 0) fouten.push(`${bestand}: geen voorbeelden`);
      for (const [naam, voorbeeld] of Object.entries(voorbeelden)) {
        const uitkomst = schema.safeParse(voorbeeld);
        if (!uitkomst.success) fouten.push(`${bestand} ${naam}: ${uitkomst.error.message}`);
        else if (!isDeepStrictEqual(uitkomst.data, voorbeeld))
          fouten.push(`${bestand} ${naam}: heeft een veld dat het schema niet kent`);
      }
    }

    expect(Object.keys(bestanden).length).toBeGreaterThan(0);
    expect(fouten).toEqual([]);
  });
});
