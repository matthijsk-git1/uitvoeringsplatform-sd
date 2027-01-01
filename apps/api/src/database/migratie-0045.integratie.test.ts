import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GEZAGSANTWOORDEN } from '../personen/domain/gezag.js';
import { BEVOEGDHEIDSUITKOMSTEN } from '../jeugd/domain/bevoegdheid.js';
import { JEUGDVOORZIENINGEN } from '../jeugd/domain/voorziening.js';
import { beheerdatabase, maakJeugdLeeg } from '../testhulp/jeugd.testhulp.js';
import { geefPogingenEenUitkomst } from '../testhulp/verzendpoging.testhulp.js';
import * as m0045 from './migraties/0045-jeugdaanvraag.js';
import * as m0046 from './migraties/0046-jeugd-toewijzen.js';
import * as m0047 from './migraties/0047-jeugd-andere-ouder.js';
import * as m0048 from './migraties/0048-jeugd-beoordeling.js';
import * as m0049 from './migraties/0049-jeugdbesluit.js';
import * as m0050 from './migraties/0050-jeugdkennisgeving.js';
import * as m0052 from './migraties/0052-jeugdtoewijzing-aan-aanbieder.js';
import * as m0053 from './migraties/0053-jeugddossier-sluiten.js';
import * as m0055 from './migraties/0055-ketenverzender-leest-tot-aangenomen.js';
import * as m0058 from './migraties/0058-jeugdbesluit-per-post.js';
import * as m0060 from './migraties/0060-alsnog-instemmen.js';
import * as m0062 from './migraties/0062-jeugdaanvraag-intrekken.js';
import * as m0071 from './migraties/0071-jeugdtoewijzing-zelf-afronden.js';
import * as m0072 from './migraties/0072-verzendpoging-zonder-uitkomst.js';
import * as m0073 from './migraties/0073-jeugdbesluit-terugsturen.js';
import * as m0117 from './migraties/0117-ondertekening-met-ingangsdag.js';
import * as m0119 from './migraties/0119-aanbod-met-ingangsdag.js';
import * as m0132 from './migraties/0132-jeugd-reactie-en-uitstel.js';
import * as m0134 from './migraties/0134-jeugd-aanvulling-en-niet-behandelen.js';
import type { Schema } from './schema.js';

// Migratie 0045 (R-037 en R-039 in docs/context/jeugd/regels.md; ADR-0042, ADR-0043): de rechten per rol, de grenzen van de
// tabellen, en dat up en down herhaalbaar zijn (LES-0014). Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

async function inTerugdraaiendeTransactie(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await stappen(trx);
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

const TABELLEN = ['jeugdaanvraag', 'jeugdbetrokkenheid', 'jeugdbevoegdheid'] as const;

async function rechten(trx: Transaction<Schema>, rol: string): Promise<Record<string, string>> {
  const { rows } = await sql<{ tabel: string; rechten: string }>`
    select t as tabel, string_agg(left(p, 1), '' order by o) filter (where has_table_privilege(${rol}, t, p)) as rechten
    from unnest(${[...TABELLEN, 'nagebootste_gezagsbron_aanwijzing']}::text[]) t,
      unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) with ordinality as x(p, o)
    group by t`.execute(trx);
  return Object.fromEntries(rows.map((r) => [r.tabel, r.rechten ?? '']));
}

/** Een team, een ouder, een kind en een aanvraag, alleen binnen de transactie. */
async function gezin(trx: Transaction<Schema>): Promise<void> {
  await trx.insertInto('team').values({ id: 'proef-0045', naam: 'Proef', domein: 'jeugd' }).execute();
  await sql`insert into herkomst (id, soort) values ('h-0045', 'brp')`.execute(trx);
  await sql`insert into persoon (id, gegevens_herkomst) values ('ouder-0045', 'h-0045'), ('kind-0045', 'h-0045')`.execute(
    trx,
  );
  await aanvraag(trx).execute();
}

const aanvraag = (trx: Transaction<Schema>, anders: Partial<Record<string, string>> = {}) =>
  trx.insertInto('jeugdaanvraag').values({
    id: 'JA-0045',
    team: 'proef-0045',
    weg: 'portaal',
    ontvangen_op: '2027-02-08T09:15:00Z',
    datum_van_ontvangst: '2027-02-08',
    voorziening: 'jeugdhulp-ambulant',
    hulpvraag: 'Synthetische hulpvraag',
    instemming_portaal_op: null,
    ...anders,
  });

const vaststelling = (trx: Transaction<Schema>, anders: Partial<Record<string, string>> = {}) =>
  trx.insertInto('jeugdbevoegdheid').values({
    id: 'JV-0045',
    ouder: 'ouder-0045',
    jeugdige: 'kind-0045',
    aanvraag: null,
    handeling: 'aanvragen',
    bron: 'proef',
    antwoord: 'eenhoofdig ouderlijk gezag',
    uitkomst: 'bevoegd',
    tijdstip: '2027-02-08T09:15:00Z',
    ...anders,
  });

describe('migratie 0045: de tabellen van Jeugd', () => {
  it('de app-rol leest en voegt toe; de andere rollen kunnen niets op de hele tabel, op de toets van het gezag na', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await rechten(trx, 'app_vlietdorp')).toEqual({
        jeugdaanvraag: 'SI',
        jeugdbetrokkenheid: 'SI',
        jeugdbevoegdheid: 'SI',
        nagebootste_gezagsbron_aanwijzing: 'S',
      });
      const niets = Object.fromEntries([...TABELLEN, 'nagebootste_gezagsbron_aanwijzing'].map((t) => [t, '']));
      for (const rol of ['teambeheer', 'vernietiger']) {
        expect(await rechten(trx, `${rol}_vlietdorp`), rol).toEqual(niets);
      }
      // De kennisgever (0050) en de ketenverzender (0052) toetsen het gezag vlak voor ze iets versturen en leggen dat vast;
      // teruglezen kunnen ze niet.
      for (const rol of ['kennisgever', 'ketenverzender']) {
        expect(await rechten(trx, `${rol}_vlietdorp`), rol).toEqual({
          ...niets,
          jeugdbevoegdheid: 'I',
          nagebootste_gezagsbron_aanwijzing: 'S',
        });
      }
    });
  });

  it('de vernietiger leest alleen welke personen er staan, niet het antwoord over gezag of de hulpvraag', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await sql`set local role vernietiger_vlietdorp`.execute(trx);
      expect(await foutVan(trx, () => sql`select persoon from jeugdbetrokkenheid`.execute(trx))).toBe('');
      expect(await foutVan(trx, () => sql`select ouder, jeugdige from jeugdbevoegdheid`.execute(trx))).toBe('');
      for (const opdracht of [
        sql`select antwoord from jeugdbevoegdheid`,
        sql`select rol from jeugdbetrokkenheid`,
        sql`select hulpvraag from jeugdaanvraag`,
      ]) {
        expect(await foutVan(trx, () => opdracht.execute(trx))).toMatch(/permission denied/);
      }
    });
  });

  it('een aanvraag: de dag hoort bij het tijdstip, in Nederlandse tijd, met een hulpvraag en een bekende voorziening', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await gezin(trx);
      const fout = (anders: Partial<Record<string, string>>) =>
        foutVan(trx, () => aanvraag(trx, { id: 'JA-anders', ...anders }).execute());
      expect(await fout({ ontvangen_op: '2027-02-08T23:30:00Z' })).toMatch(/jeugdaanvraag_datum_klopt/);
      expect(await fout({ ontvangen_op: '2027-02-08T23:30:00Z', datum_van_ontvangst: '2027-02-09' })).toBe('');
      expect(await fout({ hulpvraag: ' ' })).toMatch(/jeugdaanvraag_hulpvraag_gevuld/);
      expect(await fout({ voorziening: 'verblijf' })).toMatch(/jeugdaanvraag_voorziening_geldig/);
      expect(await fout({ weg: 'balie' })).toMatch(/jeugdaanvraag_weg_geldig/);
      for (const { id } of JEUGDVOORZIENINGEN) expect(await fout({ voorziening: id })).toBe('');
    });
  });

  it('per aanvraag één jeugdige en één aanvrager, en niet dezelfde persoon', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await gezin(trx);
      const betrek = (rol: string, persoon: string) =>
        trx
          .insertInto('jeugdbetrokkenheid')
          .values({ aanvraag: 'JA-0045', rol, persoon, koppelgrond: 'bsn', koppelherkomst: 'h-0045' })
          .execute();
      await betrek('jeugdige', 'kind-0045');
      expect(await foutVan(trx, () => betrek('jeugdige', 'ouder-0045'))).toMatch(/jeugdbetrokkenheid_pkey/);
      expect(await foutVan(trx, () => betrek('aanvrager', 'kind-0045'))).toMatch(/een_rol_per_persoon/);
      expect(await foutVan(trx, () => betrek('gemachtigde', 'ouder-0045'))).toMatch(/rol_geldig/);
      expect(await foutVan(trx, () => betrek('aanvrager', 'ouder-0045'))).toBe('');
    });
  });

  it('een vaststelling kent precies de antwoorden en uitkomsten van het domein, en een stille bron is nooit bevoegd', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await gezin(trx);
      const fout = (anders: Partial<Record<string, string>>) => foutVan(trx, () => vaststelling(trx, anders).execute());
      for (const antwoord of GEZAGSANTWOORDEN) expect(await fout({ antwoord }), antwoord).toBe('');
      for (const uitkomst of BEVOEGDHEIDSUITKOMSTEN) expect(await fout({ uitkomst }), uitkomst).toBe('');
      expect(await fout({ antwoord: 'vast wel' })).toMatch(/antwoord_geldig/);
      expect(await fout({ uitkomst: 'misschien' })).toMatch(/uitkomst_geldig/);
      expect(await fout({ antwoord: 'bron niet bereikbaar', uitkomst: 'bevoegd' })).toMatch(/stil_is_dicht/);
      expect(await fout({ jeugdige: 'ouder-0045' })).toMatch(/twee_personen/);
    });
  });

  it('de aanwijzing noemt een persoonslijst en nooit een BSN', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const zet = (kind: string) =>
        trx
          .insertInto('nagebootste_gezagsbron_aanwijzing')
          .values({ kind, antwoord: 'niet bereikbaar', gezagsdragers: [] })
          .execute();
      expect(await foutVan(trx, () => zet('999999023'))).toMatch(/kind_geen_bsn/);
      expect(await foutVan(trx, () => zet('Lg99_999'))).toBe('');
    });
  });

  it('up slaagt nog een keer; down weigert zolang er een aanvraag is', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await gezin(trx);
      await m0045.up(trx);
      expect(await foutVan(trx, () => m0045.down(trx))).toMatch(/de tabellen gaan niet weg/);
    });
  });

  it('down en up op lege tabellen, twee keer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      // De tabellen van 0046 tot en met 0052 verwijzen naar die van 0045: die migraties gaan eerst terug.
      await maakJeugdLeeg(trx);
      await geefPogingenEenUitkomst(trx);
      await m0134.down(trx);
      await m0132.down(trx);
      await m0119.down(trx);
      await m0117.down(trx);
      await m0073.down(trx);
      await m0072.down(trx);
      await m0071.down(trx);
      await m0062.down(trx);
      await m0060.down(trx);
      await m0058.down(trx);
      await m0055.down(trx);
      await m0053.down(trx);
      await m0052.down(trx);
      await m0050.down(trx);
      await m0049.down(trx);
      await m0048.down(trx);
      await m0047.down(trx);
      await m0046.down(trx);
      await m0045.down(trx);
      await m0045.down(trx);
      await m0045.up(trx);
      await m0045.up(trx);
      expect((await rechten(trx, 'app_vlietdorp'))['jeugdaanvraag']).toBe('SI');
    });
  });
});
