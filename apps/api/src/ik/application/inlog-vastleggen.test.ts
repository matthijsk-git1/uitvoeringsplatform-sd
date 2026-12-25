import { describe, expect, it, vi } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import type { Gebruiker } from '../../authenticatie/token-controle.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { InlogVastleggen } from './inlog-vastleggen.js';

// R-009 en R-023 (AUD-018): dat een medewerker ooit inlogde, staat vast vanaf de eerste keer. Synthetische ID's.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const gebruiker = (rollen: string[]): Gebruiker => ({ id: 'u-fatima', gemeente: vlietdorp, rollen });

function maak() {
  const ingelogd = new Set<string>();
  const audit: AuditRegel[] = [];
  const fout = vi.fn();
  const vastleggen = new InlogVastleggen(
    {
      legEersteInlogVast: async (_gemeente, medewerker, regel) => {
        if (ingelogd.has(medewerker)) return;
        ingelogd.add(medewerker);
        audit.push(regel);
      },
    },
    { fout },
  );
  return { ingelogd, audit, fout, vastleggen };
}

describe('de eerste inlog van een medewerker (AUD-018)', () => {
  it('legt haar één keer vast, met één auditregel van de systeemactor', async () => {
    const { ingelogd, audit, vastleggen } = maak();

    await vastleggen.legVast(gebruiker(['consulent']));
    await vastleggen.legVast(gebruiker(['consulent']));

    expect([...ingelogd]).toEqual(['u-fatima']);
    expect(audit).toEqual([
      {
        actor: 'inloggen',
        actortype: 'systeem',
        handeling: 'eerste inlog vastleggen',
        objecttype: 'medewerker',
        objectId: 'u-fatima',
        doel: 'werk verdelen',
      },
    ]);
  });

  it.each([['inwoner'], ['beheerder']])('van een %s legt het niets vast: die krijgt geen zaken', async (rol) => {
    const { ingelogd, audit, vastleggen } = maak();

    await vastleggen.legVast(gebruiker([rol]));

    expect([...ingelogd, ...audit]).toEqual([]);
  });

  it('lukt het vastleggen niet, dan gaat het inloggen door, met een regel in de log zonder het ID', async () => {
    const fout = vi.fn();
    const oorzaak = new Error('geen verbinding');
    const vastleggen = new InlogVastleggen({ legEersteInlogVast: () => Promise.reject(oorzaak) }, { fout });

    await expect(vastleggen.legVast(gebruiker(['consulent']))).resolves.toBeUndefined();

    expect(fout).toHaveBeenCalledExactlyOnceWith(vlietdorp, 'eerste inlog vastleggen mislukt', oorzaak);
  });
});
