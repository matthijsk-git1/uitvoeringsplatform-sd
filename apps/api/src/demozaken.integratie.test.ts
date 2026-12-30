import { type Kysely, sql } from 'kysely';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Schema } from './database/schema.js';
import { type Gebeurtenis, parseSoort, tellerVan } from './gebruik/domain/gebruik.js';
import { perMaand } from './gebruik/domain/maandoverzicht.js';
import { terugblikOp, terugblikVanaf, type Traject } from './doorlooptijd/domain/terugblik.js';
import { leesAfgerondeAanvragen as vanInkomen } from './inkomen/adapters/database/afgeronde-aanvragen-lezen.js';
import { WACHT_OP_PER_STAP as WACHT_OP_INKOMEN } from './inkomen/domain/stap.js';
import * as inkomen from './inkomen/domain/verloop.js';
import { leesAfgerondeAanvragen as vanJeugd } from './jeugd/adapters/database/afgeronde-aanvragen-lezen.js';
import { WACHT_OP_PER_STAP as WACHT_OP_JEUGD } from './jeugd/domain/stap.js';
import * as jeugd from './jeugd/domain/verloop.js';
import { kalenderdatum } from './kalender/domain/kalenderdatum.js';
import { vandaagInNederland } from './klok.js';
import { beheerdatabase } from './testhulp/jeugd.testhulp.js';
import { leesAfgerondeZaken as vanWmo } from './wmo-melding/adapters/database/afgeronde-zaken-lezen.js';
import { WACHT_OP_PER_STAP as WACHT_OP_WMO } from './wmo-melding/domain/stap.js';
import * as wmo from './wmo-melding/domain/verloop.js';

// De afgeronde demozaken van `pnpm lokaal` (infra/demo/afgeronde-zaken.sql) passen bij het datamodel en geven in elk domein een terugblik (R-086).
// Idem het gebruik van de schermen (infra/demo/schermgebruik.sql, R-087). Alles in één transactie die terugrolt: er blijft niets van achter.
const vandaag = vandaagInNederland();
const vanaf = terugblikVanaf(vandaag);
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(() => db.destroy());

class Terug extends Error {}

it('de demo heeft in elk domein genoeg afgeronde zaken voor een terugblik, en een nieuwe start zet er niets bij', async () => {
  const demo = await readFile(new URL('../../../infra/demo/afgeronde-zaken.sql', import.meta.url), 'utf8');
  const terug = db.transaction().execute(async (trx) => {
    await sql`insert into team (id, naam, domein) values ('demo-noord', 'Team Noord', 'wmo'), ('jeugd', 'Team Jeugd', 'jeugd'),
      ('inkomen', 'Team Inkomen', 'inkomen') on conflict (id) do nothing`.execute(trx);
    const lees = async () => ({
      wmo: await vanWmo(trx, ['demo-noord'], vanaf),
      jeugd: await vanJeugd(trx, ['jeugd'], vanaf),
      inkomen: await vanInkomen(trx, ['inkomen'], vanaf),
    });
    const aantallen = ({ wmo: w, jeugd: j, inkomen: i }: Awaited<ReturnType<typeof lees>>) =>
      [w.besluiten, w.antwoorden, j.besluiten, j.antwoorden, i.besluiten, i.betalingen].map((rijen) => rijen.length);
    // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vast bestand uit de repository, geen invoer
    const zetDemoNeer = () => sql.raw(demo).execute(trx);
    const eerst = aantallen(await lees());
    await zetDemoNeer();
    const met = await lees();
    expect(aantallen(met).map((n, i) => n - (eerst[i] ?? 0))).toEqual([8, 7, 6, 6, 6, 0]);
    await zetDemoNeer();
    expect(aantallen(await lees())).toEqual(aantallen(met));

    const duur = <S extends string>(
      besluiten: Traject<S>[],
      daarna: Traject<S>[],
      wachtOp: Readonly<Record<S, string>>,
      stappen: readonly S[],
    ) => {
      const { geheel, stappen: perStap } = terugblikOp(besluiten, daarna, wachtOp, vandaag);
      return [geheel, ...stappen.map((s) => perStap.get(s) ?? null)].map((d) => d !== null && d.meestal > 0);
    };
    expect(
      duur(
        met.wmo.besluiten.map(wmo.trajectTotBesluit),
        met.wmo.antwoorden.map((a) => wmo.trajectAntwoord(a.bekendOp, a.goedgekeurdOp)),
        WACHT_OP_WMO,
        ['toewijzen', 'onderzoek', 'aanvraag', 'voorbereiden', 'toetsen', 'vaststellen', 'antwoord'],
      ),
    ).toEqual(Array(8).fill(true));
    expect(
      duur(
        met.jeugd.besluiten.map(jeugd.trajectTotBesluit),
        met.jeugd.antwoorden.map((a) => jeugd.trajectAntwoord(a.bekendOp, a.goedgekeurdOp)),
        WACHT_OP_JEUGD,
        ['toewijzen', 'voorbereiden', 'vaststellen', 'antwoord'],
      ),
    ).toEqual(Array(5).fill(true));
    expect(
      duur(met.inkomen.besluiten.map(inkomen.trajectTotBesluit), [], WACHT_OP_INKOMEN, [
        'toewijzen',
        'voorbereiden',
        'vaststellen',
      ]),
    ).toEqual(Array(4).fill(true));
    throw new Terug();
  });
  await expect(terug).rejects.toThrow(Terug);
});

it('de demo telt het gebruik van de schermen, met genoeg consulenten (R-087)', async () => {
  const demo = await readFile(new URL('../../../infra/demo/schermgebruik.sql', import.meta.url), 'utf8');
  const terug = db.transaction().execute(async (trx) => {
    // Twee keer: elke start van `pnpm lokaal` voert het opnieuw uit.
    for (let keer = 0; keer < 2; keer += 1) {
      // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vast bestand uit de repository, geen invoer
      await sql.raw(demo).execute(trx);
    }
    const { gebruik_tellen } = await trx
      .selectFrom('gemeente_instelling')
      .select('gebruik_tellen')
      .executeTakeFirstOrThrow();
    expect(gebruik_tellen).toBe(true);
    const tellers = await trx.selectFrom('gebruiksteller').selectAll().execute();
    for (const { soort, onderwerp, bij } of tellers) {
      // Elke naam staat op de lijst: een andere telt in het echt nooit mee.
      const gebeurtenis =
        soort === 'geopend' ? { soort, scherm: onderwerp } : { soort, formulier: onderwerp, ...(bij ? { bij } : {}) };
      expect(tellerVan(gebeurtenis as Gebeurtenis)?.teller).toEqual({ soort, onderwerp, bij });
    }
    const maanden = perMaand(tellers.map((t) => ({ ...t, week: kalenderdatum(t.week), soort: parseSoort(t.soort) })));
    expect(maanden.length).toBeGreaterThanOrEqual(2);
    const besluit = maanden[1]?.formulieren.find((f) => f.formulier === 'besluit');
    expect(besluit).toMatchObject({ stoptBij: 'motivering', tegengehoudenDoor: 'niet compleet' });
    throw new Terug();
  });
  await expect(terug).rejects.toBeInstanceOf(Terug);
});
