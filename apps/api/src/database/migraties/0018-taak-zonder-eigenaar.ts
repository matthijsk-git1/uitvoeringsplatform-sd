import { type Kysely, sql } from 'kysely';

// De taak bewaart geen eigenaar en status meer (ADR-0029, aanvulling 2026-11-12; R-010; issue #166). Sinds
// ADR-0029 worden ze afgeleid: de eigenaar van een open taak is de consulent aan wie de melding nu is
// toegewezen, van een afgehandelde taak wie haar afhandelde; de status volgt uit `taakafhandeling`. Niets
// leest de kolommen nog. Alleen de taak `overdracht` vulde ze; die met `open`.
//
// Eerst de controle: voor elke taak met een opgeslagen eigenaar moet de eigenaar ook af te leiden zijn, zoals
// `taakVan` in domain/taak.ts dat doet. Lukt dat niet (een open taak bij een melding zonder toewijzing), dan
// faalt de migratie met de interne ID's van taak en melding en verandert er niets. Een opgeslagen eigenaar die
// afwijkt van de afgeleide is verwacht, na een tweede herverdeling; die tellen we alleen.

/** Hoeveel taken de foutmelding hoogstens noemt. */
const HOOGSTENS_GENOEMD = 20;

/**
 * Faalt als een taak met een opgeslagen eigenaar geen afgeleide eigenaar heeft; geeft anders het aantal taken
 * waarvan de opgeslagen eigenaar afwijkt van de afgeleide.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function controleerEigenaren(db: Kysely<any>): Promise<{ afwijkend: number }> {
  const afgeleid = sql`coalesce(taakafhandeling.afgehandeld_door, melding.toegewezen_aan)`;
  const zonder = await sql<{ taak: string; melding: string; aantal: string }>`
    select taak.id as taak, taak.melding, count(*) over () as aantal
    from taak
    join melding on melding.id = taak.melding
    left join taakafhandeling on taakafhandeling.taak = taak.id
    where taak.eigenaar is not null and ${afgeleid} is null
    order by taak.id
    limit ${HOOGSTENS_GENOEMD}`.execute(db);
  const eerste = zonder.rows[0];
  if (eerste !== undefined) {
    const genoemd = zonder.rows.map((r) => `${r.taak} (melding ${r.melding})`).join(', ');
    const meer = Number(eerste.aantal) > zonder.rows.length ? ', ...' : '';
    throw new Error(
      `migratie 0018: ${eerste.aantal} taken met een opgeslagen eigenaar hebben geen afgeleide eigenaar, ` +
        `want de melding heeft geen toewijzing. Er is niets veranderd. Taken: ${genoemd}${meer}`,
    );
  }
  const telling = await sql<{ aantal: string }>`
    select count(*) as aantal
    from taak
    join melding on melding.id = taak.melding
    left join taakafhandeling on taakafhandeling.taak = taak.id
    where taak.eigenaar is not null and taak.eigenaar <> ${afgeleid}`.execute(db);
  return { afwijkend: Number(telling.rows[0]?.aantal ?? 0) };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie controleerEigenaren()
export async function up(db: Kysely<any>): Promise<void> {
  const { afwijkend } = await controleerEigenaren(db);
  const database = (await sql<{ naam: string }>`select current_database() as naam`.execute(db)).rows[0]?.naam;
  console.log(
    `${database}: migratie 0018: ${afwijkend} taken met een opgeslagen eigenaar die afwijkt van de afgeleide ` +
      '(verwacht na een tweede herverdeling; de afgeleide geldt)',
  );

  await db.schema.alterTable('taak').dropConstraint('taak_compleet_per_soort').execute();
  await db.schema
    .alterTable('taak')
    .addCheckConstraint(
      'taak_compleet_per_soort',
      sql`(soort = 'mogelijke dubbele persoon' and persoon is not null and kandidaat is not null)
        or soort = 'overdracht'
        or (soort = 'correctieverzoek' and correctieverzoek is not null)`,
    )
    .execute();
  await db.schema.dropIndex('taak_eigenaar').execute();
  await db.schema.alterTable('taak').dropColumn('status').dropColumn('eigenaar').execute();
}

// Terug naar de stand van migratie 0013: de kolommen weer erbij, gevuld met de afgeleide eigenaar en `open`
// voor elke taak `overdracht`. Heeft zo'n taak geen afgeleide eigenaar, dan weigert de check en faalt down.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie controleerEigenaren()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.alterTable('taak').addColumn('eigenaar', 'text').addColumn('status', 'text').execute();
  await sql`
    update taak set
      eigenaar = coalesce(
        (select afgehandeld_door from taakafhandeling where taakafhandeling.taak = taak.id),
        (select toegewezen_aan from melding where melding.id = taak.melding)
      ),
      status = 'open'
    where soort = 'overdracht'`.execute(db);
  await db.schema.createIndex('taak_eigenaar').on('taak').column('eigenaar').execute();
  await db.schema.alterTable('taak').dropConstraint('taak_compleet_per_soort').execute();
  await db.schema
    .alterTable('taak')
    .addCheckConstraint(
      'taak_compleet_per_soort',
      sql`(soort = 'mogelijke dubbele persoon' and persoon is not null and kandidaat is not null)
        or (soort = 'overdracht' and eigenaar is not null and status = 'open')
        or (soort = 'correctieverzoek' and correctieverzoek is not null and eigenaar is null and status is null)`,
    )
    .execute();
}
