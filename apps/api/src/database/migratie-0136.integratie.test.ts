import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase, zetJeugdaanvraagKlaar } from '../testhulp/jeugd.testhulp.js';
import * as m0136 from './migraties/0136-jeugd-doorsturen-en-sluiten.js';
import type { Schema } from './schema.js';

// Migratie 0136 (R-095 en R-096 in docs/context/jeugd/regels.md; ADR-0055): doorsturen, sluiten en heropenen bij Jeugd: wat de database zelf afdwingt,
// wat elke rol mag, en wat een gesloten dossier niet meer meetelt. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Met de aanvraag `JA-0136` van `ouder-0136`. */
async function inTransactie(werk: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await zetJeugdaanvraagKlaar(trx, '0136', { bsnKind: '999990019', bsnOuder: '999990020' });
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

const VAN = { aanvraag: 'JA-0136', actor: 'u-jasmijn', tijdstip: '2027-02-10T09:00:00Z' };
const doorsturing = (trx: Transaction<Schema>, anders: object = {}) =>
  trx
    .insertInto('jeugddoorsturing')
    .values({
      ...VAN,
      soort: 'andere gemeente',
      naar: 'Gemeente Heuvelstad',
      doorgestuurd_op: '2027-02-10',
      reden: 'Synthetische reden',
      kanaal: 'portaal',
      ...anders,
    })
    .execute();
const DUBBEL = { reden: 'dubbel', andere_zaak: '2027-000001', zelfde_ouder: true, kanaal: 'post' };
const LEEG = { reden: null, andere_zaak: null, zelfde_ouder: null, kanaal: null };
const sluiting = (trx: Transaction<Schema>, anders: object = {}) =>
  trx
    .insertInto('jeugdzaaksluiting')
    .values({ ...VAN, volgnummer: 1, handeling: 'gesloten', ...LEEG, reden: 'overleden', ...anders })
    .execute();
const heropening = (trx: Transaction<Schema>, anders: object = {}) =>
  sluiting(trx, { volgnummer: 2, handeling: 'heropend', ...LEEG, ...anders });
const dossiersluiting = (trx: Transaction<Schema>) =>
  trx
    .insertInto('jeugdsluiting')
    .values({ ...VAN, retouren_gezien: 2 })
    .execute();
const bericht = (trx: Transaction<Schema>, soort: string, datum: string | null = null, id = 'JB-0136') =>
  trx
    .insertInto('jeugdbericht')
    .values({
      id,
      aanvraag: 'JA-0136',
      persoon: 'ouder-0136',
      soort,
      inhoud: '{}',
      datum,
      toegankelijk_op: VAN.tijdstip,
    })
    .execute();
const gesloten = (trx: Transaction<Schema>) =>
  trx
    .selectFrom('gesloten_jeugddossier')
    .select(['reden', 'retouren_gezien'])
    .where('aanvraag', '=', 'JA-0136')
    .execute();

describe('migratie 0136: een aanvraag jeugdhulp doorsturen, en een Jeugdzaak sluiten zonder besluit', () => {
  it('alleen de app-rol leest en voegt toe; het beheer van teams ziet alleen welke dossiers dicht zijn', async () => {
    const { rows } = await sql<{ recht: string }>`
      select t || ': ' || r || ' ' || lower(p) as recht
      from unnest(array['jeugddoorsturing', 'jeugdzaaksluiting', 'gesloten_jeugddossier', 'beeindigde_jeugdaanvraag']) with ordinality x(t, o),
        unnest(array['app', 'vernietiger', 'kennisgever', 'ketenverzender', 'teambeheer', 'inkomen', 'betaler']) with ordinality y(r, q),
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) with ordinality z(p, s)
      where has_table_privilege(r || '_vlietdorp', t, p) order by o, q, s`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual([
      'jeugddoorsturing: app select',
      'jeugddoorsturing: app insert',
      'jeugdzaaksluiting: app select',
      'jeugdzaaksluiting: app insert',
      'gesloten_jeugddossier: app select',
    ]);
    const { rows: kolommen } = await sql<{ recht: string }>`
      select r || ': ' || t || '.' || a.attname as recht
      from unnest(array['jeugddoorsturing', 'jeugdzaaksluiting', 'gesloten_jeugddossier', 'beeindigde_jeugdaanvraag']) with ordinality x(t, o)
        join pg_attribute a on a.attrelid = t::regclass and a.attnum > 0 and not a.attisdropped,
        unnest(array['vernietiger', 'kennisgever', 'ketenverzender', 'teambeheer', 'inkomen', 'betaler']) with ordinality y(r, q)
      where has_column_privilege(r || '_vlietdorp', t, a.attname, 'SELECT') order by o, q, a.attnum`.execute(db);
    expect(kolommen.map((r) => r.recht)).toEqual(['teambeheer: gesloten_jeugddossier.aanvraag']);
  });

  it('één keer doorsturen per aanvraag, naar een genoemde ontvanger en niet in de toekomst', async () => {
    await inTransactie(async (trx) => {
      const fout = (anders: object = {}) => foutVan(trx, () => doorsturing(trx, anders));
      expect(await fout()).toBe('');
      expect(await fout({ soort: 'andere instantie', kanaal: null })).toBe('');
      expect(await fout({ soort: 'aanbieder' })).toMatch(/soort_geldig/);
      expect(await fout({ naar: '' })).toMatch(/gevuld/);
      expect(await fout({ reden: '' })).toMatch(/gevuld/);
      expect(await fout({ kanaal: 'mail' })).toMatch(/kanaal_geldig/);
      expect(await fout({ doorgestuurd_op: '2027-02-11' })).toMatch(/niet_in_de_toekomst/);
      expect(await fout({ aanvraag: 'JA-onbekend' })).toMatch(/fkey/);
      await doorsturing(trx);
      expect(await fout()).toMatch(/jeugddoorsturing_pk/);
    });
  });

  it('er zijn twee redenen van sluiten, en bij elke reden horen haar eigen gegevens', async () => {
    await inTransactie(async (trx) => {
      const fout = (anders: object = {}) => foutVan(trx, () => sluiting(trx, anders));
      expect(await fout()).toBe('');
      expect(await fout(DUBBEL)).toBe('');
      expect(await fout({ ...DUBBEL, zelfde_ouder: false, kanaal: null })).toBe('');
      for (const anders of [
        { reden: null },
        { reden: 'geen aanvraag gedaan' },
        { reden: 'cliënt wil niet verder' },
        { kanaal: 'post' },
        { andere_zaak: '2027-000001' },
        { ...DUBBEL, andere_zaak: null },
        { ...DUBBEL, zelfde_ouder: null },
      ]) {
        expect(await fout(anders), JSON.stringify(anders)).toMatch(/past_bij_reden/);
      }
      expect(await fout({ ...DUBBEL, kanaal: 'mail' })).toMatch(/kanaal_geldig/);
    });
  });

  it('sluiten en heropenen wisselen elkaar af, en de laatste telt; het gewone sluiten telt altijd', async () => {
    await inTransactie(async (trx) => {
      expect(await gesloten(trx)).toEqual([]);
      expect(await foutVan(trx, () => sluiting(trx, { volgnummer: 2 }))).toMatch(/om_en_om/);
      expect(await foutVan(trx, () => heropening(trx, { volgnummer: 1 }))).toMatch(/om_en_om/);
      await sluiting(trx);
      expect(await gesloten(trx)).toEqual([{ reden: 'overleden', retouren_gezien: 0 }]);
      expect(await foutVan(trx, () => sluiting(trx))).toMatch(/jeugdzaaksluiting_pk/);
      expect(await foutVan(trx, () => heropening(trx, { reden: 'overleden' }))).toMatch(/past_bij_reden/);
      await heropening(trx);
      expect(await gesloten(trx)).toEqual([]);
      await dossiersluiting(trx);
      expect(await gesloten(trx)).toEqual([{ reden: null, retouren_gezien: 2 }]);
    });
  });

  it('is het kind overleden, dan leest de kennisgever de berichten bij die zaak niet meer, ook geen BSN', async () => {
    await inTransactie(async (trx) => {
      await bericht(trx, 'zaak gesloten');
      const open = async () =>
        (
          await trx
            .selectFrom('jeugdbericht_voor_kennisgeving')
            .select(['id', 'bsn_jeugdige'])
            .where('aanvraag', '=', 'JA-0136')
            .execute()
        ).map((r) => `${r.id} ${r.bsn_jeugdige}`);
      await sluiting(trx, DUBBEL);
      expect(await open()).toEqual(['JB-0136 999990019']);
      await heropening(trx);
      await sluiting(trx, { volgnummer: 3 });
      expect(await open()).toEqual([]);
      await heropening(trx, { volgnummer: 4 });
      expect(await open()).toEqual(['JB-0136 999990019']);
    });
  });

  it('een gesloten dossier heeft geen lopende termijn, en na heropenen weer wel', async () => {
    await inTransactie(async (trx) => {
      const lopend = async () =>
        (
          await sql<{
            aantal: number;
          }>`select coalesce(sum(aantal), 0)::int as aantal from lopende_termijnen('jeugd-beslissen')
            where begindag = '2027-02-08'`.execute(trx)
        ).rows[0]?.aantal ?? 0;
      const voor = await lopend();
      await sluiting(trx);
      expect(await lopend()).toBe(voor - 1);
      await heropening(trx);
      expect(await lopend()).toBe(voor);
      await dossiersluiting(trx);
      expect(await lopend()).toBe(voor - 1);
    });
  });

  it('de tellingen voor de beheerder slaan een gesloten of doorgestuurde zaak over, tot ze weer opengaat', async () => {
    await inTransactie(async (trx) => {
      await sql`insert into jeugdbesluitconcept (aanvraag, versie, actor, tijdstip) values ('JA-0136', 1, 'u-proef', ${VAN.tijdstip})`.execute(
        trx,
      );
      await sql`insert into jeugdbeoordeling (aanvraag, versie, hulpvraag, problemen, nodige_hulp, eigen_mogelijkheden, andere_wet, betrokkenheid_kind,
          verantwoordelijke, actor, tijdstip) values ('JA-0136', 1, '', '', '', '', '', '', '', 'u-proef', ${VAN.tijdstip})`.execute(
        trx,
      );
      await sql`insert into jeugdaanbieding (aanvraag, concept, beoordeling, ondertekening_vastgelegd, functie, mandaatbesluit, categorie, code, actor, tijdstip)
        values ('JA-0136', 1, 1, true, 'proef-0136', 'proef', '45', 'PROEF', 'u-proef', ${VAN.tijdstip})`.execute(trx);
      const getal = async (vraag: ReturnType<typeof sql<{ aantal: number }>>) =>
        Number((await vraag.execute(trx)).rows[0]?.aantal ?? 0);
      // Ook van andere tests: daarom het verschil.
      const zonderBesluit = () =>
        getal(
          sql`select coalesce(sum(zonder_besluit), 0) as aantal from aanvraag_per_voorziening where domein = 'jeugd'`,
        );
      const tellingen = async () => [
        await getal(
          sql`select coalesce(sum(aantal), 0) as aantal from aangeboden_ondertekening where functie = 'proef-0136'`,
        ),
        await getal(
          sql`select coalesce(sum(aantal), 0) as aantal from aangeboden_product where code = 'PROEF' and domein = 'jeugd'`,
        ),
        (await zonderBesluit()) - voor,
      ];
      const voor = (await zonderBesluit()) - 1;
      expect(await tellingen()).toEqual([1, 1, 1]);
      await sluiting(trx);
      expect(await tellingen()).toEqual([0, 0, 0]);
      await heropening(trx);
      expect(await tellingen()).toEqual([1, 1, 1]);
      await doorsturing(trx);
      expect(await tellingen()).toEqual([0, 0, 0]);
    });
  });

  it('een bericht over doorsturen of sluiten noemt geen datum in de mail, en over doorsturen gaat er één', async () => {
    await inTransactie(async (trx) => {
      for (const soort of ['doorgestuurd', 'zaak gesloten']) {
        expect(await foutVan(trx, () => bericht(trx, soort))).toBe('');
        expect(await foutVan(trx, () => bericht(trx, soort, '2027-02-10'))).toMatch(/datum_klopt/);
      }
      expect(await foutVan(trx, () => bericht(trx, 'zaak heropend', '2027-02-10'))).toMatch(/soort_geldig/);
      await bericht(trx, 'zaak gesloten', null, 'JB-0136-1');
      await bericht(trx, 'zaak gesloten', null, 'JB-0136-2');
      await bericht(trx, 'doorgestuurd', null, 'JB-0136-3');
      expect(await foutVan(trx, () => bericht(trx, 'doorgestuurd'))).toMatch(/een_per_soort/);
    });
  });

  it('up en down mogen twee keer; down weigert zolang er iets is doorgestuurd of gesloten, en zet alles terug', async () => {
    await inTransactie(async (trx) => {
      const standen = async () =>
        (
          await sql<{ tekst: string }>`select pg_get_functiondef('lopende_termijnen(text)'::regprocedure)
            || pg_get_viewdef('aangeboden_ondertekening'::regclass) || pg_get_viewdef('aangeboden_product'::regclass)
            || pg_get_viewdef('aanvraag_per_voorziening'::regclass) || pg_get_viewdef('jeugdbericht_voor_kennisgeving'::regclass) as tekst`.execute(
            trx,
          )
        ).rows[0]?.tekst;
      const na = await standen();
      await m0136.up(trx);
      expect(await standen()).toBe(na);
      for (const stap of [doorsturing, sluiting]) {
        await sql`savepoint vol`.execute(trx);
        await stap(trx);
        expect(await foutVan(trx, () => m0136.down(trx))).toContain('de tabellen gaan niet weg');
        await sql`rollback to savepoint vol`.execute(trx);
      }
      // Ook wat andere tests in deze database achterlieten.
      await sql`truncate jeugddoorsturing, jeugdzaaksluiting`.execute(trx);
      await bericht(trx, 'doorgestuurd');
      await m0136.down(trx);
      await m0136.down(trx);
      expect(await standen()).not.toMatch(/gesloten_jeugddossier|beeindigde_jeugdaanvraag/);
      expect(await foutVan(trx, () => bericht(trx, 'zaak gesloten', '2027-02-10', 'JB-0136-2'))).toMatch(
        /soort_geldig/,
      );
      await m0136.up(trx);
      expect(await standen()).toBe(na);
      await sluiting(trx);
    });
  });
});
