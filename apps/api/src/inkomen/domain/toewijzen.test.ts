import { describe, expect, it } from 'vitest';
import { opBeslisdatum } from './toewijzen.js';

const zaak = (id: string, einddatum: string, bekendTotEnMet?: string | null) => ({
  id,
  beslissing: { einddatum },
  bekendTotEnMet,
});
const volgorde = (...zaken: ReturnType<typeof zaak>[]) => zaken.sort(opBeslisdatum).map((z) => z.id);

describe('R-061 en R-068: wat het eerst besloten moet zijn, staat bovenaan', () => {
  it('op de laatste dag van de beslistermijn, en bij dezelfde dag op nummer', () => {
    expect(volgorde(zaak('IA-3', '2027-04-05'), zaak('IA-2', '2027-04-05'), zaak('IA-1', '2027-04-06', null))).toEqual([
      'IA-2',
      'IA-3',
      'IA-1',
    ]);
  });

  it('V-I28: moet niet behandelen eerder bekend zijn, dan telt die dag; ligt die later, dan de beslistermijn', () => {
    expect(
      volgorde(
        zaak('gewoon', '2027-04-05', null),
        zaak('eerder bekend', '2027-04-15', '2027-03-20'),
        zaak('later bekend', '2027-04-01', '2027-04-20'),
      ),
    ).toEqual(['eerder bekend', 'later bekend', 'gewoon']);
  });
});
