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
    const vanToetsReden = [...domein.matchAll(/fout: '([^']+)'/g)].map((m) => m[1]);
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
