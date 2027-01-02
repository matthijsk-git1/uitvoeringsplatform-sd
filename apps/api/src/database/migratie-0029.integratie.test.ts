import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { maakJeugdLeeg } from '../testhulp/jeugd.testhulp.js';
import { geefPogingenEenUitkomst } from '../testhulp/verzendpoging.testhulp.js';
import * as m0029 from './migraties/0029-aanvraag-en-beschikking.js';
import * as m0032 from './migraties/0032-toewijzing-en-uitgaande-wachtrij.js';
import * as m0033 from './migraties/0033-nagebootste-keten.js';
import * as m0034 from './migraties/0034-taak-retourbericht.js';
import * as m0049 from './migraties/0049-jeugdbesluit.js';
import * as m0050 from './migraties/0050-jeugdkennisgeving.js';
import * as m0052 from './migraties/0052-jeugdtoewijzing-aan-aanbieder.js';
import * as m0055 from './migraties/0055-ketenverzender-leest-tot-aangenomen.js';
import * as m0058 from './migraties/0058-jeugdbesluit-per-post.js';
import * as m0059 from './migraties/0059-beschikking-per-post.js';
import * as m0061 from './migraties/0061-aanvraag-intrekken.js';
import * as m0071 from './migraties/0071-jeugdtoewijzing-zelf-afronden.js';
import * as m0072 from './migraties/0072-verzendpoging-zonder-uitkomst.js';
import * as m0073 from './migraties/0073-jeugdbesluit-terugsturen.js';
import * as m0117 from './migraties/0117-ondertekening-met-ingangsdag.js';
import * as m0118 from './migraties/0118-aanbieding-op-aanbod.js';
import * as m0119 from './migraties/0119-aanbod-met-ingangsdag.js';
import * as m0122 from './migraties/0122-controle.js';
import * as m0130 from './migraties/0130-reactie-en-uitstel.js';
import * as m0133 from './migraties/0133-aanvulling-en-niet-behandelen.js';
import * as m0135 from './migraties/0135-doorsturen-en-sluiten.js';
import { controlesVandaag } from '../controle/adapters/database/controle-lezen.js';
import { leesOndertekening } from '../ondertekening/adapters/database/ondertekening-lezen.js';
import type { Schema } from './schema.js';

// Migratie 0029 (R-025, R-028, R-029, R-030; ADR-0037, optie 2A en 4A): de tabellen van aanvraag en beschikking en de
// instelling per gemeente. Wat de database zelf afdwingt, wat elke rol mag, en dat up herhaalbaar is (LES-0014). Als
// beheerrol in één transactie die altijd teruggaat (LES-0011). Synthetische ID's.
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-0029-${run}`;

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

/** Per rol en tabel welke rechten de rol heeft, als `S`, `I`, `U`, `D` en `T`. */
async function rechten(trx: Transaction<Schema>, rol: string, tabellen: readonly string[]) {
  const { rows } = await sql<{ tabel: string; rechten: string }>`
    select t as tabel, string_agg(left(p, 1), '' order by o) filter (where has_table_privilege(${rol}, t, p)) as rechten
    from unnest(${tabellen}::text[]) t,
      unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) with ordinality as x(p, o)
    group by t`.execute(trx);
  return Object.fromEntries(rows.map((r) => [r.tabel, r.rechten ?? '']));
}

const GROEIT = ['aanvraag', 'conceptbeschikking', 'aanbieding', 'toets', 'beschikking'] as const;
const INSTELLING = ['gemeente_instelling', 'voorziening'] as const;

/** Een melding, alleen binnen de transactie. */
async function melding(trx: Transaction<Schema>, naam: string): Promise<string> {
  const team = await trx.selectFrom('team').select('id').executeTakeFirstOrThrow();
  const meldingId = id(naam);
  await trx
    .insertInto('melding')
    .values({ id: meldingId, meldingsdatum: '2027-01-11', team: team.id, toegewezen_aan: null })
    .execute();
  return meldingId;
}

/** Een aanvraag via het portaal op 2027-02-08 om 10:15 Nederlandse tijd (GC-144); geeft haar ID. */
async function aanvraag(trx: Transaction<Schema>, naam: string): Promise<string> {
  const aanvraagId = id(naam);
  await trx
    .insertInto('aanvraag')
    .values({
      id: aanvraagId,
      melding: await melding(trx, `M-${naam}`),
      voorziening: 'hulp-bij-het-huishouden',
      aanvraagdatum: '2027-02-08',
      weg: 'portaal',
      ontvangen_op: '2027-02-08T09:15:00Z',
    })
    .execute();
  return aanvraagId;
}

const concept = (trx: Transaction<Schema>, aanvraagId: string, volgnummer: number) =>
  trx
    .insertInto('conceptbeschikking')
    .values({
      aanvraag: aanvraagId,
      volgnummer,
      motivering: 'Synthetische motivering.',
      ingangsdatum: '2027-03-01',
      einddatum: '2027-08-31',
      omvang_volume: 3,
      omvang_eenheid: 'uur',
      omvang_frequentie: 'per week',
      opgeslagen_door: 'C-15',
      opgeslagen_op: '2027-02-09T09:00:00Z',
    })
    .execute();

const bied = (trx: Transaction<Schema>, aanvraagId: string, volgnummer: number) =>
  trx
    .insertInto('aanbieding')
    .values({ aanvraag: aanvraagId, volgnummer, aangeboden_door: 'C-15', aangeboden_op: '2027-02-09T10:00:00Z' })
    .execute();

describe('migratie 0029: aanvraag en beschikking', () => {
  it('de app-rol voegt alleen toe aan de vijf tabellen en leest de instelling; de kennisgever niets, het beheer alleen de inrichting', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const alle = [...GROEIT, ...INSTELLING];
      expect(await rechten(trx, 'app_vlietdorp', alle)).toEqual({
        aanvraag: 'SI',
        conceptbeschikking: 'SI',
        aanbieding: 'SI',
        toets: 'SI',
        beschikking: 'SI',
        gemeente_instelling: 'S',
        voorziening: 'S',
      });
      const niets = Object.fromEntries(alle.map((t) => [t, '']));
      expect(await rechten(trx, 'kennisgever_vlietdorp', alle)).toEqual(niets);
      // Sinds migratie 0078 (AUD-014).
      expect(await rechten(trx, 'teambeheer_vlietdorp', alle)).toEqual({
        ...niets,
        gemeente_instelling: 'S',
        voorziening: 'S',
      });
    });
  });

  it('Vlietdorp toetst altijd, met een synthetische functie en mandaatbesluit, en twee voorzieningen (GC-156)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      // Sinds migratie 0122 staat de toets in `controle`.
      expect((await controlesVandaag(trx))('toets')).toBe(true);
      // Sinds migratie 0117 staan de functie en het mandaatbesluit in `ondertekening`.
      expect(await leesOndertekening(trx, 'wmo')).toEqual({
        functie: 'teammanager Wmo',
        mandaatbesluit: 'Mandaatbesluit Vlietdorp 2026 (synthetisch)',
      });
      // Alleen de voorzieningen uit de inrichting: wat het beheer in een andere test toevoegde, blijft staan (R-075).
      const ingericht = ['begeleiding', 'hulp-bij-het-huishouden'];
      expect(
        await trx.selectFrom('voorziening').selectAll().where('id', 'in', ingericht).orderBy('id').execute(),
      ).toEqual([
        { id: 'begeleiding', naam: 'begeleiding' },
        { id: 'hulp-bij-het-huishouden', naam: 'hulp bij het huishouden' },
      ]);
    });
  });

  it('de instelling is één rij, met de toets altijd of nooit; functie en mandaatbesluit mogen ontbreken (GC-146)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      // Sinds migratie 0117 staan de functie en het mandaatbesluit in `ondertekening`, en sinds 0122 de toets in `controle`.
      await m0122.down(trx);
      await m0119.down(trx);
      await m0118.down(trx);
      await m0117.down(trx);
      const fout = async (stap: () => Promise<unknown>) => String(await probeer(trx, stap));
      expect(await fout(() => sql`insert into gemeente_instelling (toets) values ('nooit')`.execute(trx))).toMatch(
        /gemeente_instelling_pkey/,
      );
      expect(
        await fout(() => sql`insert into gemeente_instelling (enig, toets) values (false, 'nooit')`.execute(trx)),
      ).toMatch(/gemeente_instelling_een_rij/);
      expect(await fout(() => sql`update gemeente_instelling set toets = 'soms'`.execute(trx))).toMatch(
        /gemeente_instelling_toets_geldig/,
      );
      expect(await fout(() => sql`update gemeente_instelling set mandaatbesluit = ' '`.execute(trx))).toMatch(
        /gemeente_instelling_mandaatbesluit_gevuld/,
      );
      expect(
        await probeer(trx, () =>
          sql`update gemeente_instelling set mandaatbesluit = null, functie = null`.execute(trx),
        ),
      ).toBeUndefined();
    });
  });

  it('een aanvraag: één per melding, een voorziening uit de lijst, en de aanvraagdatum past bij de weg (R-025)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const eerste = await aanvraag(trx, 'A-1');
      const zelfdeMelding = (await trx.selectFrom('aanvraag').select('melding').where('id', '=', eerste).execute())[0]
        ?.melding;
      const nieuw = await melding(trx, 'M-2');
      const voeg = (
        m: string | undefined,
        voorziening: string,
        datum: string,
        weg: string,
        ontvangen: string | null,
        geregistreerd: string | null,
        door: string | null,
      ) =>
        probeer(trx, () =>
          sql`insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op, geregistreerd_op,
                geregistreerd_door)
              values (${id(`A-${randomUUID()}`)}, ${m}, ${voorziening}, ${datum}, ${weg}, ${ontvangen},
                ${geregistreerd}, ${door})`.execute(trx),
        );
      const hh = 'hulp-bij-het-huishouden';

      // PL2: een tweede aanvraag bij dezelfde melding.
      expect(
        String(await voeg(zelfdeMelding, hh, '2027-02-08', 'portaal', '2027-02-08T09:15:00Z', null, null)),
      ).toMatch(/aanvraag_een_per_melding/);
      // PL3: alleen een voorziening uit de lijst; en alleen bij een melding die bestaat.
      expect(
        String(await voeg(nieuw, 'traplift', '2027-02-08', 'portaal', '2027-02-08T09:15:00Z', null, null)),
      ).toMatch(/aanvraag_voorziening_fkey/);
      expect(String(await voeg(id('M-geen'), hh, '2027-02-08', 'portaal', '2027-02-08T09:15:00Z', null, null))).toMatch(
        /aanvraag_melding_fkey/,
      );
      expect(String(await voeg(nieuw, hh, '2027-02-08', 'fax', null, '2027-02-10T09:00:00Z', 'C-15'))).toMatch(
        /aanvraag_weg_geldig/,
      );
      // Portaal: de aanvraagdatum is de dag van ontvangst in Nederlandse tijd. 23:30 UTC op 7 februari is 00:30 op 8
      // februari in Nederland.
      expect(await voeg(nieuw, hh, '2027-02-08', 'portaal', '2027-02-07T23:30:00Z', null, null)).toBeUndefined();
      expect(String(await voeg(nieuw, hh, '2027-02-07', 'portaal', '2027-02-07T23:30:00Z', null, null))).toMatch(
        /aanvraag_compleet_per_weg/,
      );
      expect(String(await voeg(nieuw, hh, '2027-02-08', 'portaal', null, null, null))).toMatch(
        /aanvraag_compleet_per_weg/,
      );
      expect(
        String(await voeg(nieuw, hh, '2027-02-08', 'portaal', '2027-02-08T09:15:00Z', '2027-02-08T09:15:00Z', 'C-15')),
      ).toMatch(/aanvraag_compleet_per_weg/);
      // Registreren (GC-133): de dag van ontvangst, met wie en wanneer; nooit een dag na het registreren.
      expect(await voeg(nieuw, hh, '2027-02-08', 'post', null, '2027-02-10T09:00:00Z', 'C-15')).toBeUndefined();
      expect(await voeg(nieuw, hh, '2027-02-10', 'balie', null, '2027-02-10T09:00:00Z', 'C-15')).toBeUndefined();
      expect(String(await voeg(nieuw, hh, '2027-02-11', 'e-mail', null, '2027-02-10T09:00:00Z', 'C-15'))).toMatch(
        /aanvraag_compleet_per_weg/,
      );
      expect(String(await voeg(nieuw, hh, '2027-02-08', 'post', null, '2027-02-10T09:00:00Z', null))).toMatch(
        /aanvraag_compleet_per_weg/,
      );
      expect(String(await voeg(nieuw, hh, '2027-02-08', 'post', null, null, 'C-15'))).toMatch(
        /aanvraag_compleet_per_weg/,
      );
    });
  });

  it('een conceptbeschikking mag onvolledig zijn; elke versie is een eigen rij (R-028)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const a = await aanvraag(trx, 'A-1');
      await concept(trx, a, 1);
      const voeg = (volgnummer: number, kolommen: Record<string, unknown>) =>
        probeer(trx, () =>
          trx
            .insertInto('conceptbeschikking')
            .values({
              aanvraag: a,
              volgnummer,
              opgeslagen_door: 'C-15',
              opgeslagen_op: '2027-02-09T09:30:00Z',
              ...kolommen,
            })
            .execute(),
        );

      // Onvolledig: alleen wie en wanneer (GC-146).
      expect(await voeg(2, {})).toBeUndefined();
      expect(String(await voeg(1, {}))).toMatch(/conceptbeschikking_pk/);
      expect(String(await voeg(0, {}))).toMatch(/conceptbeschikking_volgnummer_geldig/);
      expect(String(await voeg(2, { ingangsdatum: '2027-03-01', einddatum: '2027-02-28' }))).toMatch(
        /conceptbeschikking_einde_na_ingang/,
      );
      expect(await voeg(2, { ingangsdatum: '2027-03-01', einddatum: '2027-03-01' })).toBeUndefined();
      expect(String(await voeg(2, { omvang_volume: 0 }))).toMatch(/conceptbeschikking_volume_geldig/);
      // Niet via het berichtenverkeer (R-031, OP003): alleen met een reden, en geen reden zonder.
      expect(String(await voeg(2, { niet_via_berichtenverkeer: true }))).toMatch(
        /conceptbeschikking_reden_bij_niet_via_berichtenverkeer/,
      );
      expect(String(await voeg(2, { niet_via_berichtenverkeer: true, reden_niet_via_berichtenverkeer: '  ' }))).toMatch(
        /conceptbeschikking_reden_bij_niet_via_berichtenverkeer/,
      );
      expect(String(await voeg(2, { reden_niet_via_berichtenverkeer: 'Synthetische reden.' }))).toMatch(
        /conceptbeschikking_reden_bij_niet_via_berichtenverkeer/,
      );
      expect(
        await voeg(2, { niet_via_berichtenverkeer: true, reden_niet_via_berichtenverkeer: 'Synthetische reden.' }),
      ).toBeUndefined();
      // Bij een aanvraag die bestaat.
      expect(
        String(
          await probeer(trx, () =>
            trx
              .insertInto('conceptbeschikking')
              .values({
                aanvraag: id('A-geen'),
                volgnummer: 1,
                opgeslagen_door: 'C-15',
                opgeslagen_op: '2027-02-09T09:30:00Z',
              })
              .execute(),
          ),
        ),
      ).toMatch(/conceptbeschikking_aanvraag_fkey/);
    });
  });

  it('aanbieden: een versie die bestaat, hoogstens één keer; toetsen: een aanbieding, hoogstens één keer (R-029)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const a = await aanvraag(trx, 'A-1');
      await concept(trx, a, 1);
      await concept(trx, a, 2);
      const toets = (volgnummer: number, uitkomst: string, reden: string | null) =>
        probeer(trx, () =>
          trx
            .insertInto('toets')
            .values({
              aanvraag: a,
              volgnummer,
              uitkomst,
              reden,
              getoetst_door: 'T-1',
              getoetst_op: '2027-02-09T11:00:00Z',
            })
            .execute(),
        );

      expect(String(await probeer(trx, () => bied(trx, a, 3)))).toMatch(/aanbieding_versie_fk/);
      await bied(trx, a, 1);
      expect(String(await probeer(trx, () => bied(trx, a, 1)))).toMatch(/aanbieding_pk/);

      // Een versie die niet is aangeboden, kan niet getoetst worden.
      expect(String(await toets(2, 'goedgekeurd', null))).toMatch(/toets_aanbieding_fk/);
      // Terugsturen alleen met een reden (GC-149); goedkeuren zonder.
      expect(String(await toets(1, 'teruggestuurd', null))).toMatch(/toets_compleet/);
      expect(String(await toets(1, 'teruggestuurd', '   '))).toMatch(/toets_compleet/);
      expect(String(await toets(1, 'goedgekeurd', 'Synthetische reden.'))).toMatch(/toets_compleet/);
      expect(String(await toets(1, 'afgekeurd', 'Synthetische reden.'))).toMatch(/toets_compleet/);
      expect(await toets(1, 'goedgekeurd', null)).toBeUndefined();
      await trx
        .insertInto('toets')
        .values({
          aanvraag: a,
          volgnummer: 1,
          uitkomst: 'teruggestuurd',
          reden: 'Synthetische reden.',
          getoetst_door: 'T-1',
          getoetst_op: '2027-02-09T11:00:00Z',
        })
        .execute();
      expect(String(await toets(1, 'goedgekeurd', null))).toMatch(/toets_pk/);
    });
  });

  it('een beschikking: één per aanvraag, een aangeboden versie, de dagtekening is de dag van bekendmaken (R-030)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const a = await aanvraag(trx, 'A-1');
      await concept(trx, a, 1);
      await concept(trx, a, 2);
      await bied(trx, a, 1);
      const stelVast = (volgnummer: number, dagtekening: string, bekendgemaaktOp: string) =>
        probeer(trx, () =>
          trx
            .insertInto('beschikking')
            .values({
              aanvraag: a,
              volgnummer,
              inhoud: JSON.stringify({ tekst: 'synthetisch' }),
              sjabloonversie: '1',
              toets: 'altijd',
              dagtekening,
              bekendgemaakt_op: bekendgemaaktOp,
              vastgesteld_door: 'B-1',
            })
            .execute(),
        );

      // Een versie die niet is aangeboden.
      expect(String(await stelVast(2, '2027-02-15', '2027-02-15T10:00:00Z'))).toMatch(/beschikking_aanbieding_fk/);
      // De dagtekening in Nederlandse tijd: 23:30 UTC op 14 februari is 15 februari in Nederland.
      expect(String(await stelVast(1, '2027-02-14', '2027-02-14T23:30:00Z'))).toMatch(/beschikking_kanaal_klopt/);
      expect(await stelVast(1, '2027-02-15', '2027-02-14T23:30:00Z')).toBeUndefined();
      await trx
        .insertInto('beschikking')
        .values({
          aanvraag: a,
          volgnummer: 1,
          inhoud: JSON.stringify({ tekst: 'synthetisch' }),
          sjabloonversie: '1',
          toets: 'altijd',
          dagtekening: '2027-02-15',
          bekendgemaakt_op: '2027-02-15T10:00:00Z',
          vastgesteld_door: 'B-1',
        })
        .execute();
      expect(String(await stelVast(1, '2027-02-15', '2027-02-15T10:00:00Z'))).toMatch(/beschikking_pkey/);
    });
  });

  it('up mag twee keer en laat de instelling staan; down mag twee keer; daarna weer up (LES-0014)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      // Een vraag om een reactie, uitstel (migratie 0130) en een vraag om aanvulling (0133) verwijzen naar de aanvraag; 0133 weigert zolang er niet behandeld is.
      await sql`truncate reactieverzoek, beslisuitstel, aanvulverzoek, conceptbeschikking cascade`.execute(trx);
      // Een product van Jeugd verwijst naar een aanbieder. Als eerste, want hiermee gaat ook migratie 0136 terug.
      await maakJeugdLeeg(trx);
      // Migratie 0135 leest de intrekkingen in een eigen view, voor de tellingen van 0117, 0119 en 0122; terug gaat ze dus als eerste.
      await sql`truncate doorsturing, zaaksluiting`.execute(trx);
      await m0135.down(trx);
      await m0133.down(trx);
      await m0130.down(trx);
      // De migraties 0117 en 0122 vervingen de functie, het mandaatbesluit en de toets die deze migratie neerzet.
      await m0122.down(trx);
      await m0119.down(trx);
      await m0118.down(trx);
      await m0117.down(trx);
      await sql`update gemeente_instelling set gemeentecode = '0029'`.execute(trx);
      const a = await aanvraag(trx, 'A-1');
      await m0029.up(trx);
      await m0029.up(trx);
      // De inhoud blijft: geen tweede rij, geen overschreven instelling, de aanvraag staat er nog.
      expect((await sql`select toets, gemeentecode from gemeente_instelling`.execute(trx)).rows).toEqual([
        { toets: 'altijd', gemeentecode: '0029' },
      ]);
      expect(await trx.selectFrom('aanvraag').select('id').where('id', '=', a).execute()).toHaveLength(1);

      // De toewijzing aan de aanbieder (migratie 0032) verwijst naar de beschikking en de voorziening: die gaat eerst weg.
      // De taak `retourbericht` (migratie 0034) verwijst naar het uitgaande bericht van migratie 0032.
      // Een beschikking per post houdt migratie 0059 tegen.
      await sql`truncate beschikking cascade`.execute(trx);
      // Een ingetrokken aanvraag houdt migratie 0061 tegen.
      await sql`truncate aanvraagintrekking`.execute(trx);
      await geefPogingenEenUitkomst(trx);
      await m0073.down(trx);
      await m0072.down(trx);
      await m0071.down(trx);
      await m0061.down(trx);
      await m0059.down(trx);
      await m0058.down(trx);
      await m0055.down(trx);
      await m0052.down(trx);
      await m0050.down(trx);
      await m0049.down(trx);
      await m0034.down(trx);
      // De aanwijzing voor de nagebootste keten (migratie 0033) verwijst naar de aanvraag.
      await m0033.down(trx);
      await m0032.down(trx);
      await m0029.down(trx);
      await m0029.down(trx);
      const { rows } = await sql<{ aantal: string }>`
        select count(*) as aantal from pg_class where relnamespace = 'public'::regnamespace
          and relname = any(${[...GROEIT, ...INSTELLING]}::text[])`.execute(trx);
      expect(Number(rows[0]?.aantal)).toBe(0);

      await m0029.up(trx);
      expect(await rechten(trx, 'app_vlietdorp', ['aanvraag', 'voorziening'])).toEqual({
        aanvraag: 'SI',
        voorziening: 'S',
      });
      expect((await sql`select toets from gemeente_instelling`.execute(trx)).rows).toEqual([{ toets: 'altijd' }]);
    });
  });
});
