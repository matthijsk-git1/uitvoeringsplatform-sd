import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0133 from './migraties/0133-aanvulling-en-niet-behandelen.js';
import type { Schema } from './schema.js';
import { haalLatereBerichtenWeg } from '../testhulp/latere-berichten.testhulp.js';

// Migratie 0133 (R-090 in docs/context/wmo-aanvraag/regels.md; ADR-0055): de vraag om aanvulling, wat er binnenkwam, de nieuwe soort bericht en de
// uitkomst `niet behandelen`: wat de database zelf afdwingt en wat elke rol mag. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Met de aanvraag `A-0133` van de cliënt `P-0133`. */
async function inTransactie(werk: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await sql`insert into melding (id, meldingsdatum, status, team)
        values ('M-0133', '2027-01-11', 'in behandeling', 'standaard')`.execute(trx);
      await sql`insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op)
        values ('A-0133', 'M-0133', 'begeleiding', '2027-02-08', 'portaal', '2027-02-08T09:15:00Z')`.execute(trx);
      await sql`with h as (insert into herkomst (soort) values ('invoer') returning id)
        insert into persoon (id, gegevens_herkomst) select 'P-0133', id from h`.execute(trx);
      await werk(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

/** De fout van een opdracht, binnen een savepoint; leeg als het lukt. */
async function foutVan(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const fout = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return fout;
}

const TIJDSTIP = '2027-02-10T09:00:00Z';
const VAN = { aanvraag: 'A-0133', actor: 'C-15', tijdstip: TIJDSTIP };
const vraag = (trx: Transaction<Schema>, anders: object = {}) =>
  trx
    .insertInto('aanvulverzoek')
    .values({
      ...VAN,
      stukken: ['Synthetische offerte'],
      gevraagd_op: '2027-02-10',
      uiterlijk: '2027-02-24',
      kanaal: 'portaal',
      ...anders,
    })
    .execute();
const ontvangst = (trx: Transaction<Schema>, anders: object = {}) =>
  trx
    .insertInto('aanvulontvangst')
    .values({ ...VAN, stuk: 1, ontvangen_op: '2027-02-10', weg: 'telefoon', ...anders })
    .execute();
const bericht = (trx: Transaction<Schema>, soort: string, tot: string | null, melding: string | null = 'M-0133') =>
  sql`insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op, reactie_tot)
    values ('B-0133', 'P-0133', ${melding}, ${soort}, ${JSON.stringify({ uiterlijk: tot })}, ${TIJDSTIP}, ${tot})`.execute(
    trx,
  );
const concept = (trx: Transaction<Schema>, anders: object = {}) =>
  trx
    .insertInto('conceptbeschikking')
    .values({
      aanvraag: 'A-0133',
      volgnummer: 1,
      uitkomst: 'niet behandelen',
      motivering: 'Synthetische motivering',
      opgeslagen_door: 'C-15',
      opgeslagen_op: TIJDSTIP,
      ...anders,
    })
    .execute();
const beschikking = async (trx: Transaction<Schema>, uitkomst: string, inhoud: object): Promise<unknown> => {
  await sql`insert into aanbieding (aanvraag, volgnummer, verslagversie, aangeboden_door, aangeboden_op)
    values ('A-0133', 1, 0, 'C-15', ${TIJDSTIP})`.execute(trx);
  return trx
    .insertInto('beschikking')
    .values({
      aanvraag: 'A-0133',
      volgnummer: 1,
      uitkomst,
      inhoud: JSON.stringify(inhoud),
      sjabloonversie: 'test',
      toets: 'nooit',
      dagtekening: '2027-02-25',
      bekendgemaakt_op: '2027-02-25T10:00:00Z',
      vastgesteld_door: 'T-1',
    })
    .execute();
};

describe('migratie 0133: om aanvulling vragen, en niet behandelen', () => {
  it('de app-rol leest en voegt toe; de vernietiger verwijdert, en leest alleen welke aanvraag', async () => {
    const { rows } = await sql<{ recht: string }>`
      select t || ': ' || r || ' ' || lower(p) as recht
      from unnest(array['aanvulverzoek', 'aanvulontvangst']) with ordinality x(t, o),
        unnest(array['app', 'vernietiger', 'kennisgever', 'ketenverzender', 'teambeheer', 'inkomen', 'betaler']) with ordinality y(r, q),
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) with ordinality z(p, s)
      where has_table_privilege(r || '_vlietdorp', t, p) order by o, q, s`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual(
      ['aanvulverzoek', 'aanvulontvangst'].flatMap((t) => [
        `${t}: app select`,
        `${t}: app insert`,
        `${t}: vernietiger delete`,
      ]),
    );
    const { rows: kolommen } = await sql<{ kolom: string }>`
      select t || '.' || a.attname as kolom from unnest(array['aanvulverzoek', 'aanvulontvangst']) with ordinality x(t, o)
        join pg_attribute a on a.attrelid = t::regclass and a.attnum > 0 and not a.attisdropped
      where has_column_privilege('vernietiger_vlietdorp', t, a.attname, 'SELECT') order by o, a.attnum`.execute(db);
    expect(kolommen.map((r) => r.kolom)).toEqual(['aanvulverzoek.aanvraag', 'aanvulontvangst.aanvraag']);
  });

  it('één vraag per aanvraag, met een tot tien stukken en een laatste dag na de dag van vragen', async () => {
    await inTransactie(async (trx) => {
      const fout = (anders: object = {}) => foutVan(trx, () => vraag(trx, anders));
      expect(await fout()).toBe('');
      expect(await fout({ stukken: Array(10).fill('stuk') })).toBe('');
      expect(await fout({ stukken: [] })).toMatch(/stukken_gevuld/);
      expect(await fout({ stukken: Array(11).fill('stuk') })).toMatch(/stukken_gevuld/);
      expect(await fout({ stukken: ['offerte', ''] })).toMatch(/stukken_gevuld/);
      expect(await fout({ kanaal: 'balie' })).toMatch(/kanaal_geldig/);
      expect(await fout({ uiterlijk: '2027-02-10' })).toMatch(/tijd_om_aan_te_vullen/);
      expect(await fout({ gevraagd_op: '2027-02-09' })).toMatch(/dag_van_vragen/);
      expect(await fout({ gevraagd_op: '2027-02-11', tijdstip: '2027-02-10T23:30:00Z' })).toBe('');
      expect(await fout({ aanvraag: 'A-onbekend' })).toMatch(/fkey/);
      await vraag(trx);
      expect(await fout()).toMatch(/aanvulverzoek_pk/);
    });
  });

  it('een stuk alleen bij een vraag, één keer, op een bekende manier en niet in de toekomst', async () => {
    await inTransactie(async (trx) => {
      const fout = (anders: object = {}) => foutVan(trx, () => ontvangst(trx, anders));
      expect(await fout()).toMatch(/fkey/);
      await vraag(trx);
      expect(await fout({ weg: 'portaal' })).toMatch(/weg_geldig/);
      expect(await fout({ stuk: 0 })).toMatch(/stuk_geldig/);
      expect(await fout({ ontvangen_op: '2027-02-11' })).toMatch(/niet_in_de_toekomst/);
      await ontvangst(trx);
      expect(await fout()).toMatch(/aanvulontvangst_pk/);
    });
  });

  it('een bericht `aanvulling gevraagd` heeft een melding en een laatste dag', async () => {
    await inTransactie(async (trx) => {
      const fout = (...bij: [string, string | null, (string | null)?]) => foutVan(trx, () => bericht(trx, ...bij));
      expect(await fout('aanvulling gevraagd', '2027-02-24')).toBe('');
      expect(await fout('aanvulling gevraagd', null)).toMatch(/reactie_bij_soort/);
      expect(await fout('aanvulling gevraagd', '2027-02-24', null)).toMatch(/reactie_bij_soort/);
      expect(await fout('reactie gevraagd', '2027-02-24')).toBe('');
      expect(await fout('aanvraag ingetrokken', '2027-02-24')).toMatch(/reactie_bij_soort/);
      expect(await fout('iets anders', null)).toMatch(/bericht_soort_geldig/);
    });
  });

  it('niet behandelen heeft geen gegevens van een toekenning of een afwijzing, en de tekst zegt dezelfde uitkomst', async () => {
    await inTransactie(async (trx) => {
      const fout = (anders: object = {}) => foutVan(trx, () => concept(trx, anders));
      expect(await fout()).toBe('');
      expect(await fout({ ingangsdatum: '2027-03-01' })).toMatch(/past_bij_uitkomst/);
      expect(await fout({ afwijzingsgronden: ['eigen mogelijkheden'], gevraagd_op: [], opvang: false })).toMatch(
        /past_bij_uitkomst/,
      );
      expect(await fout({ uitkomst: 'doorsturen' })).toMatch(/uitkomst/);
      await concept(trx);
      expect(await foutVan(trx, () => beschikking(trx, 'niet behandelen', { uitkomst: 'niet behandelen' }))).toBe('');
      for (const [uitkomst, inhoud] of [
        ['niet behandelen', {}],
        ['niet behandelen', { uitkomst: 'afwijzing' }],
        ['toekenning', { uitkomst: 'niet behandelen' }],
        ['afwijzing', { uitkomst: 'niet behandelen' }],
      ] as const) {
        expect(await foutVan(trx, () => beschikking(trx, uitkomst, inhoud))).toMatch(/uitkomst_als_in_de_tekst/);
      }
    });
  });

  it('up en down mogen twee keer; down weigert zolang er om een aanvulling is gevraagd, en een bericht houdt zijn dag', async () => {
    await inTransactie(async (trx) => {
      // De soorten van migratie 0135 kent 0133 niet.
      await haalLatereBerichtenWeg(trx, 'aanvulling gevraagd');
      await m0133.up(trx);
      await sql`savepoint vol`.execute(trx);
      await vraag(trx);
      expect(await foutVan(trx, () => m0133.down(trx))).toContain('de tabellen gaan niet weg');
      await sql`rollback to savepoint vol`.execute(trx);
      // Ook wat andere tests in deze database achterlieten.
      await sql`truncate aanvulverzoek, conceptbeschikking cascade`.execute(trx);
      await bericht(trx, 'aanvulling gevraagd', '2027-02-24');
      await m0133.down(trx);
      await m0133.down(trx);
      expect(await foutVan(trx, () => concept(trx))).toMatch(/past_bij_uitkomst/);
      await m0133.up(trx);
      await vraag(trx);
      const { rows } = await sql`select reactie_tot::text from bericht where id = 'B-0133'`.execute(trx);
      expect(rows).toEqual([{ reactie_tot: '2027-02-24' }]);
    });
  });
});
