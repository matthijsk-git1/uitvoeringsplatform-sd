import { describe, expect, it } from 'vitest';
import type { Toewijzingsstand } from './aanbiedertoewijzing.js';
import type { Besluitstand } from './besluit.js';
import type { Jeugdstand } from './toewijzen.js';
import { wachtOp } from './wacht-op.js';

// R-041 Op wie een aanvraag jeugdhulp wacht (docs/context/jeugd/regels.md).

const op = (
  stand: Jeugdstand,
  besluit: Besluitstand = 'geen concept',
  toewijzing: Toewijzingsstand | null = null,
  openTaak = false,
  wachtOpAanvulling = false,
) => wachtOp({ stand, besluit, toewijzing, openTaak, wachtOpAanvulling });

describe('wachtOp (R-041)', () => {
  it('GC-256: van binnenkomst tot sluiten, en een open taak gaat voor', () => {
    expect(op('nog niet toegewezen')).toBe('teamleider');
    expect(op('toegewezen')).toBe('consulent');
    expect(op('in behandeling', 'concept')).toBe('consulent');
    expect(op('in behandeling', 'wacht op vaststellen')).toBe('besluitvormer');
    expect(op('in behandeling', 'bekendgemaakt', 'verzonden')).toBe('aanbieder');
    expect(op('in behandeling', 'bekendgemaakt', 'geaccepteerd')).toBe('consulent');
    expect(op('in behandeling', 'wacht op vaststellen', null, true)).toBe('consulent');
    expect(op('in behandeling', 'bekendgemaakt', 'verzonden', true)).toBe('consulent');
  });

  it('vroeg de consulent om een aanvulling, dan is de ouder aan zet, behalve met een open taak of een besluit bij een ander (R-094)', () => {
    expect(op('in behandeling', 'geen concept', null, false, true)).toBe('inwoner');
    expect(op('in behandeling', 'concept', null, false, true)).toBe('inwoner');
    expect(op('in behandeling', 'concept', null, true, true)).toBe('consulent');
    expect(op('in behandeling', 'wacht op vaststellen', null, false, true)).toBe('besluitvormer');
    expect(op('in behandeling', 'ingetrokken', null, false, true)).toBe('consulent');
  });

  it('een bericht dat nog klaarstaat, gaat vanzelf weg: ook dan is de aanbieder aan zet', () => {
    expect(op('in behandeling', 'bekendgemaakt', 'klaargezet')).toBe('aanbieder');
  });

  it.each(['geen bericht', 'afgekeurd', 'uitgebleven', 'ingetrokken'] as const)(
    'komt er geen antwoord meer (%s), dan is het aan de consulent',
    (stand) => {
      expect(op('in behandeling', 'bekendgemaakt', stand)).toBe('consulent');
    },
  );

  it('na herverdelen pakt de nieuwe consulent eerst zelf op, ook als er al een besluit ligt', () => {
    expect(op('toegewezen', 'wacht op vaststellen')).toBe('consulent');
  });

  it.each(['teruggestuurd', 'vastgesteld, nog te versturen', 'ingetrokken'] as const)(
    'een besluit dat %s is: de consulent',
    (besluit) => {
      expect(op('in behandeling', besluit)).toBe('consulent');
    },
  );
});
