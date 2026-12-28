import { describe, expect, it } from 'vitest';
import { type RetourtaakBijBericht, vraagtNieuweTaak } from './retourtaak.js';

const open = (aanleiding: RetourtaakBijBericht['aanleiding']) => ({ aanleiding, afgehandeld: false });
const klaar = (aanleiding: RetourtaakBijBericht['aanleiding']) => ({ aanleiding, afgehandeld: true });

describe('R-032 wanneer een nieuwe taak bij hetzelfde bericht', () => {
  it.each([
    ['zonder eerdere taak', [], true],
    ['naast een open taak nooit', [open('niet verzonden')], false],
    ['na een afgehandelde taak om iets anders', [klaar('niet verzonden')], true],
    ['na twee afgehandelde taken om iets anders', [klaar('niet verzonden'), klaar('uitgebleven')], true],
    ['nooit twee keer om hetzelfde', [klaar('afgekeurd')], false],
    ['niet als een van de eerdere nog open is', [klaar('niet verzonden'), open('uitgebleven')], false],
  ] as const)('%s', (_wanneer, taken, verwacht) => {
    expect(vraagtNieuweTaak(taken, 'afgekeurd')).toBe(verwacht);
  });
});
