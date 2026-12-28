import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  kanaalBij,
  laatsteBezwaardag,
  maakBekend,
  naVerbetering,
  verbeterfout,
  voorDeInwoner,
} from './bekendmaking.js';

describe('bekendmaken (R-068)', () => {
  it('via het portaal alleen als de inwoner daarmee instemde', () => {
    expect(kanaalBij({ instemmingPortaalOp: '2027-02-08T09:15:00.000Z' })).toBe('portaal');
    expect(kanaalBij({ instemmingPortaalOp: null })).toBe('post');
  });

  it.each([
    ['2027-02-24', '2027-04-07'],
    // Zes weken na 5 april is maandag 17 mei: tweede pinksterdag.
    ['2027-04-05', '2027-05-18'],
    // Zes weken na 27 februari is een zaterdag.
    ['2027-02-27', '2027-04-12'],
  ])('bekendgemaakt op %s: bezwaar kan tot en met %s', (dag, bezwaarTot) => {
    const bekendgemaaktOp = kalenderdatum(dag);
    expect(maakBekend('post', bekendgemaaktOp)).toEqual({ kanaal: 'post', bekendgemaaktOp, bezwaarTot });
  });
});

describe('de dag van verzending verbeteren (R-068, V-I33)', () => {
  const dag = (d: string) => maakBekend('post', kalenderdatum(d));
  const verbetering = (d: string, op: string) => ({
    ...dag(d),
    verbeterdOp: kalenderdatum(op),
    reden: `Synthetisch ${d}`,
  });

  it('de laatste dag geldt, en elke eerdere blijft zichtbaar met waarom ze is vervangen', () => {
    expect(naVerbetering(dag('2027-02-24'), [])).toEqual({ ...dag('2027-02-24'), eerder: [] });
    const nu = naVerbetering(dag('2027-02-24'), [
      verbetering('2027-02-22', '2027-03-01'),
      verbetering('2027-02-23', '2027-03-02'),
    ]);
    const eerste = { bekendgemaaktOp: '2027-02-24', bezwaarTot: '2027-04-07', verbeterdOp: '2027-03-01' };
    const tweede = { bekendgemaaktOp: '2027-02-22', bezwaarTot: '2027-04-05', verbeterdOp: '2027-03-02' };
    expect(nu).toEqual({
      ...dag('2027-02-23'),
      eerder: [
        { ...eerste, reden: 'Synthetisch 2027-02-22' },
        { ...tweede, reden: 'Synthetisch 2027-02-23' },
      ],
    });
    // De inwoner krijgt de reden niet.
    expect(voorDeInwoner(nu)).toEqual({ ...dag('2027-02-23'), eerder: [eerste, tweede] });
  });

  it('vraagt een andere dag en een reden', () => {
    const fout = (d: string, reden: string) => verbeterfout(dag('2027-02-24'), kalenderdatum(d), reden);
    expect(fout('2027-02-24', 'Synthetisch')).toBe('verzenddag niet veranderd');
    expect(fout('2027-02-22', ' ')).toBe('geen reden');
    expect(fout('2027-02-22', 'x'.repeat(501))).toBe('reden te lang');
    expect(fout('2027-02-22', 'x'.repeat(500))).toBeNull();
  });

  it('voor het bewaren telt de laatste dag voor bezwaar van alle besluiten', () => {
    expect(laatsteBezwaardag([])).toBeNull();
    expect(laatsteBezwaardag([dag('2027-02-24'), dag('2027-02-22')])).toBe('2027-04-07');
    expect(laatsteBezwaardag([dag('2027-02-22'), dag('2027-02-24')])).toBe('2027-04-07');
  });
});
