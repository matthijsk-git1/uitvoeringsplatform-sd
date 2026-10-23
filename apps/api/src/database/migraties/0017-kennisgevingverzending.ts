import { type Kysely, sql } from 'kysely';

// De kennisgeving per e-mail (R-021; ADR-0031, aanvulling B3b). Elke poging van de kennisgever is een rij,
// alleen toevoegen; de wachtrij volgt uit de berichten zonder afgeronde poging. Wie het adres leverde, staat
// als verwijzing naar de voorkeur (bewijs van B-007 art. 2:25), zonder het adres nog eens op te slaan.
//
// De kennisgever heeft een eigen rol kennisgever_<gemeente> (aangemaakt door het init-script van postgres):
// hij is de enige met een verbinding naar buiten, dus hij leest van een bericht alleen wie en wanneer (niet de
// inhoud), de voorkeur, en voegt alleen een poging en een auditregel toe. Geen melding, persoon, hulpvraag of
// BSN.
const grants = sql`
  DO $$
  DECLARE
    gemeente text := substring(current_database() from '^gemeente_(.+)$');
    kennisgever text := 'kennisgever_' || gemeente;
  BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = kennisgever) THEN
      RAISE EXCEPTION 'rol % ontbreekt: het init-script van postgres maakt hem bij een leeg volume (pnpm infra:down)',
        kennisgever;
    END IF;
    EXECUTE format('GRANT SELECT (id, persoon, toegankelijk_op) ON bericht TO %I', kennisgever);
    EXECUTE format('GRANT SELECT ON kennisgevingvoorkeur TO %I', kennisgever);
    EXECUTE format('GRANT SELECT, INSERT ON kennisgevingverzending TO %I', kennisgever);
    EXECUTE format('GRANT INSERT ON audit TO %I', kennisgever);
    EXECUTE format('GRANT USAGE ON SEQUENCE audit_id_seq TO %I', kennisgever);
  END
  $$`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('kennisgevingverzending')
    .addColumn('id', 'text', (kolom) => kolom.primaryKey().defaultTo(sql`gen_random_uuid()::text`))
    .addColumn('bericht', 'text', (kolom) => kolom.notNull().references('bericht.id'))
    .addColumn('tijdstip', 'timestamptz', (kolom) => kolom.notNull())
    .addColumn('uitkomst', 'text', (kolom) => kolom.notNull())
    .addColumn('reden', 'text')
    .addColumn('voorkeur', 'text', (kolom) => kolom.references('kennisgevingvoorkeur.id'))
    .addCheckConstraint(
      'kennisgevingverzending_uitkomst_geldig',
      sql`(uitkomst = 'verstuurd' and reden is null and voorkeur is not null)
        or (uitkomst = 'mislukt' and reden = 'mailserver' and voorkeur is not null)
        or (uitkomst = 'niet verstuurd' and reden in ('geen adres', 'afgemeld'))`,
    )
    .execute();
  await db.schema
    .createIndex('kennisgevingverzending_bericht')
    .on('kennisgevingverzending')
    .columns(['bericht', 'tijdstip'])
    .execute();
  // Hoogstens één afgeronde poging per bericht, ook als twee kennisgevers elkaar zouden missen.
  await db.schema
    .createIndex('kennisgevingverzending_afgerond')
    .on('kennisgevingverzending')
    .column('bericht')
    .unique()
    .where(sql.ref('uitkomst'), '<>', 'mislukt')
    .execute();

  await grants.execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('kennisgevingverzending').execute();
}
