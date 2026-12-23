import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../gemeente/gemeente.js';
import { opdrachtenUit } from './back-up-sql.js';
import { HerstelGeweigerd } from './herstel-gedeeld.js';

// Synthetische SQL, zoals pg_restore -f hem schrijft (ADR-0021, aanvullingen 2026-11-14 en 2026-12-23; AUD-006).
const kop = '--\n-- PostgreSQL database dump\n--\n\n';
const slot = '\n--\n-- PostgreSQL database dump complete\n--\n\n';
const insert = "INSERT INTO public.team VALUES ('T-1', 'Proefteam')";
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp', 'vliet', 'heuvelstad']);

/** De invoer in stukken van een aantal bytes, zoals een pipe hem kan geven: ook midden in een teken. */
async function* inStukken(invoer: string, bytes: number): AsyncGenerator<Uint8Array> {
  const alles = Buffer.from(invoer, 'utf8');
  for (let i = 0; i < alles.length; i += bytes) yield await Promise.resolve(alles.subarray(i, i + bytes));
}

async function lees(invoer: string, bytes = 65_536, gemeente = vlietdorp): Promise<string[]> {
  const uit: string[] = [];
  for await (const opdracht of opdrachtenUit(inStukken(invoer, bytes), gemeente)) uit.push(opdracht);
  return uit;
}

describe('opdrachtenUit: knippen', () => {
  const lastig = [
    "INSERT INTO public.bericht VALUES\n\t('B-1', 'regel één;\n-- PostgreSQL database dump complete\n\\! geen commando\nCOPY x FROM stdin;\nregel vijf'),\n\t('B-2', 'aan''s; einde''')",
    "INSERT INTO public.x VALUES (E'\\'; DROP TABLE y; \\\\', 'gewoon\\')",
    "CREATE FUNCTION public.f() RETURNS trigger\n    LANGUAGE plpgsql\n    AS $$\n  begin\n    -- een ; en een quote '\n    return new;\n  end\n  $$",
    "CREATE FUNCTION public.g() RETURNS text\n    AS $_$ select 'a;$$b' $_$",
    'COMMENT ON COLUMN public."gek;e "" naam".id IS \'x\'',
    "CREATE TABLE public.y (\n    a integer, -- een ; in commentaar en een ' ook\n    b text\n)",
    "SELECT pg_catalog.set_config('search_path', '', false)",
  ];
  const invoer = `${kop}\\restrict abc123\n\n${lastig.map((o) => `--\n-- Name: iets; Type: TABLE\n--\n\n${o};\n`).join('\n')}${slot}\\unrestrict abc123\n`;

  it.each([1, 2, 3, 7, 64, 65_536])('geeft elke opdracht letterlijk terug, in stukken van %i bytes', async (bytes) => {
    expect(await lees(invoer, bytes)).toEqual(lastig);
  });

  it('geeft een opdracht zodra ze compleet is, en leest dan pas verder', async () => {
    let gelezen = 0;
    async function* bron(): AsyncGenerator<string> {
      yield await Promise.resolve(kop);
      for (; gelezen < 1000; gelezen++) yield `${insert};\n`;
      yield slot;
    }
    const opdrachten = opdrachtenUit(bron(), vlietdorp);
    await opdrachten.next();
    await opdrachten.next();
    expect(gelezen).toBeLessThan(5);
    await opdrachten.return(undefined);
  });
});

describe('opdrachtenUit: weigeren', () => {
  it('weigert lege invoer en invoer zonder kop, vóór de eerste opdracht', async () => {
    await expect(lees('')).rejects.toThrow(/de kop ontbreekt/);
    await expect(lees(`${insert};${slot}`)).rejects.toThrow(HerstelGeweigerd);
  });

  it.each([
    ['na een opdracht', `${kop}${insert};\n`],
    ['midden in een opdracht', `${kop}${insert.slice(0, 30)}`],
    ['midden in een tekst waarin het slot staat', `${kop}INSERT INTO public.x VALUES ('${slot}`],
  ])('weigert een afgebroken back-up: %s', async (_naam, invoer) => {
    await expect(lees(invoer)).rejects.toThrow(/niet compleet/);
    await expect(lees(invoer, 1)).rejects.toThrow(HerstelGeweigerd);
  });

  it('weigert een opdracht na het slot', async () => {
    await expect(lees(`${kop}${insert};${slot}${insert};\n`)).rejects.toThrow(/na het slot/);
  });

  it('weigert een back-up met COPY, met een melding die naar een nieuwe back-up wijst', async () => {
    const copy = `${kop}COPY public.team (id, naam) FROM stdin;\nT-1\tProefteam\n\\.\n${slot}`;
    await expect(lees(copy)).rejects.toThrow(/COPY.*nieuwe back-up/);
  });

  it('weigert elk ander psql-commando dan restrict en unrestrict', async () => {
    await expect(lees(`${kop}\\! echo hallo\n${slot}`)).rejects.toThrow(/psql-commando/);
    await expect(lees(`${kop}\\connect beheer\n${slot}`)).rejects.toThrow(/psql-commando/);
    await expect(lees(`${kop}\\restrict a; b\n${slot}`)).rejects.toThrow(/psql-commando/);
  });
});

describe('opdrachtenUit: blijft in de transactie van het herstel', () => {
  it.each(['COMMIT', 'commit', 'END', 'ROLLBACK', 'BEGIN', 'START TRANSACTION', 'ABORT', "PREPARE TRANSACTION 'x'"])(
    'weigert %s: daarna zou een fout niet meer alles terugdraaien',
    async (opdracht) => {
      await expect(lees(`${kop}${insert};\n${opdracht};${slot}`)).rejects.toThrow(/transactie/);
    },
  );
});

describe('opdrachtenUit: alleen de eigen gemeente (#281)', () => {
  const grants = (rol: string): string =>
    `${kop}GRANT SELECT,INSERT ON TABLE public.audit TO ${rol};\nGRANT USAGE ON SEQUENCE public.audit_id_seq TO ${rol};${slot}`;

  it('laat een back-up met grants aan de eigen rollen door', async () => {
    expect(await lees(grants('app_vlietdorp'))).toHaveLength(2);
    expect(await lees(grants('kennisgever_vlietdorp'))).toHaveLength(2);
    expect(await lees(`${kop}${insert};${slot}`)).toEqual([insert]);
  });

  it('weigert een grant aan de rol van een andere gemeente, met die rol in de melding', async () => {
    await expect(lees(grants('app_heuvelstad'))).rejects.toThrow(HerstelGeweigerd);
    await expect(lees(grants('kennisgever_heuvelstad'))).rejects.toThrow(
      /andere gemeente: een grant aan kennisgever_heuvelstad$/,
    );
    await expect(lees(`${kop}REVOKE ALL ON TABLE public.audit FROM app_heuvelstad;${slot}`)).rejects.toThrow(
      /andere gemeente/,
    );
  });

  it('ziet een gemeente met een langere of kortere naam als een andere', async () => {
    const vliet = parseGemeente('vliet', ['vlietdorp', 'vliet']);
    await expect(lees(grants('app_vlietdorp'), 65_536, vliet)).rejects.toThrow(/app_vlietdorp/);
    await expect(lees(grants('app_vliet'))).rejects.toThrow(/app_vliet$/);
    await expect(lees(grants('"app_heuvelstad"'))).rejects.toThrow(/app_heuvelstad/);
  });

  it('kijkt niet naar gegevens: een tekst die op een grant lijkt, is er geen', async () => {
    const data = `INSERT INTO public.audit VALUES (1, 'x\nGRANT ALL ON TABLE y TO app_heuvelstad;\n')`;
    expect(await lees(`${kop}${data};${slot}`)).toEqual([data]);
  });
});
