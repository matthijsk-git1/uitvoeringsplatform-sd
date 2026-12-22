import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { andereOuderNodig, houdtHetBesluitTegen, toetsAndereOuder } from './andere-ouder.js';

// R-040 De andere ouder met gezag (docs/context/jeugd/regels.md; concept-cases V-J9 en V-J10).
const ONTVANGEN = kalenderdatum('2027-02-08');
const VANDAAG = kalenderdatum('2027-03-12');
const invoer = (anders: Partial<{ uitkomst: string; dag: string; manier: string }> = {}) => ({
  uitkomst: 'geen bezwaar gebleken',
  dag: '2027-03-10',
  manier: 'telefoon',
  ...anders,
});

describe('wat de consulent vastlegt', () => {
  it.each(['geen bezwaar gebleken', 'bezwaar', 'niet bereikt'])('%s, met de dag en de manier', (uitkomst) => {
    expect(toetsAndereOuder(invoer({ uitkomst }), ONTVANGEN, VANDAAG)).toEqual({
      geldig: true,
      uitkomst: { uitkomst, dag: '2027-03-10', manier: 'telefoon' },
    });
  });

  it('vandaag en de dag van ontvangst mogen allebei', () => {
    expect(toetsAndereOuder(invoer({ dag: '2027-03-12' }), ONTVANGEN, VANDAAG).geldig).toBe(true);
    expect(toetsAndereOuder(invoer({ dag: '2027-02-08' }), ONTVANGEN, VANDAAG).geldig).toBe(true);
  });

  it.each([
    [{ uitkomst: '' }, 'uitkomst ontbreekt'],
    [{ uitkomst: 'akkoord' }, 'onbekende uitkomst'],
    [{ dag: '' }, 'dag ontbreekt'],
    [{ dag: '2027-02-30' }, 'dag ongeldig'],
    [{ dag: '2027-03-13' }, 'dag in de toekomst'],
    [{ dag: '2027-02-07' }, 'dag voor de aanvraag'],
    [{ manier: '' }, 'manier ontbreekt'],
    [{ manier: 'via de buren' }, 'onbekende manier'],
  ])('%j: %s', (anders, fout) => {
    expect(toetsAndereOuder(invoer(anders), ONTVANGEN, VANDAAG)).toEqual({ geldig: false, fout });
  });
});

describe('wat het besluit tegenhoudt', () => {
  it('alleen bij gezamenlijk ouderlijk gezag is een uitkomst nodig', () => {
    expect(andereOuderNodig('gezamenlijk ouderlijk gezag')).toBe(true);
    for (const antwoord of ['eenhoofdig ouderlijk gezag', 'voogdij', 'niet te bepalen'] as const) {
      expect(andereOuderNodig(antwoord)).toBe(false);
    }
  });

  it('V-J9: zonder uitkomst, en ook met "niet bereikt"; geen antwoord is geen instemming', () => {
    expect(houdtHetBesluitTegen(true, undefined)).toBe('andere ouder niet vastgelegd');
    expect(houdtHetBesluitTegen(true, 'niet bereikt')).toBe('andere ouder niet bereikt');
  });

  it('V-J10: bezwaar houdt tegen, geen bezwaar niet', () => {
    expect(houdtHetBesluitTegen(true, 'bezwaar')).toBe('bezwaar van de andere ouder');
    expect(houdtHetBesluitTegen(true, 'geen bezwaar gebleken')).toBeNull();
  });

  it('is er nu maar één ouder met gezag, dan telt een eerdere uitkomst niet', () => {
    expect(houdtHetBesluitTegen(false, 'bezwaar')).toBeNull();
    expect(houdtHetBesluitTegen(false, undefined)).toBeNull();
  });
});
