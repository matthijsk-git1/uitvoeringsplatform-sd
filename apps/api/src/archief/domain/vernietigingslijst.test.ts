import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../wmo-melding/domain/kalenderdatum.js';
import { type BewaringVanZaak, GEEN_CATEGORIE } from './bewaartermijn.js';
import { laatsteOordeel, plaatsOpDeLijst, toetsUitzondering, type Vernietigingsoordeel } from './vernietigingslijst.js';

// R-035 De vernietigingslijst en de controle (docs/context/archief/regels.md). De cases zijn concepten in
// docs/context/archief/wacht-op-plan/ (V-V1, V-V3, V-V4, V-V6); ze krijgen een GC-nummer als Matthijs ze goedkeurt.

/** De zaak van Kees zoals in V-V1: de laatste wijziging op 15 februari 2027, de vroegste dag op 15 februari 2042. */
const M1: BewaringVanZaak = {
  categorie: { nummer: '8.1.1', omschrijving: 'Wmo-voorziening verstrekt' },
  grondslag: 'Wmo 2015 art. 5.3.4',
  bewaartermijnJaren: 15,
  laatsteWijziging: kalenderdatum('2027-02-15'),
  vroegsteDagVanVernietigen: kalenderdatum('2042-02-15'),
};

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
  it('V-V1: op de vroegste dag van vernietigen staat de zaak nog niet op de lijst (2042-02-15)', () => {
    expect(plaatsOpDeLijst(M1, [], kalenderdatum('2042-02-15'))).toEqual({
      opDeLijst: false,
      reden: 'termijn loopt nog',
    });
  });

  it('V-V1: de dag erna staat ze erop, met de stand wacht op controle (2042-02-16)', () => {
    expect(plaatsOpDeLijst(M1, [], kalenderdatum('2042-02-16'))).toEqual({
      opDeLijst: true,
      stand: 'wacht op controle',
      akkoord: null,
    });
  });

  it('een zaak zonder categorie komt nooit op de lijst (ST4)', () => {
    expect(plaatsOpDeLijst(GEEN_CATEGORIE, [], kalenderdatum('2099-01-01'))).toEqual({
      opDeLijst: false,
      reden: 'geen categorie',
    });
  });

  it('na een akkoord staat de zaak op de lijst met de stand akkoord, en wie het gaf', () => {
    const akkoord = oordeel(1, '2042-02-17');

    expect(plaatsOpDeLijst(M1, [akkoord], kalenderdatum('2042-02-17'))).toEqual({
      opDeLijst: true,
      stand: 'akkoord',
      akkoord,
    });
  });

  it('V-V4: een uitgezonderde zaak staat tot en met de einddatum niet op de lijst (2043-02-16)', () => {
    const uitgezonderd = [uitzondering(1, '2042-02-17', '2043-02-16')];

    expect(plaatsOpDeLijst(M1, uitgezonderd, kalenderdatum('2042-02-17'))).toEqual({
      opDeLijst: false,
      reden: 'uitgezonderd',
    });
    expect(plaatsOpDeLijst(M1, uitgezonderd, kalenderdatum('2043-02-16'))).toEqual({
      opDeLijst: false,
      reden: 'uitgezonderd',
    });
  });

  it('V-V4: de dag na de einddatum staat ze er weer, zonder akkoord (2043-02-17)', () => {
    expect(plaatsOpDeLijst(M1, [uitzondering(1, '2042-02-17', '2043-02-16')], kalenderdatum('2043-02-17'))).toEqual({
      opDeLijst: true,
      stand: 'wacht op controle',
      akkoord: null,
    });
  });

  it('V-V4: een akkoord van vóór de uitzondering komt na de einddatum niet terug: het laatste oordeel telt', () => {
    const oordelen = [oordeel(1, '2042-02-16'), uitzondering(2, '2042-02-17', '2043-02-16')];

    expect(plaatsOpDeLijst(M1, oordelen, kalenderdatum('2043-02-17'))).toMatchObject({ stand: 'wacht op controle' });
  });

  it('een akkoord na een uitzondering heft haar op: het laatste oordeel telt, ook op dezelfde dag', () => {
    const oordelen = [uitzondering(1, '2042-02-17', '2043-02-16'), oordeel(2, '2042-02-17')];

    expect(plaatsOpDeLijst(M1, oordelen, kalenderdatum('2042-02-17'))).toMatchObject({ stand: 'akkoord' });
  });

  it('V-V6: na een nieuwe vastlegging gaat de zaak van de lijst (laatste wijziging 2042-02-18, vroegste dag 2057-02-18)', () => {
    const veranderd: BewaringVanZaak = {
      ...M1,
      laatsteWijziging: kalenderdatum('2042-02-18'),
      vroegsteDagVanVernietigen: kalenderdatum('2057-02-18'),
    };

    expect(plaatsOpDeLijst(veranderd, [oordeel(1, '2042-02-17')], kalenderdatum('2042-02-19'))).toEqual({
      opDeLijst: false,
      reden: 'termijn loopt nog',
    });
  });

  it('V-V6: komt de zaak later terug op de lijst, dan is het oude akkoord vervallen', () => {
    const veranderd: BewaringVanZaak = {
      ...M1,
      laatsteWijziging: kalenderdatum('2042-02-18'),
      vroegsteDagVanVernietigen: kalenderdatum('2057-02-18'),
    };

    expect(plaatsOpDeLijst(veranderd, [oordeel(1, '2042-02-17')], kalenderdatum('2057-02-19'))).toEqual({
      opDeLijst: true,
      stand: 'wacht op controle',
      akkoord: null,
    });
  });

  it('een oordeel van na de peildatum telt op die peildatum nog niet (ADR-0015)', () => {
    const oordelen = [oordeel(1, '2042-02-17'), uitzondering(2, '2042-02-20', '2043-02-16')];

    expect(laatsteOordeel(oordelen, kalenderdatum('2042-02-16'))).toBeNull();
    expect(laatsteOordeel(oordelen, kalenderdatum('2042-02-19'))?.volgnummer).toBe(1);
    expect(plaatsOpDeLijst(M1, oordelen, kalenderdatum('2042-02-19'))).toMatchObject({ stand: 'akkoord' });
    expect(plaatsOpDeLijst(M1, oordelen, kalenderdatum('2042-02-20'))).toMatchObject({ opDeLijst: false });
  });
});

describe('R-035 uitzonderen vraagt een reden en een einddatum in de toekomst', () => {
  const vandaag = kalenderdatum('2042-02-17');

  it('V-V3: zonder reden, zonder einddatum en met de einddatum 2042-02-14 wordt het geweigerd', () => {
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
