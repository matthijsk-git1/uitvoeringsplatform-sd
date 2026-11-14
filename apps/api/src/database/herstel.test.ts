import { describe, expect, it } from 'vitest';
import {
  databaseBezet,
  HerstelGeweigerd,
  maakSqlKlaar,
  MigratieMislukt,
  verschilInSchema,
  zonderHaakjes,
} from './herstel.js';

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

describe('zonderHaakjes en verschilInSchema', () => {
  it('ziet een check uit een migratie en dezelfde check na een herstel als gelijk', () => {
    const uitMigratie = 'constraint k k_geldig CHECK (((a >= 3) AND (a <= 254)) AND (b ~~ x))';
    const naHerstel = 'constraint k k_geldig CHECK ((a >= 3) AND (a <= 254) AND (b ~~ x))';
    expect(zonderHaakjes(uitMigratie)).toBe(zonderHaakjes(naHerstel));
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
