import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  maakInkomenLeeg,
  zetBijstandsaanvraagKlaar,
  zetInkomensbesluit,
  zetToekenningBekend,
} from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0100 from './migraties/0100-betaalopdracht.js';
import * as m0102 from './migraties/0102-betaalpoging.js';
import * as m0103 from './migraties/0103-betaler.js';
import * as m0105 from './migraties/0105-betaalstop.js';
import * as m0106 from './migraties/0106-gevonden-betaling.js';
import * as m0107 from './migraties/0107-inkomen-na-het-besluit.js';
import * as m0108 from './migraties/0108-tweede-besluit-inkomen.js';
import * as m0109 from './migraties/0109-inkomensdossier-sluiten.js';
import * as m0110 from './migraties/0110-bewaartermijn-inkomen.js';
import * as m0112 from './migraties/0112-betaling-buiten-het-systeem.js';
import type { Schema } from './schema.js';

// Migratie 0100 (R-069 van inkomen; ADR-0049): een toekenning klaarzetten om te betalen, en vrijgeven. Als beheerrol in een transactie die altijd
// teruggaat (LES-0011). Synthetische ID's, en rekeningnummers uit de documentatie van IBAN.
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const EERSTE = 'NL91ABNA0417164300';
const TWEEDE = 'NL20INGB0001234567';
const NU = '2027-02-23T10:00:00Z';

const inTransactie = async (
  werk: (trx: Transaction<Schema>, aanvraag: string) => Promise<void>,
  eerst?: typeof maakInkomenLeeg,
) =>
  expect(
    db.transaction().execute(async (trx) => {
      await eerst?.(trx);
      const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      await legRekeningVast(trx, aanvraag, 1, EERSTE);
      await werk(trx, aanvraag);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);

/** De fout van een opdracht, binnen een savepoint; leeg als het lukt. */
async function fout(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const uitkomst = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return uitkomst;
}

const legRekeningVast = (
  trx: Transaction<Schema>,
  aanvraag: string,
  volgnummer: number,
  rekeningnummer: string,
): Promise<unknown> =>
  trx
    .insertInto('inkomensrekening')
    .values({
      aanvraag,
      volgnummer,
      rekeningnummer,
      herkomst: 'inwoner',
      vastgelegd_door: 'p-nora',
      vastgelegd_op: NU,
    })
    .execute();

const kenmerkVan = () => randomUUID().replaceAll('-', '');
const opdracht = (trx: Transaction<Schema>, aanvraag: string, kenmerk: string, anders: object = {}) =>
  trx
    .insertInto('betaalopdracht')
    .values({
      kenmerk,
      aanvraag,
      besluit: 1,
      bedrag: 19_600,
      naam: 'Nora Synthetisch',
      actor: 'u-ines',
      klaargezet_op: NU,
      ...anders,
    })
    .execute();
const rekening = (trx: Transaction<Schema>, kenmerk: string, volgnummer: number, rekeningnummer: string) =>
  trx
    .insertInto('betaalrekening')
    .values({ kenmerk, volgnummer, rekeningnummer, actor: 'u-iris', tijdstip: NU })
    .execute();
const vrijgave = (trx: Transaction<Schema>, kenmerk: string, actor: string, anders: object = {}) =>
  trx
    .insertInto('betaalvrijgave')
    .values({ kenmerk, rekening: 1, actor, rol: 'uitkeringsadministrateur', tijdstip: NU, ...anders })
    .execute();

describe('migratie 0100: een betaalopdracht', () => {
  it('hoort bij een bekendgemaakte toekenning van hetzelfde bedrag, één per aanvraag', async () => {
    await inTransactie(async (trx, aanvraag) => {
      await zetToekenningBekend(trx, aanvraag);
      const poging = (anders: object = {}, kenmerk = kenmerkVan()) =>
        fout(trx, () => opdracht(trx, aanvraag, kenmerk, anders));
      expect(await poging({ bedrag: 19_601 })).toContain('bekendgemaakte toekenning van hetzelfde bedrag');
      expect(await poging({ besluit: 2 })).toContain('bekendgemaakte toekenning van hetzelfde bedrag');
      expect(await poging({}, randomUUID())).toContain('betaalopdracht_kenmerk_geldig');
      expect(await poging({ naam: ' ' })).toContain('betaalopdracht_naam_geldig');
      await opdracht(trx, aanvraag, kenmerkVan());
      expect(await poging()).toContain('betaalopdracht_een_per_aanvraag');
    });
  });

  it('komt er niet bij een afwijzing, en niet vóór de bekendmaking', async () => {
    await inTransactie(async (trx, aanvraag) => {
      await zetInkomensbesluit(trx, aanvraag);
      expect(await fout(trx, () => opdracht(trx, aanvraag, kenmerkVan()))).toContain('bekendgemaakte toekenning');
    });
    await inTransactie(async (trx, aanvraag) => {
      await zetToekenningBekend(trx, aanvraag, { bekend: false });
      expect(await fout(trx, () => opdracht(trx, aanvraag, kenmerkVan()))).toContain('bekendgemaakte toekenning');
    });
  });

  it('gaat naar het rekeningnummer van de aanvraag; een nieuw nummer sluit aan en laat de oude vrijgave vervallen', async () => {
    await inTransactie(async (trx, aanvraag) => {
      const kenmerk = kenmerkVan();
      await zetToekenningBekend(trx, aanvraag);
      await opdracht(trx, aanvraag, kenmerk);
      expect(await fout(trx, () => rekening(trx, kenmerk, 1, TWEEDE))).toContain('niet dat van de aanvraag');
      expect(await fout(trx, () => rekening(trx, kenmerk, 2, EERSTE))).toContain('sluit aan op de vorige');
      await rekening(trx, kenmerk, 1, EERSTE);
      await vrijgave(trx, kenmerk, 'u-udo');
      expect(await fout(trx, () => vrijgave(trx, kenmerk, 'u-udo'))).toContain('betaalvrijgave_pkey');
      await legRekeningVast(trx, aanvraag, 2, TWEEDE);
      await rekening(trx, kenmerk, 2, TWEEDE);
      expect(await fout(trx, () => vrijgave(trx, kenmerk, 'u-udo'))).toContain('nieuwer rekeningnummer');
      // Wie het nieuwe nummer vastlegde, geeft niet vrij.
      expect(await fout(trx, () => vrijgave(trx, kenmerk, 'u-iris', { rekening: 2 }))).toContain('geeft niet vrij');
      await vrijgave(trx, kenmerk, 'u-udo', { rekening: 2 });
    });
  });

  it('V-I11: wie voorbereidde of vaststelde geeft niet vrij, en alleen de uitkeringsadministrateur doet het', async () => {
    await inTransactie(async (trx, aanvraag) => {
      const kenmerk = kenmerkVan();
      await zetToekenningBekend(trx, aanvraag);
      await opdracht(trx, aanvraag, kenmerk);
      await rekening(trx, kenmerk, 1, EERSTE);
      for (const actor of ['u-ivo', 'u-ines']) {
        expect(await fout(trx, () => vrijgave(trx, kenmerk, actor))).toContain('geeft niet vrij');
      }
      expect(await fout(trx, () => vrijgave(trx, kenmerk, 'u-udo', { rol: 'inkomensconsulent' }))).toContain(
        'betaalvrijgave_rol_geldig',
      );
      expect(await fout(trx, () => vrijgave(trx, kenmerk, 'u-udo'))).toBe('');
      // Na een herstel kan het besluit weg zijn terwijl de opdracht er nog is.
      await trx.deleteFrom('inkomensbekendmaking').where('aanvraag', '=', aanvraag).execute();
      expect(await fout(trx, () => vrijgave(trx, kenmerk, 'u-udo'))).toContain('niets om vrij te geven');
    });
  });

  it('alleen de rol van Inkomen leest en voegt toe; niemand wijzigt, alleen de vernietiger verwijdert', async () => {
    const { rows } = await sql<{ wie: string }>`
      select r.rolname || ' ' || t || ' ' || p as wie
      from pg_roles r, unnest(array['betaalopdracht', 'betaalrekening', 'betaalvrijgave']) t,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where r.rolname like '%\\_vlietdorp' and not r.rolsuper
        and not pg_has_role(r.oid, (select relowner from pg_class where oid = 'betaalopdracht'::regclass), 'member')
        and has_table_privilege(r.oid, t::regclass, p)
      order by 1`.execute(db);
    const tabellen = ['betaalopdracht', 'betaalrekening', 'betaalvrijgave'];
    expect(rows.map((r) => r.wie)).toEqual([
      ...tabellen.flatMap((t) => [`inkomen_vlietdorp ${t} INSERT`, `inkomen_vlietdorp ${t} SELECT`]),
      ...tabellen.map((t) => `vernietiger_vlietdorp ${t} DELETE`),
    ]);
  });

  it('up mag twee keer; down weigert zolang er een opdracht is', async () => {
    await inTransactie(async (trx, aanvraag) => {
      await zetToekenningBekend(trx, aanvraag);
      await sql`savepoint leeg`.execute(trx);
      await opdracht(trx, aanvraag, kenmerkVan());
      await m0100.up(trx);
      expect(await fout(trx, () => m0100.down(trx))).toContain('het betaaljournaal gaat niet weg');
      await sql`rollback to savepoint leeg`.execute(trx);
      await m0112.down(trx);
      await m0110.down(trx);
      await m0109.down(trx);
      await m0108.down(trx);
      await m0107.down(trx);
      await m0106.down(trx);
      await m0105.down(trx);
      await m0103.down(trx);
      await m0102.down(trx);
      await m0100.down(trx);
      await m0100.down(trx);
      await m0100.up(trx);
      await opdracht(trx, aanvraag, kenmerkVan());
    }, maakInkomenLeeg);
  });
});
