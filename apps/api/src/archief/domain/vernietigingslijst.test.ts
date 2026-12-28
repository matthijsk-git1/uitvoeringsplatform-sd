import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type BewaringVanZaak, GEEN_CATEGORIE } from './bewaartermijn.js';
import { laatsteOordeel, plaatsOpDeLijst, toetsUitzondering, type Vernietigingsoordeel } from './vernietigingslijst.js';

// R-035 De vernietigingslijst en de controle (docs/context/archief/regels.md). De cases GC-180, GC-182, GC-183, GC-185,
// GC-226 en GC-252 (docs/context/archief/).

/** De zaak van Kees zoals in GC-180: de laatste wijziging op 15 februari 2027, de vroegste dag op 15 februari 2042. */
const M1: BewaringVanZaak = {
  categorie: { nummer: '8.1.1', omschrijving: 'Wmo-voorziening verstrekt' },
  grondslag: 'Wmo 2015 art. 5.3.4',
  bewaartermijnJaren: 15,
  laatsteWijziging: kalenderdatum('2027-02-15'),
  vroegsteDagVanVernietigen: kalenderdatum('2042-02-15'),
};

/** Tot en met wanneer de voorziening was toegekend: al jaren voorbij. */
const TOT = kalenderdatum('2028-02-29');

function oordeel(volgnummer: number, dag: string, anders: Partial<Vernietigingsoordeel> = {}): Vernietigingsoordeel {
  return {
    volgnummer,
    oordeel: 'akkoord',
    dag: kalenderdatum(dag),
    door: 'TL-1',
    laatsteWijziging: M1.laatsteWijziging,
    einddatum: null,
    ...anders,
  };
}
const uitzondering = (volgnummer: number, dag: string, einddatum: string) =>
  oordeel(volgnummer, dag, { oordeel: 'uitzondering', einddatum: kalenderdatum(einddatum) });

describe('R-035 de vernietigingslijst', () => {
  it('op de vroegste dag van vernietigen staat de zaak nog niet op de lijst (2042-02-15) (GC-180)', () => {
    expect(plaatsOpDeLijst(M1, TOT, [], kalenderdatum('2042-02-15'))).toEqual({
      opDeLijst: false,
      reden: 'termijn loopt nog',
    });
  });

  it('de dag erna staat ze erop, met de stand wacht op controle (2042-02-16) (GC-180)', () => {
    expect(plaatsOpDeLijst(M1, TOT, [], kalenderdatum('2042-02-16'))).toEqual({
      opDeLijst: true,
      stand: 'wacht op controle',
      akkoord: null,
    });
  });

  it('een toekenning die nog loopt, houdt de zaak van de lijst: tot en met de einddatum niet, de dag erna wel (GC-226)', () => {
    const tot = kalenderdatum('2047-06-30');
    const nietOpDeLijst = { opDeLijst: false, reden: 'toekenning loopt nog' };

    expect(plaatsOpDeLijst(M1, tot, [], kalenderdatum('2042-02-16'))).toEqual(nietOpDeLijst);
    expect(plaatsOpDeLijst(M1, tot, [oordeel(1, '2042-02-16')], kalenderdatum('2047-06-30'))).toEqual(nietOpDeLijst);
    expect(plaatsOpDeLijst(M1, tot, [], kalenderdatum('2047-07-01'))).toMatchObject({ opDeLijst: true });
  });

  it('een akkoord van tijdens de toekenning herleeft niet als ze voorbij is; een akkoord van daarna telt wel (GC-252)', () => {
    const tot = kalenderdatum('2047-06-30');
    const opDeDag = (dag: string, ...oordelen: Vernietigingsoordeel[]) =>
      plaatsOpDeLijst(M1, tot, oordelen, kalenderdatum(dag));
    const wacht = { opDeLijst: true, stand: 'wacht op controle', akkoord: null };

    expect(opDeDag('2047-07-01', oordeel(1, '2042-02-17'))).toEqual(wacht);
    expect(opDeDag('2047-07-01', oordeel(1, '2047-06-30'))).toEqual(wacht);
    expect(opDeDag('2047-07-01', oordeel(1, '2042-02-17'), oordeel(2, '2047-07-01'))).toMatchObject({
      stand: 'akkoord',
    });
  });

  it('loopt de bewaartermijn ook nog, dan is dat de reden', () => {
    expect(plaatsOpDeLijst(M1, kalenderdatum('2047-06-30'), [], kalenderdatum('2042-02-15'))).toEqual({
      opDeLijst: false,
      reden: 'termijn loopt nog',
    });
  });

  it('is de einddatum niet bekend, dan staat de zaak op de lijst: de teamleider oordeelt', () => {
    expect(plaatsOpDeLijst(M1, null, [], kalenderdatum('2042-02-16'))).toMatchObject({ opDeLijst: true });
  });

  it('een zaak zonder categorie komt nooit op de lijst (ST4)', () => {
    expect(plaatsOpDeLijst(GEEN_CATEGORIE, TOT, [], kalenderdatum('2099-01-01'))).toEqual({
      opDeLijst: false,
      reden: 'geen categorie',
    });
  });

  it('na een akkoord staat de zaak op de lijst met de stand akkoord, en wie het gaf', () => {
    const akkoord = oordeel(1, '2042-02-17');

    expect(plaatsOpDeLijst(M1, TOT, [akkoord], kalenderdatum('2042-02-17'))).toEqual({
      opDeLijst: true,
      stand: 'akkoord',
      akkoord,
    });
  });

  it('een uitgezonderde zaak staat tot en met de einddatum niet op de lijst (2043-02-16) (GC-183)', () => {
    const uitgezonderd = [uitzondering(1, '2042-02-17', '2043-02-16')];

    expect(plaatsOpDeLijst(M1, TOT, uitgezonderd, kalenderdatum('2042-02-17'))).toEqual({
      opDeLijst: false,
      reden: 'uitgezonderd',
    });
    expect(plaatsOpDeLijst(M1, TOT, uitgezonderd, kalenderdatum('2043-02-16'))).toEqual({
      opDeLijst: false,
      reden: 'uitgezonderd',
    });
  });

  it('de dag na de einddatum staat ze er weer, zonder akkoord (2043-02-17) (GC-183)', () => {
    expect(
      plaatsOpDeLijst(M1, TOT, [uitzondering(1, '2042-02-17', '2043-02-16')], kalenderdatum('2043-02-17')),
    ).toEqual({
      opDeLijst: true,
      stand: 'wacht op controle',
      akkoord: null,
    });
  });

  it('een akkoord van vóór de uitzondering komt na de einddatum niet terug: het laatste oordeel telt (GC-183)', () => {
    const oordelen = [oordeel(1, '2042-02-16'), uitzondering(2, '2042-02-17', '2043-02-16')];

    expect(plaatsOpDeLijst(M1, TOT, oordelen, kalenderdatum('2043-02-17'))).toMatchObject({
      stand: 'wacht op controle',
    });
  });

  it('een akkoord na een uitzondering heft haar op: het laatste oordeel telt, ook op dezelfde dag', () => {
    const oordelen = [uitzondering(1, '2042-02-17', '2043-02-16'), oordeel(2, '2042-02-17')];

    expect(plaatsOpDeLijst(M1, TOT, oordelen, kalenderdatum('2042-02-17'))).toMatchObject({ stand: 'akkoord' });
  });

  it('na een nieuwe vastlegging gaat de zaak van de lijst (laatste wijziging 2042-02-18, vroegste dag 2057-02-18) (GC-185)', () => {
    const veranderd: BewaringVanZaak = {
      ...M1,
      laatsteWijziging: kalenderdatum('2042-02-18'),
      vroegsteDagVanVernietigen: kalenderdatum('2057-02-18'),
    };

    expect(plaatsOpDeLijst(veranderd, TOT, [oordeel(1, '2042-02-17')], kalenderdatum('2042-02-19'))).toEqual({
      opDeLijst: false,
      reden: 'termijn loopt nog',
    });
  });

  it('komt de zaak later terug op de lijst, dan is het oude akkoord vervallen (GC-185)', () => {
    const veranderd: BewaringVanZaak = {
      ...M1,
      laatsteWijziging: kalenderdatum('2042-02-18'),
      vroegsteDagVanVernietigen: kalenderdatum('2057-02-18'),
    };

    expect(plaatsOpDeLijst(veranderd, TOT, [oordeel(1, '2042-02-17')], kalenderdatum('2057-02-19'))).toEqual({
      opDeLijst: true,
      stand: 'wacht op controle',
      akkoord: null,
    });
  });

  it('een oordeel van na de peildatum telt op die peildatum nog niet (ADR-0015)', () => {
    const oordelen = [oordeel(1, '2042-02-17'), uitzondering(2, '2042-02-20', '2043-02-16')];

    expect(laatsteOordeel(oordelen, kalenderdatum('2042-02-16'))).toBeNull();
    expect(laatsteOordeel(oordelen, kalenderdatum('2042-02-19'))?.volgnummer).toBe(1);
    expect(plaatsOpDeLijst(M1, TOT, oordelen, kalenderdatum('2042-02-19'))).toMatchObject({ stand: 'akkoord' });
    expect(plaatsOpDeLijst(M1, TOT, oordelen, kalenderdatum('2042-02-20'))).toMatchObject({ opDeLijst: false });
  });
});

describe('R-035 uitzonderen vraagt een reden en een einddatum in de toekomst', () => {
  const vandaag = kalenderdatum('2042-02-17');

  it('zonder reden, zonder einddatum en met de einddatum 2042-02-14 wordt het geweigerd (GC-182)', () => {
    expect(toetsUitzondering(undefined, kalenderdatum('2043-02-16'), vandaag)).toBe('reden ontbreekt');
    expect(toetsUitzondering('  ', kalenderdatum('2043-02-16'), vandaag)).toBe('reden ontbreekt');
    expect(toetsUitzondering('Synthetische reden', null, vandaag)).toBe('einddatum ontbreekt');
    expect(toetsUitzondering('Synthetische reden', kalenderdatum('2042-02-14'), vandaag)).toBe(
      'einddatum niet in de toekomst',
    );
  });

  it('vandaag is geen toekomst; morgen wel', () => {
    expect(toetsUitzondering('Synthetische reden', vandaag, vandaag)).toBe('einddatum niet in de toekomst');
    expect(toetsUitzondering('Synthetische reden', kalenderdatum('2042-02-18'), vandaag)).toBeNull();
  });

  it('een reden van meer dan 500 tekens wordt geweigerd', () => {
    expect(toetsUitzondering('x'.repeat(500), kalenderdatum('2043-02-16'), vandaag)).toBeNull();
    expect(toetsUitzondering('x'.repeat(501), kalenderdatum('2043-02-16'), vandaag)).toBe('reden te lang');
  });
});
