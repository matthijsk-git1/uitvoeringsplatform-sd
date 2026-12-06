import { getConfig } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TIJD_PER_TEST_MS, WACHTTIJD_MS } from './tijden';

// LES-0018: de wachttijd van `findBy*` geldt in elk testbestand (via `setupFiles`), is ruim genoeg voor de koude
// start van de eerste render op een drukke machine, en blijft onder de tijd per test, zodat een element dat nooit
// komt faalt met de melding van Testing Library en niet met een kale time-out.
describe('de wachttijd van de componenttests (LES-0018)', () => {
  it('staat aan in elk testbestand', () => {
    expect(getConfig().asyncUtilTimeout).toBe(WACHTTIJD_MS);
  });

  it('is meer dan de standaard van 1000 ms en minder dan de tijd per test', () => {
    expect(WACHTTIJD_MS).toBeGreaterThan(1000);
    expect(WACHTTIJD_MS).toBeLessThan(TIJD_PER_TEST_MS);
  });
});
