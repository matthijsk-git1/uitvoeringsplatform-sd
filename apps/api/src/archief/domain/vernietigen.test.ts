import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type BewaringVanZaak, GEEN_CATEGORIE } from './bewaartermijn.js';
import { besluitOverVernietigen, HANDELING_BIJ_WEIGERING, VERKLARING_VELDEN, verklaringVoor } from './vernietigen.js';
import type { Vernietigingsoordeel } from './vernietigingslijst.js';

// R-036 Vernietigen en de verklaring (docs/context/archief/regels.md). De cases GC-184, GC-185 en GC-186
// (docs/context/archief/).

/** De zaak van Kees zoals in GC-184: de laatste wijziging op 15 februari 2027, de vroegste dag op 15 februari 2042. */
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

const VANDAAG = kalenderdatum('2042-02-18');

describe('R-036 vernietigen: alleen met een akkoord dat nog geldt', () => {
  it('op de lijst met akkoord wordt de zaak vernietigd (2042-02-18) (GC-186)', () => {
    const akkoord = oordeel(1, '2042-02-17');

    expect(besluitOverVernietigen(M1, TOT, [akkoord], VANDAAG)).toEqual({
      besluit: 'vernietigen',
      bewaring: M1,
      akkoord,
    });
  });

  it('op de lijst zonder oordeel weigert het commando met `geen akkoord` (2042-02-18) (GC-184)', () => {
    expect(besluitOverVernietigen(M1, TOT, [], VANDAAG)).toEqual({ besluit: 'weigeren', reden: 'geen akkoord' });
  });

  it('een akkoord dat na vandaag valt, telt nog niet: `geen akkoord`', () => {
    expect(besluitOverVernietigen(M1, TOT, [oordeel(1, '2042-02-19')], VANDAAG)).toEqual({
      besluit: 'weigeren',
      reden: 'geen akkoord',
    });
  });

  it('een akkoord voor een eerdere stand van de zaak is vervallen: `geen akkoord` zolang ze op de lijst staat', () => {
    const oud = oordeel(1, '2042-02-17', { laatsteWijziging: kalenderdatum('2027-02-01') });

    expect(besluitOverVernietigen(M1, TOT, [oud], VANDAAG)).toEqual({ besluit: 'weigeren', reden: 'geen akkoord' });
  });

  it('na een nieuwe vastlegging loopt de termijn weer; met een akkoord van daarvoor `niet aan de beurt` (GC-185)', () => {
    const veranderd: BewaringVanZaak = {
      ...M1,
      laatsteWijziging: kalenderdatum('2042-02-17'),
      vroegsteDagVanVernietigen: kalenderdatum('2057-02-17'),
    };

    expect(besluitOverVernietigen(veranderd, TOT, [oordeel(1, '2042-02-16')], VANDAAG)).toEqual({
      besluit: 'weigeren',
      reden: 'niet aan de beurt',
    });
  });

  it('op de vroegste dag zelf is de zaak niet aan de beurt, ook niet met een akkoord (2042-02-15)', () => {
    expect(besluitOverVernietigen(M1, TOT, [oordeel(1, '2042-02-14')], kalenderdatum('2042-02-15'))).toEqual({
      besluit: 'weigeren',
      reden: 'niet aan de beurt',
    });
  });

  it('een zaak zonder categorie met een akkoord: `niet aan de beurt`', () => {
    expect(besluitOverVernietigen(GEEN_CATEGORIE, TOT, [oordeel(1, '2042-02-17')], VANDAAG)).toEqual({
      besluit: 'weigeren',
      reden: 'niet aan de beurt',
    });
  });

  it('een akkoord terwijl de toekenning nog loopt: `toekenning loopt nog`; zonder akkoord overslaan (GC-226)', () => {
    const tot = kalenderdatum('2047-06-30');

    expect(besluitOverVernietigen(M1, tot, [oordeel(1, '2042-02-17')], VANDAAG)).toEqual({
      besluit: 'weigeren',
      reden: 'toekenning loopt nog',
    });
    expect(besluitOverVernietigen(M1, tot, [], VANDAAG)).toEqual({ besluit: 'overslaan' });
  });

  it('niet op de lijst en geen akkoord: het commando slaat de zaak over, zonder weigering', () => {
    expect(besluitOverVernietigen(M1, TOT, [], kalenderdatum('2030-01-01'))).toEqual({ besluit: 'overslaan' });
    expect(besluitOverVernietigen(GEEN_CATEGORIE, TOT, [], VANDAAG)).toEqual({ besluit: 'overslaan' });
  });

  it('uitgezonderd na een akkoord: de uitzondering is het laatste oordeel, dus overslaan', () => {
    const oordelen = [
      oordeel(1, '2042-02-16'),
      oordeel(2, '2042-02-17', { oordeel: 'uitzondering', einddatum: kalenderdatum('2043-02-17') }),
    ];

    expect(besluitOverVernietigen(M1, TOT, oordelen, VANDAAG)).toEqual({ besluit: 'overslaan' });
  });

  it('na de einddatum van de uitzondering staat de zaak weer op de lijst, zonder akkoord: `geen akkoord`', () => {
    const oordelen = [
      oordeel(1, '2042-02-16'),
      oordeel(2, '2042-02-17', { oordeel: 'uitzondering', einddatum: kalenderdatum('2043-02-17') }),
    ];

    expect(besluitOverVernietigen(M1, TOT, oordelen, kalenderdatum('2043-02-18'))).toEqual({
      besluit: 'weigeren',
      reden: 'geen akkoord',
    });
  });

  it('een weigering heeft in de audit de handeling `vernietigen geweigerd`', () => {
    expect(HANDELING_BIJ_WEIGERING).toBe('vernietigen geweigerd');
  });
});

describe('R-036 de verklaring van vernietiging', () => {
  const verklaring = verklaringVoor({
    zaak: 'M-1',
    domein: 'wmo',
    bewaring: M1,
    akkoordDoor: 'TL-1',
    akkoordOp: '2042-02-17T09:00:00.000Z',
    vernietigdOp: '2042-02-18T10:00:00.000Z',
    systeem: 'uitvoeringsplatform sociaal domein',
    versie: '0039-vernietiger',
    aantalDocumenten: 1,
  });

  it('noemt de categorie, de grondslag, de laatste wijziging, de vroegste dag, het akkoord en het aantal (GC-186)', () => {
    expect(verklaring).toEqual({
      zaak: 'M-1',
      domein: 'wmo',
      categorie: '8.1.1',
      omschrijving: 'Wmo-voorziening verstrekt',
      bewaartermijnJaren: 15,
      bewaartermijnWeken: null,
      grondslag: 'Wmo 2015 art. 5.3.4',
      laatsteWijziging: '2027-02-15',
      vroegsteDag: '2042-02-15',
      aanleiding: 'termijn verstreken',
      akkoordDoor: 'TL-1',
      akkoordOp: '2042-02-17T09:00:00.000Z',
      vernietigdOp: '2042-02-18T10:00:00.000Z',
      systeem: 'uitvoeringsplatform sociaal domein',
      versie: '0039-vernietiger',
      wijze: 'verwijderd uit de database en de objectopslag, met alle versies',
      aantalDocumenten: 1,
    });
  });

  it('heeft alleen de vaste velden: geen naam, geen BSN, geen adres en geen tekst uit de zaak (GC-186)', () => {
    expect(Object.keys(verklaring).sort()).toEqual([...VERKLARING_VELDEN].sort());
    expect(VERKLARING_VELDEN).toHaveLength(17);
  });
});
