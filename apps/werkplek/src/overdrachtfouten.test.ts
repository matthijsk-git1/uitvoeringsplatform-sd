// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { foutBijOverdragen } from './overdrachtfouten';

// De reden van een 422 is een vaste waarde (ADR-0028, aanvulling 2026-12-04); de werkplek leest de zin niet meer
// (#255). Een 400 heeft geen reden: die zin legt deze test nog naast de controller van de API. Als tekst gelezen, niet
// geïmporteerd: de werkplek hangt niet aan de code van de API.
const controller = readFileSync(
  new URL('../../api/src/wmo-melding/adapters/http/werkvoorraad.controller.ts', import.meta.url),
  'utf8',
);

describe('de fouten van de API bij overdragen', () => {
  it('een bekende reden geeft het veld en de tekst; die van toetsReden zijn die van herverdelen', () => {
    expect(foutBijOverdragen('vorige consulent ontbreekt')).toEqual({
      veld: 'van',
      tekst: 'Kies van wie het werk overgaat.',
    });
    expect(foutBijOverdragen('consulent ontbreekt')).toEqual({ veld: 'naar', tekst: 'Kies naar wie het werk gaat.' });
    expect(foutBijOverdragen('reden ontbreekt')).toEqual({ veld: 'reden', tekst: 'Kies een reden.' });
  });

  it('een reden van herverdelen alleen, een onbekende of een naam van Object geeft niets', () => {
    for (const reden of ['nieuwe consulent is dezelfde als de huidige', 'iets nieuws', '', 'toString', '__proto__']) {
      expect(foutBijOverdragen(reden)).toBeUndefined();
    }
  });

  it('een 400 noemt het team-ID of het lichaam, met de zinnen die de werkplek herkent', async () => {
    const { VORMFOUT } = await import('./bff/overdragen');
    // `draagOver` leest eerst het team uit het pad (`leesMeldingId`), dan het lichaam (`leesBody`).
    expect(controller).toMatch(
      /const teamId = leesMeldingId\(team\);\s+const invoer = leesBody\(overdrachtSchema, body\);/,
    );
    expect(controller).toContain(`throw new BadRequestException('${VORMFOUT.team}');`);
    expect(controller).toContain(`throw new BadRequestException('${VORMFOUT.invoer}');`);
  });

  it('bij Jeugd noemt een 400 het nummer in het pad met een andere zin', async () => {
    const { VORMFOUT_JEUGD } = await import('./bff/overdragen');
    const verzoek = readFileSync(
      new URL('../../api/src/jeugd/adapters/http/werkplek-verzoek.ts', import.meta.url),
      'utf8',
    );
    expect(verzoek).toContain(`throw new BadRequestException('${VORMFOUT_JEUGD.team}');`);
    expect(verzoek).toContain(`throw new BadRequestException('${VORMFOUT_JEUGD.invoer}');`);
  });
});
