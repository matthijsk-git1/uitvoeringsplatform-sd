import { type Kysely, sql } from 'kysely';

// Een verdeelregel op een team dat blijft staan, zoals het standaardteam, en na de test weer wat er gold. Weghalen kan niet: een versie die is
// gebruikt, ligt vast (ADR-0027, aanvulling 2026-12-25; AUD-097). Terugzetten is dus een nieuwe versie. Ook voor de acceptatietests (tests/drivers): Node
// draait dit bestand daar zonder build, dus het importeert niets uit de API en leest de geldende versie zelf (R-076, `domain/verdeelregel.ts`).

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- de acceptatietests kennen een eigen, kleiner schema
type Database = Kysely<any>;

export interface GeldendeRegel {
  readonly id: string;
  readonly versie: number;
  readonly soort: string;
}

const VANDAAG = sql`(now() at time zone 'Europe/Amsterdam')::date`;

/** Wat er vandaag voor het team geldt; undefined als het nog nooit een regel had. */
export async function geldendeRegel(db: Database, team: string): Promise<GeldendeRegel | undefined> {
  const { rows } = await sql<GeldendeRegel>`select r.id, r.versie, r.soort from verdeelregel r
    where r.team = ${team} and (r.geldt_van is null or r.geldt_van <= ${VANDAAG}) and not r.ingetrokken
      and not exists (select from verdeelregel h
        where h.team = r.team and h.geldt_van is not distinct from r.geldt_van and h.versie > r.versie)
    order by r.geldt_van desc nulls last limit 1`.execute(db);
  return rows[0];
}

/**
 * Legt een nieuwe versie vast die meteen geldt, en geeft haar nummer. Kreeg het team ooit een ingangsdag, zoals van de beheerder (R-076), dan gaat ze
 * vandaag in: een versie zonder ingangsdag geldt vanaf het begin, en verliest dan van de andere. Anders heeft ze er geen, zoals wat er altijd al stond.
 */
export async function legRegelVast(db: Database, team: string, regel: { id: string; soort: string }): Promise<number> {
  const { rows } = await sql<{ versie: number }>`insert into verdeelregel (id, versie, team, soort, geldt_van)
    select ${regel.id}, coalesce(max(versie), 0) + 1, ${team}, ${regel.soort}, case when bool_or(geldt_van is not null) then ${VANDAAG} end
    from verdeelregel where team = ${team} returning versie`.execute(db);
  const versie = rows[0]?.versie;
  if (versie === undefined) throw new Error(`Geen verdeelregel vastgelegd voor team ${team}`);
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
