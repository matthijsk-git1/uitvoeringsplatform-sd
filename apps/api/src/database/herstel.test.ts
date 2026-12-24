import { describe, expect, it } from 'vitest';
import {
  databaseBezet,
  magGetoond,
  HerstelGeweigerd,
  MigratieMislukt,
  platteGroepering,
  verschilInSchema,
} from './herstel.js';
import { BlokkadeNietTerug } from './herstel-toegang.js';

describe('magGetoond (KG9, besluit B8)', () => {
  it('toont een intern persoons-ID, maar niets dat op een BSN lijkt of tekens buiten een ID heeft', () => {
    expect(magGetoond('P-1')).toBe(true);
    expect(magGetoond('herstel.proef_P')).toBe(true);
    expect(magGetoond('999990019')).toBe(false);
    expect(magGetoond('P 1')).toBe(false);
    expect(magGetoond('')).toBe(false);
  });
});

describe('BlokkadeNietTerug (AUD-005)', () => {
  it('noemt de aanvragen en de bevestiging, maar niets dat op een BSN lijkt', () => {
    const fout = new BlokkadeNietTerug(['JA-8', '999990019']);
    expect(fout).toBeInstanceOf(HerstelGeweigerd);
    expect(fout.message).toContain('JA-8, (ID niet getoond)');
    expect(fout.message).toContain('--blokkade-vervalt=<aanvraag>');
    expect(fout.message).not.toContain('999990019');
  });
});

describe('platteGroepering en verschilInSchema', () => {
  it('ziet een check uit een migratie en dezelfde check na een herstel als gelijk', () => {
    const uitMigratie = 'constraint k k_geldig CHECK (((a >= 3) AND (a <= 254)) AND (b ~~ x))';
    const naHerstel = 'constraint k k_geldig CHECK ((a >= 3) AND (a <= 254) AND (b ~~ x))';
    expect(platteGroepering(uitMigratie)).toBe(platteGroepering(naHerstel));
  });

  it('slaat geneste AND met dezelfde operator plat', () => {
    expect(platteGroepering('((a AND b) AND c)')).toBe('(a AND b AND c)');
    expect(platteGroepering('((a AND b) AND c)')).toBe(platteGroepering('(a AND b AND c)'));
    expect(platteGroepering('(((a OR b) OR c) OR d)')).toBe('(a OR b OR c OR d)');
  });

  it('ziet een andere groepering van AND en OR als verschil', () => {
    expect(platteGroepering('((a OR b) AND c)')).not.toBe(platteGroepering('(a OR (b AND c))'));
    expect(platteGroepering('((a OR b) AND c)')).toBe('((a OR b) AND c)');
    expect(platteGroepering('CHECK ((a OR b) AND c)')).not.toBe(platteGroepering('CHECK (a OR (b AND c))'));
  });

  it('ziet een andere varchar(n) als verschil', () => {
    const kort = 'kolom persoon 0002 adres character varying(254) false  n ';
    const lang = 'kolom persoon 0002 adres character varying(255) false  n ';
    expect(platteGroepering(kort)).toBe(kort);
    expect(platteGroepering(kort)).not.toBe(platteGroepering(lang));
  });

  it('laat tekst tussen quotes ongemoeid, ook met haakjes en AND', () => {
    const regel = "constraint k k_tekst CHECK (((t <> '((x AND y) AND z)'::text) AND (u <> 'a)')) AND (\"k(\" <> ''))";
    expect(platteGroepering(regel)).toBe(
      "constraint k k_tekst CHECK ((t <> '((x AND y) AND z)'::text) AND (u <> 'a)') AND (\"k(\" <> ''))",
    );
    expect(platteGroepering("d DEFAULT '(a)'::text")).toBe("d DEFAULT '(a)'::text");
  });

  it('laat een regel met haakjes die niet kloppen letterlijk staan', () => {
    expect(platteGroepering('((a AND b) AND c')).toBe('((a AND b) AND c');
    expect(platteGroepering("x 'open")).toBe("x 'open");
  });

  it('noemt wat weg is en wat erbij is, hoogstens drie, ingekort', () => {
    const lang = `kolom audit 0010 extra text ${'x'.repeat(300)}`;
    const verschil = verschilInSchema(['relatie audit r', 'relatie team r'], ['relatie audit r', lang, 'a', 'b']);
    expect(verschil).toHaveLength(3);
    expect(verschil[0]).toBe('weg: relatie team r');
    expect(verschil[1]?.startsWith('erbij: kolom audit 0010 extra')).toBe(true);
    expect(verschil[1]?.endsWith('...')).toBe(true);
    expect(verschilInSchema(['a', 'b'], ['b', 'a'])).toEqual([]);
  });
});

describe('databaseBezet', () => {
  it('herkent 55P03 (lock_timeout), ook als oorzaak van een migratie die faalde', () => {
    const bezet = Object.assign(new Error('lock'), { code: '55P03' });
    expect(databaseBezet(bezet)).toBe(true);
    expect(databaseBezet(new MigratieMislukt('0019-actortype-inlog', bezet))).toBe(true);
    expect(databaseBezet(Object.assign(new Error('anders'), { code: '23505' }))).toBe(false);
    expect(databaseBezet(new HerstelGeweigerd('x'))).toBe(false);
  });
});
