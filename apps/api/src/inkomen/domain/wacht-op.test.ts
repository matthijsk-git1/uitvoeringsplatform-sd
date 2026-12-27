import { describe, expect, it } from 'vitest';
import { type Zaakvoortgang, wachtOp } from './wacht-op.js';

// R-072 Op wie een aanvraag bijzondere bijstand wacht (docs/context/inkomen/regels.md).

const op = (meer: Partial<Zaakvoortgang>) =>
  wachtOp({
    stand: 'in behandeling',
    wachtOpStukken: false,
    besluit: 'geen concept',
    taakOpen: false,
    laterBesluit: null,
    betaling: null,
    ...meer,
  });

describe('wachtOp (R-072)', () => {
  it('V-I30: van binnenkomst tot sluiten', () => {
    expect(op({ stand: 'nog niet toegewezen' })).toBe('teamleider');
    expect(op({ stand: 'toegewezen' })).toBe('consulent');
    expect(op({})).toBe('consulent');
    expect(op({ wachtOpStukken: true })).toBe('inwoner');
    expect(op({ besluit: 'wacht op vaststellen' })).toBe('besluitvormer');
    expect(op({ besluit: 'bekendgemaakt', betaling: 'klaargezet' })).toBe('uitkeringsadministrateur');
    expect(op({ besluit: 'bekendgemaakt', betaling: 'uitgevoerd' })).toBe('consulent');
  });

  it('na herverdelen pakt de nieuwe consulent eerst zelf op, ook als er al een besluit ligt', () => {
    expect(op({ stand: 'toegewezen', besluit: 'wacht op vaststellen', wachtOpStukken: true })).toBe('consulent');
  });

  it.each(['concept', 'teruggestuurd', 'vastgesteld, nog te versturen'] as const)(
    'een besluit dat %s is: de consulent',
    (besluit) => {
      expect(op({ besluit })).toBe('consulent');
    },
  );

  it.each(['vrijgegeven', 'onbekend', 'aangenomen', 'geweigerd'] as const)(
    'een betaling die %s is: de uitkeringsadministrateur',
    (betaling) => {
      expect(op({ besluit: 'bekendgemaakt', betaling })).toBe('uitkeringsadministrateur');
    },
  );

  it('na het besluit gaat een open taak voor, en daarna een later besluit', () => {
    const later = { besluit: 'bekendgemaakt', betaling: 'geweigerd', laterBesluit: 'wacht op vaststellen' } as const;
    expect(op({ ...later, taakOpen: true })).toBe('consulent');
    expect(op(later)).toBe('besluitvormer');
    expect(op({ besluit: 'bekendgemaakt', betaling: 'uitgevoerd', laterBesluit: 'concept' })).toBe('consulent');
  });

  it('een afwijzing heeft geen betaling: de consulent sluit het dossier', () => {
    expect(op({ besluit: 'bekendgemaakt' })).toBe('consulent');
  });
});
