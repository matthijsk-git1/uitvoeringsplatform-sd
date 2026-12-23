import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../gemeente/gemeente.js';
import {
  databaseBezet,
  eisGrantsVanGemeente,
  magGetoond,
  HerstelGeweigerd,
  maakSqlKlaar,
  MigratieMislukt,
  platteGroepering,
  verschilInSchema,
} from './herstel.js';
import { BlokkadeNietTerug } from './herstel-toegang.js';

// Synthetische SQL, zoals pg_restore -f hem schrijft (ADR-0021, aanvulling 2026-11-14).
const kop = '--\n-- PostgreSQL database dump\n--\n';
const slot = '\n--\n-- PostgreSQL database dump complete\n--\n';
const insert = "INSERT INTO public.team VALUES ('T-1', 'Proefteam');";

describe('maakSqlKlaar', () => {
  it('laat SQL met inserts door en haalt \\restrict en \\unrestrict weg', () => {
    const klaar = maakSqlKlaar(`\\restrict abc123\n${kop}${insert}${slot}\\unrestrict abc123\n`);
    expect(klaar).toContain(insert);
    expect(klaar).not.toContain('restrict abc123');
  });

  it('weigert lege invoer en invoer zonder slot (een afgebroken back-up)', () => {
    expect(() => maakSqlKlaar('')).toThrow(HerstelGeweigerd);
    expect(() => maakSqlKlaar(`${kop}${insert}`)).toThrow(/niet compleet/);
  });

  it('weigert een back-up met COPY, met een melding die naar een nieuwe back-up wijst', () => {
    const copy = `${kop}COPY public.team (id, naam) FROM stdin;\nT-1\tProefteam\n\\.\n${slot}`;
    expect(() => maakSqlKlaar(copy)).toThrow(/COPY.*nieuwe back-up/);
  });

  it('weigert elk ander psql-commando', () => {
    expect(() => maakSqlKlaar(`${kop}\\! echo hallo\n${slot}`)).toThrow(/psql-commando/);
    expect(() => maakSqlKlaar(`${kop}\\connect beheer\n${slot}`)).toThrow(/psql-commando/);
  });
});

describe('eisGrantsVanGemeente (#281)', () => {
  const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp', 'vliet', 'heuvelstad']);
  const grants = (rol: string): string =>
    `${kop}GRANT SELECT,INSERT ON TABLE public.audit TO ${rol};\nGRANT USAGE ON SEQUENCE public.audit_id_seq TO ${rol};${slot}`;

  it('laat een back-up met grants aan de eigen rollen door', () => {
    expect(() => eisGrantsVanGemeente(grants('app_vlietdorp'), vlietdorp)).not.toThrow();
    expect(() => eisGrantsVanGemeente(grants('kennisgever_vlietdorp'), vlietdorp)).not.toThrow();
    expect(() => eisGrantsVanGemeente(`${kop}${insert}${slot}`, vlietdorp)).not.toThrow();
  });

  it('weigert een grant aan de rol van een andere gemeente, met die rol in de melding', () => {
    expect(() => eisGrantsVanGemeente(grants('app_heuvelstad'), vlietdorp)).toThrow(HerstelGeweigerd);
    expect(() => eisGrantsVanGemeente(grants('kennisgever_heuvelstad'), vlietdorp)).toThrow(
      /andere gemeente: een grant aan kennisgever_heuvelstad$/,
    );
    expect(() =>
      eisGrantsVanGemeente(`${kop}REVOKE ALL ON TABLE public.audit FROM app_heuvelstad;${slot}`, vlietdorp),
    ).toThrow(/andere gemeente/);
  });

  it('ziet een gemeente met een langere of kortere naam als een andere', () => {
    const vliet = parseGemeente('vliet', ['vlietdorp', 'vliet']);
    expect(() => eisGrantsVanGemeente(grants('app_vlietdorp'), vliet)).toThrow(/app_vlietdorp/);
    expect(() => eisGrantsVanGemeente(grants('app_vliet'), vlietdorp)).toThrow(/app_vliet$/);
    expect(() => eisGrantsVanGemeente(grants('"app_heuvelstad"'), vlietdorp)).toThrow(/app_heuvelstad/);
  });

  it('kijkt niet naar gegevens: een insert die een rol noemt is geen grant', () => {
    const data = `${kop}INSERT INTO public.audit VALUES (1, 'GRANT ALL TO app_heuvelstad;');${slot}`;
    expect(() => eisGrantsVanGemeente(data, vlietdorp)).not.toThrow();
  });
});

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
