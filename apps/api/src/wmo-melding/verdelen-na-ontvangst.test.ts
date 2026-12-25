import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../gemeente/gemeente.js';
import { alsTekst, Log } from '../log/log.js';
import { synthetischNummer } from '../testhulp/bsn.testhulp.js';
import type { MeldingVerdelen } from './application/melding-verdelen.js';
import { verdeelNaOntvangst } from './verdelen-na-ontvangst.js';

const NUMMER = synthetischNummer();
const heuvelstad = parseGemeente('heuvelstad', ['vlietdorp', 'heuvelstad']);

function opgevangen() {
  const regels: string[] = [];
  const logboek = new Log(
    {
      info: (regel) => regels.push(regel),
      waarschuwing: (regel) => regels.push(regel),
      fout: (regel) => regels.push(regel),
    },
    alsTekst,
  );
  return { regels, logboek };
}

const verdelenDat = (gedrag: () => Promise<unknown>) => ({ verdeel: gedrag }) as unknown as MeldingVerdelen;

describe('verdelen na ontvangst (ADR-0027)', () => {
  it('mislukt het, dan één regel met de gemeente, het ID en de foutnaam; de melding blijft staan', async () => {
    const { regels, logboek } = opgevangen();
    const verdelen = verdelenDat(() =>
      Promise.reject(Object.assign(new Error(`waarde (bsn)=(${NUMMER})`), { name: 'error', code: '40P01' })),
    );

    await expect(verdeelNaOntvangst(verdelen, logboek)(heuvelstad, 'M-1')).resolves.toBeUndefined();

    expect(regels).toEqual(['heuvelstad: verdelen van melding M-1 mislukt: error (40P01)']);
    expect(regels.join()).not.toContain(NUMMER);
  });

  it('lukt het, dan geen regel', async () => {
    const { regels, logboek } = opgevangen();

    await verdeelNaOntvangst(
      verdelenDat(() => Promise.resolve({ melding: 'M-1', uitkomst: 'geen verdeelregel' })),
      logboek,
    )(heuvelstad, 'M-1');

    expect(regels).toEqual([]);
  });
});
