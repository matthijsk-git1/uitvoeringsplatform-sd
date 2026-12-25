import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AFRONDINGSUITKOMSTEN, TOELICHTING_MAX } from '../jeugd/domain/afronding.js';
import { beheerdatabase, maakJeugdLeeg, zetJeugdbesluitKlaar } from '../testhulp/jeugd.testhulp.js';
import * as m0052 from './migraties/0052-jeugdtoewijzing-aan-aanbieder.js';
import * as m0055 from './migraties/0055-ketenverzender-leest-tot-aangenomen.js';
import * as m0071 from './migraties/0071-jeugdtoewijzing-zelf-afronden.js';
import type { Schema } from './schema.js';

// Migratie 0071 (R-044, R-045 en R-046 in docs/context/jeugd/regels.md; ADR-0044, aanvulling 2026-12-24; AUD-027 en AUD-028): een uitkomst
// bij het sluiten van een taak over de toewijzing, en een ingetrokken bericht is voor de verzender weg. Als beheerrol in een transactie die
// altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const TIJDSTIP = '2027-03-15T10:00:00Z';
const AFRONDING = { uitkomst: 'anders', toelichting: 'Synthetische toelichting' };

/** Met een toewijzing, het wachtende bericht `JU-0071` en een taak erover. */
async function metWachtendBericht(stappen: (trx: Transaction<Schema>, taak: string) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await maakJeugdLeeg(trx);
      await zetJeugdbesluitKlaar(trx, '0071');
      await trx
        .insertInto('jeugdaanbiedertoewijzing')
        .values({
          id: 'JT-0071',
          aanvraag: 'JA-0071',
          toewijzingsnummer: 710071,
          aanbieder: 'aanbieder-vlietdorp',
          categorie: '45',
          code: 'VJ45',
          toegewezen_op: TIJDSTIP,
          ingangsdatum: '2027-04-01',
          einddatum: '2027-09-30',
          omvang_volume: 2,
          omvang_eenheid: 'uur',
          omvang_frequentie: 'per week',
          reden_niet_via_berichtenverkeer: null,
        })
        .execute();
      await trx
        .insertInto('jeugduitgaandbericht')
        .values({
          id: 'JU-0071',
          toewijzing: 'JT-0071',
          identificatie: '710071',
          dagtekening: '2027-03-15',
          aanleiding: 'bekendmaking',
          inhoud: '<synthetisch/>',
          gemaakt_op: TIJDSTIP,
        })
        .execute();
      const { id } = await trx
        .insertInto('jeugdtoewijzingstaak')
        .values({ toewijzing: 'JT-0071', bericht: 'JU-0071', reden: 'gezagsdrager veranderd', tijdstip: TIJDSTIP })
        .returning('id')
        .executeTakeFirstOrThrow();
      await stappen(trx, id);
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

/** Werk als een andere rol; daarna weer als de beheerrol. */
async function alsRol<T>(trx: Transaction<Schema>, rol: string, werk: () => Promise<T>): Promise<T> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- een vaste rolnaam uit deze test, geen invoer
  await sql`set local role ${sql.id(`${rol}_vlietdorp`)}`.execute(trx);
  const uitkomst = await werk();
  await sql`reset role`.execute(trx);
  return uitkomst;
}

const sluitAf = (trx: Transaction<Schema>, toewijzingstaak: string | null, anders: object = {}) =>
  trx
    .insertInto('jeugdtaakafsluiting')
    .values({
      aanvraag: 'JA-0071',
      taak: toewijzingstaak === null ? 'bevoegdheid veranderd' : 'toewijzing',
      toewijzingstaak,
      tijdstip: TIJDSTIP,
      actor: 'u-proef',
      ...anders,
    })
    .execute();

const definities = async (trx: Transaction<Schema>) =>
  (
    await sql<{ definitie: string }>`
      select pg_get_viewdef(v::regclass) as definitie
      from unnest(array['jeugdbericht_te_verzenden', 'jeugdberichtinhoud_te_verzenden']) v`.execute(trx)
  ).rows.map((r) => r.definitie);

describe('migratie 0071: een toewijzing zelf afronden, met een uitkomst', () => {
  it('de verzender ziet een bericht tot het is ingetrokken, en leest de toelichting nooit', async () => {
    await metWachtendBericht(async (trx, taak) => {
      const teVerzenden = () =>
        alsRol(trx, 'ketenverzender', async () => [
          (await trx.selectFrom('jeugdbericht_te_verzenden').select('id').execute()).map((r) => r.id),
          (await trx.selectFrom('jeugdberichtinhoud_te_verzenden').select('id').execute()).map((r) => r.id),
        ]);
      expect(await teVerzenden()).toEqual([['JU-0071'], ['JU-0071']]);
      await alsRol(trx, 'app', () => sluitAf(trx, taak, { ...AFRONDING, ingetrokken_bericht: 'JU-0071' }));
      expect(await teVerzenden()).toEqual([[], []]);
      const fouten = await alsRol(trx, 'ketenverzender', async () => [
        await foutVan(trx, () => trx.selectFrom('jeugdtaakafsluiting').select('ingetrokken_bericht').execute()),
        await foutVan(trx, () => trx.selectFrom('jeugdtaakafsluiting').select('toelichting').execute()),
        await foutVan(trx, () => trx.selectFrom('jeugdtaakafsluiting').select('uitkomst').execute()),
      ]);
      expect(fouten[0]).toBe('');
      expect(fouten[1]).toMatch(/permission denied/);
      expect(fouten[2]).toMatch(/permission denied/);
    });
  });

  it('een taak over de toewijzing vraagt een uitkomst uit de lijst en een toelichting; een andere taak heeft ze niet', async () => {
    await metWachtendBericht(async (trx, taak) => {
      const fout = (over: string | null, anders: object) => foutVan(trx, () => sluitAf(trx, over, anders));
      for (const uitkomst of AFRONDINGSUITKOMSTEN) expect(await fout(taak, { ...AFRONDING, uitkomst })).toBe('');
      expect(await fout(taak, { ...AFRONDING, toelichting: 'x'.repeat(TOELICHTING_MAX) })).toBe('');
      expect(await fout(taak, { ...AFRONDING, toelichting: 'x'.repeat(TOELICHTING_MAX + 1) })).toMatch(
        /afronding_geldig/,
      );
      expect(await fout(taak, { ...AFRONDING, toelichting: ' ' })).toMatch(/afronding_geldig/);
      expect(await fout(taak, { ...AFRONDING, uitkomst: 'geregeld' })).toMatch(/afronding_geldig/);
      expect(await fout(taak, {})).toMatch(/afronding_verplicht/);
      expect(await fout(taak, { uitkomst: 'anders' })).toMatch(/afronding_verplicht/);
      expect(await fout(taak, { toelichting: 'Los' })).toMatch(/afronding_verplicht/);
      expect(await fout(null, {})).toBe('');
      expect(await fout(null, AFRONDING)).toMatch(/afronding_verplicht/);
      expect(await fout(null, { ingetrokken_bericht: 'JU-0071' })).toMatch(/afronding_verplicht/);
    });
  });

  it('up is herhaalbaar, ook met een afsluiting van vóór deze migratie; down geeft precies de views van 0052 en 0055 terug', async () => {
    await metWachtendBericht(async (trx, taak) => {
      await m0071.down(trx);
      const oud = await definities(trx);
      await m0052.up(trx);
      await m0055.up(trx);
      expect(await definities(trx)).toEqual(oud);
      await sql`insert into jeugdtaakafsluiting (aanvraag, taak, toewijzingstaak, tijdstip, actor)
        values ('JA-0071', 'toewijzing', ${taak}, ${TIJDSTIP}, 'u-proef')`.execute(trx);
      await m0071.up(trx);
      await m0071.up(trx);
      expect(await trx.selectFrom('jeugdtaakafsluiting').select(['uitkomst', 'toelichting']).execute()).toEqual([
        { uitkomst: null, toelichting: null },
      ]);
      expect(await definities(trx)).not.toEqual(oud);
      // Een taak die vóór deze migratie is afgesloten, staat weer open zolang het bericht wacht: de consulent kan haar alsnog afronden,
      // één keer. De oude afsluiting blijft staan.
      const alsnog = (tijdstip: string) =>
        sluitAf(trx, taak, { ...AFRONDING, ingetrokken_bericht: 'JU-0071', tijdstip });
      expect(await foutVan(trx, () => alsRol(trx, 'app', () => alsnog('2027-03-16T10:00:00Z')))).toBe('');
      const tweeKeer = async () => {
        await alsnog('2027-03-16T10:00:00Z');
        await sluitAf(trx, taak, { ...AFRONDING, tijdstip: '2027-03-17T10:00:00Z' });
      };
      expect(await foutVan(trx, tweeKeer)).toMatch(/een_per_toewijzingstaak/);
      await m0071.down(trx);
      await m0071.down(trx);
      expect(await definities(trx)).toEqual(oud);
    });
  });

  it('met een vastgelegde uitkomst gaat de migratie niet terug', async () => {
    await metWachtendBericht(async (trx, taak) => {
      await sluitAf(trx, taak, AFRONDING);
      expect(await foutVan(trx, () => m0071.down(trx))).toMatch(/met een vastgelegde uitkomst/);
    });
  });
});
