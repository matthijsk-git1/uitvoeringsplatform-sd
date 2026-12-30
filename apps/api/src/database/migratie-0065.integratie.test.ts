import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0065 from './migraties/0065-geschiedenis-inrichting.js';
import * as m0077 from './migraties/0077-geschiedenis-van-een-team.js';
import * as m0078 from './migraties/0078-inrichting-bekijken.js';
import * as m0088 from './migraties/0088-parameter.js';
import * as m0094 from './migraties/0094-inkomen-berekenen.js';
import * as m0096 from './migraties/0096-inkomensbesluit-voorbereiden.js';
import * as m0097 from './migraties/0097-inkomensbesluit-vaststellen.js';
import * as m0098 from './migraties/0098-inkomen-draagkracht.js';
import * as m0099 from './migraties/0099-inkomensbesluit-bekendmaken.js';
import * as m0100 from './migraties/0100-betaalopdracht.js';
import * as m0101 from './migraties/0101-inkomensbesluit-niet-behandelen.js';
import * as m0102 from './migraties/0102-betaalpoging.js';
import * as m0103 from './migraties/0103-betaler.js';
import * as m0105 from './migraties/0105-betaalstop.js';
import * as m0106 from './migraties/0106-gevonden-betaling.js';
import * as m0107 from './migraties/0107-inkomen-na-het-besluit.js';
import * as m0108 from './migraties/0108-tweede-besluit-inkomen.js';
import * as m0109 from './migraties/0109-inkomensdossier-sluiten.js';
import * as m0110 from './migraties/0110-bewaartermijn-inkomen.js';
import * as m0112 from './migraties/0112-betaling-buiten-het-systeem.js';
import * as m0115 from './migraties/0115-verzenddag-verbeteren.js';
import * as m0116 from './migraties/0116-stuk-na-het-besluit.js';
import * as m0117 from './migraties/0117-ondertekening-met-ingangsdag.js';
import * as m0119 from './migraties/0119-aanbod-met-ingangsdag.js';
import * as m0120 from './migraties/0120-verdeelregel-met-ingangsdag.js';
import * as m0121 from './migraties/0121-signaalgrens.js';
import * as m0122 from './migraties/0122-controle.js';
import { wijkteamTerug } from '../testhulp/wijkteam-terug.testhulp.js';
import { beleidsvoorstellenTerug } from '../testhulp/beleid.testhulp.js';
import type { Schema } from './schema.js';

// Migratie 0065 (R-050; ADR-0051, AUD-015): elke wijziging in de inrichting geeft een rij in de geschiedenis, met de waarden ervoor en erna,
// en een auditregel. Als beheerrol in één transactie die altijd teruggaat (LES-0011). Synthetische namen.
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const run = randomUUID().slice(0, 8);

let db: Kysely<Schema>;

beforeAll(() => {
  const vlietdorp = configuratie.gemeenten.find((g) => g.gemeente === 'vlietdorp');
  if (!vlietdorp) throw new Error('Geen verbinding voor vlietdorp');
  db = maakPostgresDatabase(
    {
      host: configuratie.host,
      poort: configuratie.poort,
      database: vlietdorp.database,
      gebruiker: beheer.gebruiker,
      wachtwoord: beheer.wachtwoord,
    },
    vlietdorp.gemeente,
  );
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

/** Probeert een stap en zet de transactie daarna terug naar vóór die stap; geeft de fout, of undefined. */
async function probeer(trx: Transaction<Schema>, stap: () => Promise<unknown>): Promise<unknown> {
  await sql`savepoint probeer`.execute(trx);
  const fout = await stap().then(
    () => undefined,
    (f: unknown) => f,
  );
  await sql`rollback to savepoint probeer`.execute(trx);
  return fout;
}

// Andere tests schrijven tegelijk in dezelfde database (LES-0011): alleen de regels van deze transactie.
const geschiedenis = (trx: Transaction<Schema>, tabel: string) =>
  trx
    .selectFrom('inrichting_geschiedenis')
    .select(['soort', 'object', 'oud', 'nieuw', 'actor', 'actortype'])
    .where('tabel', '=', tabel)
    .where(sql<boolean>`xmin::text = pg_current_xact_id()::text or tijdstip = now()`)
    .orderBy('id')
    .execute();
const audit = (trx: Transaction<Schema>, tabel: string) =>
  trx
    .selectFrom('audit')
    .select(['gemeente', 'actor', 'actortype', 'handeling', 'object_id', 'doel'])
    .where('objecttype', '=', tabel)
    .where('tijdstip', '=', sql<Date>`now()`)
    .orderBy('id')
    .execute();
const stelIn = (trx: Transaction<Schema>, actor: string, doel: string) =>
  sql`select set_config('uitvoeringsplatform.actor', ${actor}, true), set_config('uitvoeringsplatform.doel', ${doel}, true)`.execute(
    trx,
  );
const ikZelf = async (trx: Transaction<Schema>) =>
  (await sql<{ rol: string }>`select current_user as rol`.execute(trx)).rows[0]?.rol ?? '';

/** Per tabel met inrichting een rij die er zeker is, een wijziging en de sleutel zoals de geschiedenis hem noemt. */
const id = `proef-${run}`;
const TABELLEN = [
  {
    tabel: 'gemeente_instelling',
    zetNeer: [],
    wijzig: `update gemeente_instelling set gemeentecode = '0065'`,
    object: 'gemeente_instelling',
  },
  {
    tabel: 'voorziening',
    zetNeer: [`insert into voorziening (id, naam) values ('${id}', 'Proefvoorziening')`],
    wijzig: `update voorziening set naam = 'Anders' where id = '${id}'`,
    object: id,
  },
  {
    tabel: 'aanbieder',
    zetNeer: [`insert into aanbieder (id, naam, agb_code) values ('${id}', 'Proefaanbieder', '00000099')`],
    wijzig: `update aanbieder set naam = 'Anders' where id = '${id}'`,
    object: id,
  },
  {
    tabel: 'bewaarcategorie',
    zetNeer: [],
    wijzig: `update bewaarcategorie set bewaartermijn_jaren = 77 where nummer = '8.1.1'`,
    object: '8.1.1',
  },
  {
    tabel: 'verdeelregel',
    zetNeer: [`insert into verdeelregel (id, versie, team, soort) values ('${id}', 990001, 'standaard', 'caseload')`],
    wijzig: `update verdeelregel set soort = 'geen' where id = '${id}'`,
    object: `${id}/990001`,
  },
  {
    tabel: 'verdeelregel_wijk',
    zetNeer: [
      `insert into verdeelregel (id, versie, team, soort) values ('${id}', 990001, 'standaard', 'caseload')`,
      `insert into verdeelregel_wijk (regel, versie, wijkcode, consulent) values ('${id}', 990001, 'WK051801', 'c-1')`,
    ],
    wijzig: `update verdeelregel_wijk set consulent = 'c-2' where regel = '${id}'`,
    object: `${id}/990001/WK051801`,
  },
] as const;

async function voerUit(trx: Transaction<Schema>, opdrachten: readonly string[]): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste opdrachten uit deze test
  for (const opdracht of opdrachten) await sql.raw(opdracht).execute(trx);
}

describe('migratie 0065: de geschiedenis van de inrichting', () => {
  it('elke tabel met inrichting heeft de drie triggers', async () => {
    const { rows } = await sql<{ tabel: string; triggers: string }>`
      select c.relname as tabel, string_agg(t.tgname, ' ' order by t.tgname) as triggers
      from pg_trigger t join pg_class c on c.oid = t.tgrelid
      where t.tgname like 'inrichting_%' and c.relname <> 'inrichting_geschiedenis' group by 1 order by 1`.execute(db);
    expect(rows).toEqual(
      // `parameter`, `ondertekening`, `signaalgrens`, `controle` en de producten laten geen wijziging toe, alleen een nieuwe rij: `migratie-0088.integratie.test.ts`,
      // `migratie-0117.integratie.test.ts`, `migratie-0119.integratie.test.ts` en `migratie-0121.integratie.test.ts`. Idem voor `wijkteam`: `migratie-0126.integratie.test.ts`.
      [
        ...TABELLEN.map(({ tabel }) => tabel as string),
        'jeugdproduct',
        'ondertekening',
        'parameter',
        'signaalgrens',
        'controle',
        'voorziening_product',
        'wijkteam',
      ]
        .map((tabel) => ({
          tabel,
          triggers: 'inrichting_niet_legen inrichting_vastleggen inrichting_vastleggen_wijzigen',
        }))
        .toSorted((a, b) => (a.tabel < b.tabel ? -1 : 1)),
    );
  });

  it.each(TABELLEN)(
    '$tabel: een wijziging geeft één rij met de waarden ervoor en erna, en één auditregel',
    async ({ tabel, zetNeer, wijzig, object }) => {
      await inTerugdraaiendeTransactie(async (trx) => {
        const actor = await ikZelf(trx);
        await voerUit(trx, zetNeer);
        const voor = (await geschiedenis(trx, tabel)).length;
        const auditVoor = (await audit(trx, tabel)).length;
        await voerUit(trx, [wijzig]);
        const erbij = (await geschiedenis(trx, tabel)).slice(voor);
        expect(erbij).toEqual([
          {
            soort: 'wijzigen',
            object,
            oud: expect.any(Object),
            nieuw: expect.any(Object),
            actor,
            actortype: 'beheer',
          },
        ]);
        expect(erbij[0]?.oud).not.toEqual(erbij[0]?.nieuw);
        expect((await audit(trx, tabel)).slice(auditVoor)).toEqual([
          {
            gemeente: 'vlietdorp',
            actor,
            actortype: 'beheer',
            handeling: 'wijzigen',
            object_id: object,
            doel: 'inrichting beheren',
          },
        ]);
      });
    },
  );

  it('toevoegen en verwijderen geven de hele rij; een update zonder verschil geeft niets', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const rij = { id, naam: 'Proefaanbieder', agb_code: '00000099' };
      await trx.insertInto('aanbieder').values(rij).execute();
      await trx.updateTable('aanbieder').set({ naam: 'Proefaanbieder' }).where('id', '=', id).execute();
      await trx.deleteFrom('aanbieder').where('id', '=', id).execute();
      expect((await geschiedenis(trx, 'aanbieder')).map(({ soort, oud, nieuw }) => ({ soort, oud, nieuw }))).toEqual([
        { soort: 'toevoegen', oud: null, nieuw: { ...rij, laatste_dag: null } },
        { soort: 'verwijderen', oud: { ...rij, laatste_dag: null }, nieuw: null },
      ]);
      expect((await audit(trx, 'aanbieder')).map((a) => a.handeling)).toEqual(['toevoegen', 'verwijderen']);
    });
  });

  it('met actor en doel uit de transactie: de medewerker als actor; een ander doel weigert', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await stelIn(trx, `bram-${run}`, 'inrichting beheren');
      await trx.updateTable('gemeente_instelling').set({ gemeentecode: '0001' }).execute();
      expect(await geschiedenis(trx, 'gemeente_instelling')).toMatchObject([
        { actor: `bram-${run}`, actortype: 'medewerker' },
      ]);
      expect(await audit(trx, 'gemeente_instelling')).toMatchObject([
        { actor: `bram-${run}`, actortype: 'medewerker', doel: 'inrichting beheren' },
      ]);
      await stelIn(trx, `bram-${run}`, 'toegang inrichten');
      expect(
        String(
          await probeer(trx, () => trx.updateTable('gemeente_instelling').set({ gemeentecode: '0002' }).execute()),
        ),
      ).toMatch(/ander doel dan inrichting beheren/);
    });
  });

  it('een andere rol met schrijfrecht: zonder actor een fout, en met actor mag ze de schrijffunctie niet aanroepen', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const rol = `proefrol_${run}`;
      // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- een rolnaam die deze test zelf maakt, geen invoer
      await sql`create role ${sql.id(rol)} nologin`.execute(trx);
      // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- een rolnaam die deze test zelf maakt, geen invoer
      await sql`grant select, update on voorziening to ${sql.id(rol)}`.execute(trx);
      // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- een rolnaam die deze test zelf maakt, geen invoer
      await sql`set local role ${sql.id(rol)}`.execute(trx);
      const wijzig = () => trx.updateTable('voorziening').set({ naam: 'Anders' }).execute();
      expect(String(await probeer(trx, wijzig))).toMatch(/zonder actor: alleen de beheerrol/);
      await stelIn(trx, 'iemand', 'inrichting beheren');
      expect(String(await probeer(trx, wijzig))).toMatch(/permission denied for function inrichting_schrijven/);
      await sql`reset role`.execute(trx);
    });
  });

  it('geen enkele rol van de toepassing leest of schrijft de geschiedenis; alleen het beheer kan bij de schrijffunctie', async () => {
    const rollen = async (recht: ReturnType<typeof sql<boolean>>) =>
      (
        await sql<{ rol: string }>`select r.rolname as rol from pg_roles r
          where r.rolname like '%\\_vlietdorp' and not r.rolsuper and ${recht}`.execute(db)
      ).rows.map((r) => r.rol);
    expect(
      await rollen(
        sql<boolean>`has_table_privilege(r.oid, 'inrichting_geschiedenis', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')`,
      ),
    ).toEqual([]);
    // Sinds migratie 0075 kiest de beheerder welk team nieuwe zaken krijgt; de functie werkt alleen binnen een trigger (hieronder).
    expect(
      await rollen(
        sql<boolean>`has_function_privilege(r.oid, 'inrichting_schrijven(text, text, text, text, text, text, jsonb, jsonb)', 'EXECUTE')`,
      ),
    ).toEqual(['teambeheer_vlietdorp']);
  });

  it('de schrijffunctie werkt alleen vanuit de trigger, ook voor de beheerrol', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const fout = await probeer(trx, () =>
        sql`select inrichting_schrijven('aanbieder', 'x', 'verwijderen', 'nep', 'beheer', 'inrichting beheren', '{}'::jsonb, null)`.execute(
          trx,
        ),
      );
      expect(String(fout)).toMatch(/alleen de trigger/);
    });
  });

  it.each([
    ['wijzigen', 'update inrichting_geschiedenis set soort = soort', /de geschiedenis groeit alleen/],
    ['verwijderen', 'delete from inrichting_geschiedenis', /de geschiedenis groeit alleen/],
    ['legen', 'truncate inrichting_geschiedenis', /de geschiedenis groeit alleen/],
    ['een tabel met inrichting legen', 'truncate voorziening cascade', /legen van .* kan niet/],
  ])('%s weigert, ook voor de beheerrol', async (_soort, opdracht, melding) => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(String(await probeer(trx, () => voerUit(trx, [opdracht])))).toMatch(melding);
    });
  });

  it('down haalt alles weg; up geeft elke rij een beginstand, zonder auditregel, en nog eens up voegt niets toe', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      // De view van migratie 0077 leest deze geschiedenis; terug gaat altijd in omgekeerde volgorde.
      // Terug van achteren naar voren: een berekening wijst naar haar parameters (migratie 0094).
      await sql`truncate inkomensaanvraag, draagkrachtperiode, betaalopdracht cascade`.execute(trx);
      // Een andere test kan voor zijn eigen team iets hebben gepland (LES-0011).
      await sql`delete from verdeelregel where geldt_van > now()`.execute(trx);
      await wijkteamTerug(trx);
      await beleidsvoorstellenTerug(trx);
      await m0122.down(trx);
      await m0121.down(trx);
      await m0120.down(trx);
      await m0119.down(trx);
      await m0117.down(trx);
      await m0116.down(trx);
      await m0115.down(trx);
      await m0112.down(trx);
      await m0110.down(trx);
      await m0109.down(trx);
      await m0108.down(trx);
      await m0107.down(trx);
      await m0106.down(trx);
      await m0105.down(trx);
      await m0103.down(trx);
      await m0102.down(trx);
      await m0101.down(trx);
      await m0100.down(trx);
      await m0099.down(trx);
      await m0098.down(trx);
      await m0097.down(trx);
      await m0096.down(trx);
      await m0094.down(trx);
      await m0088.down(trx);
      await m0078.down(trx);
      await m0077.down(trx);
      await m0065.down(trx);
      const rij = { id, naam: 'Van vóór de migratie', agb_code: '00000099' };
      await trx.insertInto('aanbieder').values(rij).execute();
      await m0065.up(trx);
      await m0065.up(trx);

      const over = trx.selectFrom('inrichting_geschiedenis').selectAll();
      expect(await over.where('object', '=', id).execute()).toEqual([
        {
          id: expect.any(String),
          soort: 'beginstand',
          tijdstip: null,
          actor: null,
          actortype: null,
          tabel: 'aanbieder',
          object: id,
          oud: null,
          nieuw: { ...rij, laatste_dag: null },
        },
      ]);
      const instelling = await over.where('tabel', '=', 'gemeente_instelling').execute();
      expect(instelling).toMatchObject([{ soort: 'beginstand', object: 'gemeente_instelling' }]);
      expect(await audit(trx, 'aanbieder')).toEqual([]);

      await trx.updateTable('aanbieder').set({ naam: 'Anders' }).where('id', '=', id).execute();
      expect((await geschiedenis(trx, 'aanbieder')).at(-1)).toMatchObject({ soort: 'wijzigen', oud: rij });
    });
  });
});
