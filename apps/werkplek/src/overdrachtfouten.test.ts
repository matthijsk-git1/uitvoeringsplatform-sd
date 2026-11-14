// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HERVERDEELREDENEN } from './bff/herverdelen';
import { VOORVOEGSEL } from './bff/overdragen';
import { FOUT_BIJ_OVERDRAGEN } from './overdrachtfouten';

// Het scherm herkent een 422 van overdragen aan de zin die de API in `message` zet (`Ongeldige invoer: <fout>`); de
// API geeft geen veld. Deze test leest elke fout die overdragen kan geven uit de code van de API en legt die naast de
// sleutels van `FOUT_BIJ_OVERDRAGEN`: een nieuwe of veranderde zin laat hem falen, in plaats van dat het veld stil een
// algemene melding wordt (zoals `documenteisen.test.ts`). Als tekst gelezen, niet geïmporteerd: de werkplek hangt niet
// aan de code van de API.
const api = (pad: string) => readFileSync(new URL(`../../api/src/wmo-melding/${pad}`, import.meta.url), 'utf8');
const usecase = api('application/werk-overdragen.ts');
const domein = api('domain/herverdelen.ts');

describe('de fouten van de API bij overdragen', () => {
  it('elke fout uit werk-overdragen.ts en toetsReden heeft een tekst bij een veld, en andersom', () => {
    const vanDeUsecase = [...usecase.matchAll(/new OngeldigeInvoer\('([^']+)'\)/g)].map((m) => m[1]);
    // Elke `new OngeldigeInvoer(` is een letterlijke zin, of de fout van toetsReden; een zin in een andere vorm laat
    // het aantal niet kloppen.
    expect(usecase.split('new OngeldigeInvoer(').length - 1).toBe(vanDeUsecase.length + 1);
    // Uit de union van `Redentoets`, zoals `herverdeeleisen.test.ts` (review PR #249, punt 2): TypeScript dwingt af dat
    // elke fout die toetsReden geeft daarin staat.
    const union = /readonly fout:\s*([^;]+);/.exec(domein)?.[1] ?? '';
    const vanToetsReden = union.split('|').map((deel) => {
      const letterlijk = /^\s*(['"])(.+)\1\s*$/.exec(deel);
      if (!letterlijk) throw new Error(`Geen letterlijke zin in Redentoets: ${deel}`);
      return letterlijk[2];
    });
    // De use case geeft ook de fout van toetsReden door.
    expect(usecase).toContain('new OngeldigeInvoer(reden.fout)');
    expect(vanDeUsecase.length).toBeGreaterThan(0);
    expect(vanToetsReden.length).toBeGreaterThan(0);

    expect([...new Set([...vanDeUsecase, ...vanToetsReden])].sort()).toEqual(Object.keys(FOUT_BIJ_OVERDRAGEN).sort());
  });

  it('de zin begint met het voorvoegsel dat de werkplek weghaalt', () => {
    expect(api('application/melding-herverdelen.ts')).toContain(`super(\`${VOORVOEGSEL}\${fout}\`);`);
  });

  it('een 400 noemt het team-ID of het lichaam, met de zinnen die de werkplek herkent', async () => {
    const { VORMFOUT } = await import('./bff/overdragen');
    const controller = api('adapters/http/werkvoorraad.controller.ts');
    // `draagOver` leest eerst het team uit het pad (`leesMeldingId`), dan het lichaam (`leesBody`).
    expect(controller).toMatch(
      /const teamId = leesMeldingId\(team\);\s+const invoer = leesBody\(overdrachtSchema, body\);/,
    );
    expect(controller).toContain(`throw new BadRequestException('${VORMFOUT.team}');`);
    expect(controller).toContain(`throw new BadRequestException('${VORMFOUT.invoer}');`);
  });

  it('de redenen in de werkplek zijn die van de API', () => {
    expect(domein).toContain(
      `export const HERVERDEELREDENEN = [${HERVERDEELREDENEN.map((r) => `'${r}'`).join(', ')}] as const;`,
    );
  });
});
