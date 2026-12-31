import { describe, expect, it } from 'vitest';
import { wachtOp, type Zaakstand } from './wacht-op.js';

// R-004 Op wie een melding wacht (docs/context/wmo-melding/regels.md).

const lopend: Zaakstand = {
  toegewezen: true,
  openTaak: false,
  verslagVerstrekt: false,
  aanvraag: false,
  besluitWachtOp: null,
  wachtOpAanvulling: false,
};
const op = (anders: Partial<Zaakstand>) => wachtOp({ ...lopend, ...anders });

describe('wachtOp (R-004)', () => {
  it('GC-254: van binnenkomst tot vaststellen, en een open taak gaat voor', () => {
    expect(op({ toegewezen: false })).toBe('teamleider');
    expect(op({})).toBe('consulent');
    const stappen = [
      { verslagVerstrekt: true },
      { verslagVerstrekt: true, aanvraag: true },
      { verslagVerstrekt: true, aanvraag: true, besluitWachtOp: 'toetser' },
      { verslagVerstrekt: true, aanvraag: true, besluitWachtOp: 'besluitvormer' },
    ] as const;
    expect(stappen.map(op)).toEqual(['inwoner', 'consulent', 'toetser', 'besluitvormer']);
    // R-090 van wmo-aanvraag: de cliënt moet nog iets geven.
    expect(op({ verslagVerstrekt: true, aanvraag: true, wachtOpAanvulling: true })).toBe('inwoner');
    for (const stap of stappen) expect(op({ ...stap, openTaak: true })).toBe('consulent');
  });

  it('zonder consulent is de teamleider aan zet, ook met een open taak', () => {
    expect(op({ toegewezen: false, openTaak: true })).toBe('teamleider');
    expect(op({ toegewezen: false, verslagVerstrekt: true })).toBe('teamleider');
  });

  it('een aanvraag zonder verslag, na het verstrijken van de onderzoekstermijn: de consulent', () => {
    expect(op({ aanvraag: true })).toBe('consulent');
  });
});
