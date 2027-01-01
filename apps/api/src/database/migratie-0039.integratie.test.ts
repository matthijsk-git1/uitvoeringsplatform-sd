import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0039 from './migraties/0039-vernietiger-verwijdert.js';
import type { Schema } from './schema.js';

// Migratie 0039 (R-036; ADR-0041, optie 3A): wat de rol vernietiger_<gemeente> mag lezen en verwijderen, per tabel
// en per kolom, en vooral wat niet (LES-0007). Als beheerrol in één transactie die altijd teruggaat (LES-0011). Alle
// ID's zijn verzonnen; er staat geen persoon in.
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const ROL = 'vernietiger_vlietdorp';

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

/** De tabellen van een zaak en van een persoon: alleen daar mag de vernietiger verwijderen. */
const VAN_ZAAK_OF_PERSOON = [
  'aanbieding',
  'aanvraag',
  'bericht',
  'beschikking',
  'betrokkenheid',
  'conceptbeschikking',
  'conceptonderwerp',
  'contactmomentmelding',
  'correctieafhandeling',
  'correctieverzoek',
  'document',
  'documentvrijgave',
  'herkomst',
  'instemming_portaal',
  'kennisgeving_opnieuw_instellen',
  'kennisgevingverzending',
  'kennisgevingvoorkeur',
  'melding',
  'nagebootste_keten_aanwijzing',
  'persoon',
  'reactie',
  'retourbericht',
  'signaal',
  'taak',
  'taakafhandeling',
  'toets',
  'toewijzing',
  'toewijzing_aanbieder',
  'uitgaand_bericht',
  'versieonderwerp',
  'verslag',
  'verslagconcept',
  'verslagversie',
  'verzendpoging',
];

/** De rechten op de hele tabel van migratie 0038: de oordelen, het selectiebesluit, de verklaring en de audit. */
const VAN_0038: Record<string, string> = {
  audit: 'I',
  bewaarcategorie: 'S',
  te_vernietigen_object: 'SID',
  vernietigingsoordeel: 'S',
  vernietigingsverklaring: 'SI',
};

/** Het recht van migratie 0069: tot en met wanneer een voorziening is toegekend (AUD-085). */
const KOLOMMEN_VAN_0069: Record<string, string> = { toewijzing_aanbieder: 'einddatum' };

/** De rechten van migratie 0059: de dag waarop een beschikking per post is bekendgemaakt. */
const VAN_0059: Record<string, string> = { beschikking_verzending: 'D' };
const KOLOMMEN_VAN_0059: Record<string, string> = {
  beschikking: 'kanaal',
  beschikking_verzending: 'aanvraag,verzonden_op',
};

/** De rechten van migratie 0061: de intrekking van een aanvraag, die de vernietiger met de zaak verwijdert. */
const VAN_0061: Record<string, string> = { aanvraagintrekking: 'D' };
const KOLOMMEN_VAN_0061: Record<string, string> = { aanvraagintrekking: 'aanvraag' };

/** De rechten van migratie 0129 en 0130: is het besluit een toekenning, en wat de vernietiger met de zaak verwijdert (R-088, R-089). */
const VAN_0130: Record<string, string> = { beslisuitstel: 'D', reactie_op_verzoek: 'D', reactieverzoek: 'D' };
/** En die van migratie 0133: de vraag om aanvulling en wat er binnenkwam (R-090). */
const VAN_0133: Record<string, string> = { aanvulontvangst: 'D', aanvulverzoek: 'D' };
/** En die van migratie 0135: het doorsturen, sluiten en heropenen (R-091, R-092). */
const VAN_0135: Record<string, string> = { doorsturing: 'D', zaaksluiting: 'D' };
const KOLOMMEN_VAN_0135: Record<string, string> = { doorsturing: 'melding', zaaksluiting: 'melding' };
const KOLOMMEN_VAN_0133: Record<string, string> = { aanvulontvangst: 'aanvraag', aanvulverzoek: 'aanvraag' };
const KOLOMMEN_VAN_0130: Record<string, string> = {
  beslisuitstel: 'aanvraag',
  reactie_op_verzoek: 'aanvraag',
  reactieverzoek: 'aanvraag',
};

/** De tabellen van Inkomen en van een betaling: de rechten van migratie 0114, met een eigen test. Hier telt alleen de rest. */
const zonderInkomen = (rechten: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(rechten).filter(
      ([tabel]) => !/^(inkomen|betaal|betaling_|gevonden_betaling|gesloten_inkomen)/.test(tabel),
    ),
  );

/** Per tabel de kolommen die de vernietiger mag lezen zonder de hele tabel te mogen lezen. */
const LEESBARE_KOLOMMEN: Record<string, string> = {
  aanbieding: 'aanvraag',
  aanvraag: 'id,melding',
  aanvulontvangst: 'aanvraag',
  aanvulverzoek: 'aanvraag',
  aanvraagintrekking: 'aanvraag',
  audit: 'actortype,doel,gemeente,handeling,id,object_id,objecttype,tijdstip',
  bericht: 'id,melding,persoon',
  beschikking: 'aanvraag,dagtekening,kanaal,uitkomst',
  beschikking_verzending: 'aanvraag,verzonden_op',
  beslisuitstel: 'aanvraag',
  betrokkenheid: 'koppelherkomst,melding,persoon',
  conceptbeschikking: 'aanvraag',
  conceptonderwerp: 'verslag',
  contactmoment: 'persoon',
  contactmomentmelding: 'melding',
  correctieafhandeling: 'verslag',
  correctieverzoek: 'id,persoon,verslag',
  document: 'id,melding,objectsleutel',
  documentvrijgave: 'document',
  doorsturing: 'melding',
  herkomst: 'id',
  instemming_portaal: 'persoon',
  kennisgeving_opnieuw_instellen: 'bericht,persoon',
  kennisgevingverzending: 'bericht,voorkeur',
  kennisgevingvoorkeur: 'id,persoon',
  kysely_migration: 'name',
  melding: 'id,status,team',
  nagebootste_keten_aanwijzing: 'aanvraag',
  persoon: 'bsn_herkomst,gegevens_herkomst,id',
  reactie: 'persoon,verslag',
  reactie_op_verzoek: 'aanvraag',
  reactieverzoek: 'aanvraag',
  retourbericht: 'bericht',
  signaal: 'melding',
  taak: 'id,kandidaat,melding,persoon',
  taakafhandeling: 'taak',
  teamlid: 'rol,team',
  toets: 'aanvraag',
  toewijzing: 'melding',
  toewijzing_aanbieder: 'einddatum,id,melding',
  uitgaand_bericht: 'id,toewijzing',
  versieonderwerp: 'verslag',
  verslag: 'id,melding',
  verslagconcept: 'verslag',
  verslagversie: 'verslag,verstrekt_aan',
  verzendpoging: 'bericht',
  zaaksluiting: 'melding',
};

/** Per tabel in het schema de rechten van de rol op de hele tabel, als `S`, `I`, `U`, `D` en `T`; zonder recht niets. */
async function tabelrechten(trx: Transaction<Schema>, rol: string): Promise<Record<string, string>> {
  const { rows } = await sql<{ tabel: string; rechten: string }>`
    select c.relname as tabel, string_agg(left(p, 1), '' order by o) as rechten
    from pg_class c
    cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) with ordinality as x(p, o)
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and has_table_privilege(${rol}, c.oid, p)
    group by c.relname`.execute(trx);
  return Object.fromEntries(rows.map((r) => [r.tabel, r.rechten]));
}

/**
 * Per tabel de kolommen met dit recht voor de rol, waar ze het recht niet op de hele tabel heeft. Zonder de tabellen van
 * Jeugd en Inkomen: die rechten zijn van migratie 0045, 0089 en 0098, en hun tests toetsen ze.
 */
async function kolomrechten(trx: Transaction<Schema>, rol: string, recht: string): Promise<Record<string, string>> {
  const { rows } = await sql<{ tabel: string; kolommen: string }>`
    select c.relname as tabel, string_agg(a.attname, ',' order by a.attname) as kolommen
    from pg_class c
    join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
      and c.relname not like 'jeugd%' and c.relname not like 'inkomen%'
      and c.relname not like 'draagkracht%'
      and not has_table_privilege(${rol}, c.oid, ${recht})
      and has_column_privilege(${rol}, c.oid, a.attnum, ${recht})
    group by c.relname`.execute(trx);
  return Object.fromEntries(rows.map((r) => [r.tabel, r.kolommen]));
}

/** Voert de opdracht uit als de vernietiger, achter een savepoint; geeft de fout als tekst, of undefined. */
async function alsVernietiger(trx: Transaction<Schema>, opdracht: string): Promise<string | undefined> {
  await sql`savepoint probeer`.execute(trx);
  await sql`set local role vernietiger_vlietdorp`.execute(trx);
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze test, geen invoer
  const fout = await sql
    .raw(opdracht)
    .execute(trx)
    .then(
      () => undefined,
      (f: unknown) => String((f as Error).message),
    );
  await sql`rollback to savepoint probeer`.execute(trx);
  await sql`reset role`.execute(trx);
  return fout;
}

describe('migratie 0039: wat de vernietiger mag', () => {
  it('verwijderen alleen uit de tabellen van een zaak en van een persoon; verder alleen wat 0038, 0059, 0061 en 0130 gaven', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const verwacht = {
        ...Object.fromEntries(VAN_ZAAK_OF_PERSOON.map((t) => [t, 'D'])),
        ...VAN_0038,
        ...VAN_0059,
        ...VAN_0061,
        ...VAN_0130,
        ...VAN_0133,
        ...VAN_0135,
      };

      expect(zonderInkomen(await tabelrechten(trx, ROL))).toEqual(verwacht);
    });
  });

  it('lezen alleen de kolommen waarop ze zoekt: geen hulpvraag, geen naam, geen BSN, geen adres, geen actor', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(zonderInkomen(await kolomrechten(trx, ROL, 'SELECT'))).toEqual(LEESBARE_KOLOMMEN);
    });
  });

  it('wijzigen mag ze alleen het tijdstip "objecten verwijderd" van een verklaring; toevoegen op geen kolom los', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await kolomrechten(trx, ROL, 'UPDATE')).toEqual({ vernietigingsverklaring: 'objecten_verwijderd_op' });
      expect(await kolomrechten(trx, ROL, 'INSERT')).toEqual({});
    });
  });

  it('geen andere rol krijgt iets van deze migratie', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const voor = Object.fromEntries(
        await Promise.all(
          ['app_vlietdorp', 'kennisgever_vlietdorp', 'teambeheer_vlietdorp', 'ketenverzender_vlietdorp'].map(
            async (rol) => [rol, [await tabelrechten(trx, rol), await kolomrechten(trx, rol, 'SELECT')]] as const,
          ),
        ),
      );
      await m0039.down(trx);
      for (const [rol, rechten] of Object.entries(voor)) {
        expect([await tabelrechten(trx, rol), await kolomrechten(trx, rol, 'SELECT')], rol).toEqual(rechten);
      }
      await m0039.up(trx);
      const { rows } = await sql<{ rol: string }>`
        select r.rolname as rol from pg_roles r
        where r.rolname like '%vlietdorp' and r.rolname <> ${ROL} and not r.rolsuper
          and has_function_privilege(r.oid, 'vergrendel_melding_voor_vernietigen(text)', 'EXECUTE')`.execute(trx);
      expect(rows).toEqual([]);
    });
  });
});

describe('migratie 0039: wat de database de vernietiger weigert', () => {
  const MELDING = 'M-proef-0039';

  async function metMelding(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
    await inTerugdraaiendeTransactie(async (trx) => {
      await trx.insertInto('team').values({ id: 'team-proef-0039', naam: 'Team Proef 0039' }).execute();
      await trx
        .insertInto('melding')
        .values({
          id: MELDING,
          meldingsdatum: '2011-01-11',
          toegewezen_aan: null,
          status: 'afgerond',
          team: 'team-proef-0039',
          hulpvraag: 'Synthetische hulpvraag',
        })
        .execute();
      await stappen(trx);
    });
  }

  it('de lock op de melding gaat via de functie en geeft het team; een onbekende melding geeft niets', async () => {
    await metMelding(async (trx) => {
      await sql`set local role vernietiger_vlietdorp`.execute(trx);
      const bekend = await sql<{ team: string | null }>`
        select vergrendel_melding_voor_vernietigen(${MELDING}) as team`.execute(trx);
      const onbekend = await sql<{ team: string | null }>`
        select vergrendel_melding_voor_vernietigen('M-bestaat-niet-0039') as team`.execute(trx);
      await sql`reset role`.execute(trx);

      expect(bekend.rows).toEqual([{ team: 'team-proef-0039' }]);
      expect(onbekend.rows).toEqual([{ team: null }]);
      const { rows } = await sql<{ modus: string }>`
        select l.mode as modus from pg_locks l
        where l.locktype = 'transactionid' and l.pid = pg_backend_pid() and l.granted`.execute(trx);
      expect(rows.length).toBeGreaterThan(0);
    });
  });

  it.each([
    ['de hulpvraag lezen', `select hulpvraag from melding where id = 'M-proef-0039'`],
    ['een melding zelf vergrendelen', `select id from melding where id = 'M-proef-0039' for update`],
    ['een melding wijzigen', `update melding set status = 'nieuw' where id = 'M-proef-0039'`],
    [
      'een melding toevoegen',
      `insert into melding (id, meldingsdatum, team) values ('M-x', '2011-01-11', 'team-proef-0039')`,
    ],
    ['een naam of een BSN lezen', `select achternaam, bsn from persoon`],
    ['een adres voor de kennisgeving lezen', `select adres from kennisgevingvoorkeur`],
    ['het verslag lezen', `select inhoud from versieonderwerp`],
    ['de inhoud van een bericht aan de aanbieder lezen', `select inhoud from uitgaand_bericht`],
    ['de actor van een auditregel lezen', `select actor from audit`],
    ['een auditregel verwijderen', `delete from audit where object_id = 'M-proef-0039'`],
    ['een auditregel wijzigen', `update audit set doel = 'x' where object_id = 'M-proef-0039'`],
    ['een oordeel verwijderen', `delete from vernietigingsoordeel where zaak = 'M-proef-0039'`],
    [
      'een oordeel toevoegen',
      `insert into vernietigingsoordeel (zaak, oordeel, door, tijdstip, laatste_wijziging) values ('M-proef-0039', 'akkoord', 'x', now(), '2011-02-15')`,
    ],
    ['een verklaring verwijderen', `delete from vernietigingsverklaring where zaak = 'M-proef-0039'`],
    ['een contactmoment verwijderen', `delete from contactmoment where persoon = 'P-x'`],
    ['een team verwijderen', `delete from team where id = 'team-proef-0039'`],
    ['een teamlid verwijderen', `delete from teamlid where team = 'team-proef-0039'`],
    ['een medewerker lezen', `select id from medewerker`],
    ['het selectiebesluit wijzigen', `update bewaarcategorie set bewaartermijn_jaren = 1`],
    ['een tabel legen', `truncate melding cascade`],
  ])('weigert: %s', async (_wat, opdracht) => {
    await metMelding(async (trx) => {
      expect(await alsVernietiger(trx, opdracht)).toMatch(/permission denied/);
    });
  });

  it('de app-rol mag de functie niet aanroepen', async () => {
    await metMelding(async (trx) => {
      await sql`savepoint probeer`.execute(trx);
      await sql`set local role app_vlietdorp`.execute(trx);
      const fout = await sql`select vergrendel_melding_voor_vernietigen(${MELDING})`.execute(trx).then(
        () => undefined,
        (f: unknown) => String((f as Error).message),
      );
      await sql`rollback to savepoint probeer`.execute(trx);
      expect(fout).toMatch(/permission denied/);
    });
  });
});

describe('migratie 0039: herhaalbaar (LES-0014)', () => {
  it('up mag twee keer; down mag twee keer en haalt alleen de rechten van deze migratie weg; daarna weer up', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const na = [await tabelrechten(trx, ROL), await kolomrechten(trx, ROL, 'SELECT')];
      await m0039.up(trx);
      await m0039.up(trx);
      expect([await tabelrechten(trx, ROL), await kolomrechten(trx, ROL, 'SELECT')]).toEqual(na);

      await m0039.down(trx);
      await m0039.down(trx);
      expect(zonderInkomen(await tabelrechten(trx, ROL))).toEqual({
        ...VAN_0038,
        ...VAN_0059,
        ...VAN_0061,
        ...VAN_0130,
        ...VAN_0133,
        ...VAN_0135,
      });
      expect(zonderInkomen(await kolomrechten(trx, ROL, 'SELECT'))).toEqual({
        ...KOLOMMEN_VAN_0059,
        beschikking: 'kanaal,uitkomst',
        ...KOLOMMEN_VAN_0061,
        ...KOLOMMEN_VAN_0069,
        ...KOLOMMEN_VAN_0130,
        ...KOLOMMEN_VAN_0133,
        ...KOLOMMEN_VAN_0135,
      });
      const { rows } = await sql<{ aantal: string }>`
        select count(*) as aantal from pg_proc where proname = 'vergrendel_melding_voor_vernietigen'`.execute(trx);
      expect(Number(rows[0]?.aantal)).toBe(0);

      await m0039.up(trx);
      expect([await tabelrechten(trx, ROL), await kolomrechten(trx, ROL, 'SELECT')]).toEqual(na);
    });
  });

  it('up weigert als de rol van de vernietiger ontbreekt: een volume van vóór migratie 0038', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await sql`alter role vernietiger_vlietdorp rename to vernietiger_vlietdorp_weg`.execute(trx);
      await expect(m0039.up(trx)).rejects.toThrow(/rol vernietiger_vlietdorp ontbreekt/);
    });
  });
});
