import { type Kysely, sql } from 'kysely';

// Een verdeelregel op een team dat blijft staan, zoals het standaardteam, en na de test weer wat er gold. Weghalen kan niet: een versie die is
// gebruikt, ligt vast (ADR-0027, aanvulling 2026-12-25; AUD-097). Terugzetten is dus een nieuwe versie. Ook voor de acceptatietests (tests/drivers).

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- de acceptatietests kennen een eigen, kleiner schema
type Database = Kysely<any>;

export interface GeldendeRegel {
  readonly id: string;
  readonly versie: number;
  readonly soort: string;
}

/** De hoogste versie van het team; undefined als het nooit een regel had. */
export async function geldendeRegel(db: Database, team: string): Promise<GeldendeRegel | undefined> {
  const { rows } = await sql<GeldendeRegel>`select id, versie, soort from verdeelregel where team = ${team}
    order by versie desc limit 1`.execute(db);
  return rows[0];
}

/** Zet terug wat gold, met dezelfde wijken; gold er niets, dan heeft het team daarna weer geen regel. */
export async function zetRegelTerug(db: Database, team: string, was: GeldendeRegel | undefined): Promise<void> {
  await db.transaction().execute(async (trx) => {
    const nu = await geldendeRegel(trx, team);
    if (nu === undefined || nu.versie === was?.versie || (was === undefined && nu.soort === 'geen')) return;
    const versie = nu.versie + 1;
    await sql`insert into verdeelregel (id, versie, team, soort)
      values (${was?.id ?? nu.id}, ${versie}, ${team}, ${was?.soort ?? 'geen'})`.execute(trx);
    if (was === undefined) return;
    await sql`insert into verdeelregel_wijk (regel, versie, wijkcode, consulent)
      select regel, ${versie}, wijkcode, consulent from verdeelregel_wijk
      where regel = ${was.id} and versie = ${was.versie}`.execute(trx);
  });
}
