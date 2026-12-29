import { type Kysely, sql } from 'kysely';
import { vandaagInNederland } from '../klok.js';
import { regelversies } from '../wmo-melding/adapters/database/verdeelregel-lezen.js';
import { geldendeVersie, hoogsteVersie } from '../wmo-melding/domain/verdeelregel.js';

// Een verdeelregel op een team dat blijft staan, zoals het standaardteam, en na de test weer wat er gold. Weghalen kan niet: een versie die is
// gebruikt, ligt vast (ADR-0027, aanvulling 2026-12-25; AUD-097). Terugzetten is dus een nieuwe versie. Ook voor de acceptatietests (tests/drivers).

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- de acceptatietests kennen een eigen, kleiner schema
type Database = Kysely<any>;

export interface GeldendeRegel {
  readonly id: string;
  readonly versie: number;
  readonly soort: string;
}

/** Wat er vandaag voor het team geldt; undefined als het nog nooit een regel had. */
export async function geldendeRegel(db: Database, team: string): Promise<GeldendeRegel | undefined> {
  const regel = geldendeVersie(await regelversies(db, team), vandaagInNederland());
  return regel && { id: regel.id, versie: regel.versie, soort: regel.soort };
}

/**
 * Legt een nieuwe versie vast die meteen geldt, en geeft haar nummer. Kreeg het team ooit een ingangsdag, zoals van de beheerder (R-076), dan gaat ze
 * vandaag in: een versie zonder ingangsdag geldt vanaf het begin, en verliest dan van de andere. Anders heeft ze er geen, zoals wat er altijd al stond.
 */
export async function legRegelVast(db: Database, team: string, regel: { id: string; soort: string }): Promise<number> {
  const versies = await regelversies(db, team);
  const versie = hoogsteVersie(versies) + 1;
  const geldtVan = versies.some((v) => v.geldtVan !== null) ? vandaagInNederland() : null;
  await sql`insert into verdeelregel (id, versie, team, soort, geldt_van)
    values (${regel.id}, ${versie}, ${team}, ${regel.soort}, ${geldtVan})`.execute(db);
  return versie;
}

/** Zet terug wat gold, met dezelfde wijken; gold er niets, dan heeft het team daarna weer geen regel. */
export async function zetRegelTerug(db: Database, team: string, was: GeldendeRegel | undefined): Promise<void> {
  await db.transaction().execute(async (trx) => {
    const nu = await geldendeRegel(trx, team);
    if (nu === undefined || nu.versie === was?.versie || (was === undefined && nu.soort === 'geen')) return;
    const versie = await legRegelVast(trx, team, { id: was?.id ?? nu.id, soort: was?.soort ?? 'geen' });
    if (was === undefined) return;
    await sql`insert into verdeelregel_wijk (regel, versie, wijkcode, consulent)
      select regel, ${versie}, wijkcode, consulent from verdeelregel_wijk
      where regel = ${was.id} and versie = ${was.versie}`.execute(trx);
  });
}
