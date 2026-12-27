import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Aantal, aansluitingVan, type Betaalverloop } from './aansluiting.js';
import type { Systeemstand } from './betaling.js';
import { centen } from './centen.js';

// R-069 De aansluiting per dag en per maand (docs/context/inkomen/regels.md; F4). Synthetische bedragen.

const MAART = kalenderdatum('2027-03-01');
const op = (dag: string, tijd = '10:00') => `${dag}T${tijd}:00.000Z`;
const betaling = (bedrag: number, anders: Partial<Betaalverloop> = {}): Betaalverloop => ({
  bedrag: centen(bedrag),
  vrijgegevenOp: null,
  pogingen: 0,
  antwoorden: [],
  betaaldOp: null,
  ...anders,
});
const na = (vrijgegevenOp: string, ...antwoorden: [Systeemstand, string][]): Partial<Betaalverloop> => ({
  vrijgegevenOp,
  pogingen: 1,
  antwoorden: antwoorden.map(([stand, ontvangenOp]) => ({ stand, ontvangenOp })),
});
const n = (aantal: number, totaal: number): Aantal => ({ aantal, totaal: centen(totaal) });
const NIETS = n(0, 0);

describe('de aansluiting', () => {
  it('telt per dag en over de maand wat er is vrijgegeven, aangenomen, uitgevoerd en teruggeboekt', () => {
    const { dagen, totaal, verschil } = aansluitingVan(MAART, [
      betaling(19_600, na(op('2027-03-02'), ['aangenomen', op('2027-03-02')], ['uitgevoerd', op('2027-03-03')])),
      betaling(
        4_996,
        na(
          op('2027-03-02'),
          ['aangenomen', op('2027-03-02')],
          ['uitgevoerd', op('2027-03-03')],
          ['teruggeboekt', op('2027-03-05')],
        ),
      ),
    ]);
    expect(dagen).toEqual([
      {
        dag: '2027-03-02',
        vrijgegeven: n(2, 24_596),
        aangenomen: n(2, 24_596),
        uitgevoerd: NIETS,
        teruggeboekt: NIETS,
      },
      { dag: '2027-03-03', vrijgegeven: NIETS, aangenomen: NIETS, uitgevoerd: n(2, 24_596), teruggeboekt: NIETS },
      { dag: '2027-03-05', vrijgegeven: NIETS, aangenomen: NIETS, uitgevoerd: NIETS, teruggeboekt: n(1, 4_996) },
    ]);
    expect(totaal).toEqual({
      vrijgegeven: n(2, 24_596),
      aangenomen: n(2, 24_596),
      uitgevoerd: n(2, 24_596),
      teruggeboekt: n(1, 4_996),
    });
    expect(verschil).toEqual([{ stand: 'teruggeboekt', ...n(1, 4_996) }]);
  });

  it('zegt per stand waar het verschil zit tussen vrijgegeven en uitgevoerd', () => {
    const { totaal, verschil } = aansluitingVan(MAART, [
      betaling(100, { vrijgegevenOp: op('2027-03-31') }),
      betaling(200, na(op('2027-03-31'))),
      betaling(300, na(op('2027-03-31'), ['aangenomen', op('2027-03-31')])),
      betaling(400, na(op('2027-03-31'), ['geweigerd', op('2027-03-31')])),
      betaling(500, {
        ...na(op('2027-03-30'), ['geweigerd', op('2027-03-31')]),
        betaaldOp: kalenderdatum('2027-04-02'),
      }),
      betaling(600, na(op('2027-03-31'), ['uitgevoerd', op('2027-04-01')])),
      betaling(700),
    ]);
    expect(totaal.vrijgegeven).toEqual(n(6, 2_100));
    expect(totaal.uitgevoerd).toEqual(NIETS);
    expect(verschil).toEqual([
      { stand: 'vrijgegeven', ...n(1, 100) },
      { stand: 'onbekend', ...n(1, 200) },
      { stand: 'aangenomen', ...n(1, 300) },
      { stand: 'geweigerd', ...n(1, 400) },
      { stand: 'buiten het systeem betaald', ...n(1, 500) },
    ]);
  });

  it('een dag is een Nederlandse dag, en wat buiten de maand valt telt niet mee', () => {
    const verlopen = [
      betaling(100, na(op('2027-02-28', '23:30'), ['uitgevoerd', op('2027-03-31', '22:30')])),
      betaling(200, na(op('2027-02-28', '22:30'), ['uitgevoerd', op('2027-03-31', '21:30')])),
    ];
    expect(aansluitingVan(MAART, verlopen).dagen).toMatchObject([
      { dag: '2027-03-01', vrijgegeven: n(1, 100), uitgevoerd: NIETS },
      { dag: '2027-03-31', vrijgegeven: NIETS, uitgevoerd: n(1, 200) },
    ]);
  });

  it('buiten het systeem betaald staat apart, op de dag die de administrateur vastlegde', () => {
    const buitenom = {
      ...na(op('2027-02-10'), ['geweigerd', op('2027-02-11')]),
      betaaldOp: kalenderdatum('2027-03-01'),
    };
    expect(aansluitingVan(MAART, [betaling(4_996, buitenom)])).toEqual({
      dagen: [],
      totaal: { vrijgegeven: NIETS, aangenomen: NIETS, uitgevoerd: NIETS, teruggeboekt: NIETS },
      verschil: [],
      buitenHetSysteem: n(1, 4_996),
    });
  });
});
