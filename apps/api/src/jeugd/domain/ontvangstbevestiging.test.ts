import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bevestigOntvangst } from './ontvangstbevestiging.js';
import { jeugdvoorziening } from './voorziening.js';

describe('bevestigOntvangst (R-037)', () => {
  it('V-J1: noemt beide datums, de vertrouwenspersoon en wat te doen bij acute nood', () => {
    const bevestiging = bevestigOntvangst(kalenderdatum('2027-02-08'));

    expect(bevestiging).toMatchObject({
      regel: 'R-037',
      datumVanOntvangst: '2027-02-08',
      beslissing: { einddatum: '2027-04-05' },
      bronnen: ['B-007', 'B-024'],
    });
    expect(bevestiging.vertrouwenspersoon.uitleg).toMatch(/vertrouwenspersoon/);
    expect(bevestiging.acuteNood.uitleg).toMatch(/Bel 112/);
  });
});

describe('jeugdvoorziening (R-037)', () => {
  it('kent alleen wat op de lijst staat', () => {
    expect(jeugdvoorziening('jeugdhulp-ambulant')?.naam).toBe('ambulante jeugdhulp');
    expect(jeugdvoorziening('hulp-bij-het-huishouden')).toBeUndefined();
    expect(jeugdvoorziening(undefined)).toBeUndefined();
  });
});
