// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HERVERDEELREDENEN } from './bff/herverdelen';
import { FOUT_BIJ_VELD, MAX_TOELICHTING } from './herverdeeleisen';

// Het formulier herkent een 422 aan de zin die de API in `message` zet (`Ongeldige invoer: <fout>`). Deze test leest
// elke `fout` uit de union van `Redentoets` (domein) en elke `OngeldigeInvoer` uit de use case, en legt die naast de sleutels van
// `FOUT_BIJ_VELD`: een nieuwe of veranderde zin laat hem falen, in plaats van dat de fout stil van het veld naar een
// algemene melding gaat (review PR #248, punt 2). Ook de redenen en de grens van de toelichting zijn die van de API.
// Als tekst gelezen, niet geïmporteerd: de werkplek hangt niet aan de code van de API.
const api = (pad: string) => readFileSync(new URL(`../../api/src/wmo-melding/${pad}`, import.meta.url), 'utf8');
const domein = api('domain/herverdelen.ts');
const useCase = api('application/melding-herverdelen.ts');
const bff = readFileSync(new URL('./bff/herverdelen.ts', import.meta.url), 'utf8');

describe('de eisen van de API bij herverdelen', () => {
  it('elke fout uit toetsReden en de use case heeft een tekst bij een veld, en andersom', () => {
    // De fouten van toetsReden uit de union van `Redentoets`, niet uit de return-regels: TypeScript dwingt af dat elke
    // `fout` die de functie geeft daarin staat, ook als hij tussen dubbele quotes of als template literal geschreven
    // is (review PR #249, punt 2). Elk deel van de union moet een letterlijke zin zijn.
    const union = /readonly fout:\s*([^;]+);/.exec(domein)?.[1] ?? '';
    const delen = union
      .split('|')
      .map((deel) => deel.trim())
      .filter((deel) => deel !== '');
    expect(delen.length).toBeGreaterThan(0);
    const uitHetDomein = delen.map((deel) => {
      const letterlijk = /^(['"])(.+)\1$/.exec(deel);
      if (!letterlijk) throw new Error(`Geen letterlijke zin in Redentoets: ${deel}`);
      return letterlijk[2];
    });

    // De use case: elke `new OngeldigeInvoer(` is een letterlijke zin tussen enkele quotes, of de fout van
    // toetsReden die hij doorgeeft. Een zin in een andere vorm (een template literal, een constante) laat het aantal
    // niet kloppen.
    const uitDeUseCase = [...useCase.matchAll(/new OngeldigeInvoer\('([^']+)'\)/g)].map((m) => m[1]);
    const aanroepen = useCase.split('new OngeldigeInvoer(').length - 1;
    expect(useCase).toContain('new OngeldigeInvoer(reden.fout)');
    expect(aanroepen).toBe(uitDeUseCase.length + 1);

    expect([...new Set([...uitHetDomein, ...uitDeUseCase])].sort()).toEqual(Object.keys(FOUT_BIJ_VELD).sort());
  });

  it('de API zet "Ongeldige invoer: " voor de fout, en de werkplek haalt precies dat eraf', () => {
    expect(useCase).toContain('super(`Ongeldige invoer: ${fout}`);');
    expect(bff).toContain("replace(/^Ongeldige invoer: /, '')");
  });

  it('de redenen van het formulier zijn die van de API, in dezelfde volgorde', () => {
    const lijst = HERVERDEELREDENEN.map((r) => `'${r}'`).join(', ');

    expect(domein).toContain(`export const HERVERDEELREDENEN = [${lijst}] as const;`);
  });

  it('de grens van de toelichting die het scherm noemt, is die van de API', () => {
    expect(domein).toContain(`const MAX_TOELICHTING = ${MAX_TOELICHTING};`);
  });
});
