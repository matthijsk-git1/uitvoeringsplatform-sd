import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { JEUGDBERICHTSOORTEN } from '../jeugd/application/jeugdbericht.js';
import { AF_TE_SLUITEN_TAKEN } from '../jeugd/domain/taken.js';
import { WOONPLAATS_GRONDEN, WOONPLAATS_UITKOMSTEN } from '../jeugd/domain/woonplaats.js';
import { UITKOMSTEN } from '../kennisgeving/domain/kennisgeving.js';
import { beheerdatabase, maakJeugdLeeg, zetJeugdaanvraagKlaar } from '../testhulp/jeugd.testhulp.js';
import { geefPogingenEenUitkomst } from '../testhulp/verzendpoging.testhulp.js';
import * as m0049 from './migraties/0049-jeugdbesluit.js';
import * as m0050 from './migraties/0050-jeugdkennisgeving.js';
import * as m0052 from './migraties/0052-jeugdtoewijzing-aan-aanbieder.js';
import * as m0055 from './migraties/0055-ketenverzender-leest-tot-aangenomen.js';
import * as m0058 from './migraties/0058-jeugdbesluit-per-post.js';
import * as m0060 from './migraties/0060-alsnog-instemmen.js';
import * as m0071 from './migraties/0071-jeugdtoewijzing-zelf-afronden.js';
import * as m0072 from './migraties/0072-verzendpoging-zonder-uitkomst.js';
import * as m0073 from './migraties/0073-jeugdbesluit-terugsturen.js';
import * as m0117 from './migraties/0117-ondertekening-met-ingangsdag.js';
import * as m0119 from './migraties/0119-aanbod-met-ingangsdag.js';
import type { Schema } from './schema.js';

// Migraties 0049 en 0050 (R-037, R-043 en R-047 in docs/context/jeugd/regels.md; ADR-0031, aanvulling 2026-12-22): de rechten
// per rol, de grenzen van de tabellen, wat de kennisgever via de view ziet, en dat up en down herhaalbaar zijn (LES-0014). Als
// beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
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

const TIJDSTIP = '2027-03-15T10:00:00Z';
const TABELLEN_0049 = [
  'jeugdaanbieding',
  'jeugdbericht',
  'jeugdbesluit',
  'jeugdbesluitconcept',
  'jeugdproduct',
  'jeugdtaakafsluiting',
  'jeugdwoonplaats',
];
const TABELLEN_0050 = ['jeugdbericht_voor_kennisgeving', 'jeugdkennisgeving'];

/** Een aanvraag met ouder en kind, alleen binnen de transactie. */
const aanvraag = (trx: Transaction<Schema>) => zetJeugdaanvraagKlaar(trx, '0049');

const bericht = (trx: Transaction<Schema>, anders: Record<string, unknown> = {}) =>
  trx
    .insertInto('jeugdbericht')
    .values({
      id: 'JB-0049',
      aanvraag: 'JA-0049',
      persoon: 'ouder-0049',
      soort: 'ontvangstbevestiging',
      inhoud: '{}',
      datum: '2027-04-06',
      toegankelijk_op: TIJDSTIP,
      ...anders,
    })
    .execute();

const woonplaats = (trx: Transaction<Schema>, anders: Record<string, unknown> = {}) =>
  trx
    .insertInto('jeugdwoonplaats')
    .values({
      aanvraag: 'JA-0049',
      nummer: 1,
      uitkomst: 'in deze gemeente',
      grond: 'woonadres',
      actor: 'u-proef',
      tijdstip: TIJDSTIP,
      ...anders,
    })
    .execute();

const concept = (trx: Transaction<Schema>, anders: Record<string, unknown> = {}) =>
  trx
    .insertInto('jeugdbesluitconcept')
    .values({
      aanvraag: 'JA-0049',
      versie: 1,
      aanbieder: null,
      motivering: null,
      ingangsdatum: null,
      einddatum: null,
      omvang_volume: null,
      omvang_eenheid: null,
      omvang_frequentie: null,
      actor: 'u-proef',
      tijdstip: TIJDSTIP,
      ...anders,
    })
    .execute();

const poging = (
  trx: Transaction<Schema>,
  uitkomst: string,
  reden: string | null,
  voorkeur: string | null = 'VK-0049',
) =>
  trx
    .insertInto('jeugdkennisgeving')
    .values({ bericht: 'JB-0049', tijdstip: TIJDSTIP, uitkomst, reden, voorkeur })
    .execute();

const voorkeur = (trx: Transaction<Schema>) =>
  sql`insert into kennisgevingvoorkeur (id, persoon, adres, wil_kennisgeving, tijdstip)
    values ('VK-0049', 'ouder-0049', 'olga@example.org', true, ${TIJDSTIP})`.execute(trx);

const inDeView = async (trx: Transaction<Schema>) =>
  trx.selectFrom('jeugdbericht_voor_kennisgeving').selectAll().where('id', '=', 'JB-0049').execute();

describe('migraties 0049 en 0050: het besluit, het bericht en de kennisgeving', () => {
  it('elke rol heeft precies de rechten die ze nodig heeft', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const rechten = async (rol: string) =>
        (
          await sql<{ recht: string }>`
            select t || ':' || lower(p) as recht
            from unnest(${[...TABELLEN_0049, ...TABELLEN_0050]}::text[]) t,
              unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
            where has_table_privilege(${`${rol}_vlietdorp`}, t, p)`.execute(trx)
        ).rows
          .map((r) => r.recht)
          // Hier sorteren: de volgorde van de database hangt af van haar taalinstelling.
          .sort();
      expect(await rechten('app')).toEqual(
        TABELLEN_0049.flatMap((t) => (t === 'jeugdproduct' ? [`${t}:select`] : [`${t}:insert`, `${t}:select`])),
      );
      expect(await rechten('kennisgever')).toEqual([
        'jeugdbericht_voor_kennisgeving:select',
        'jeugdkennisgeving:insert',
        'jeugdkennisgeving:select',
      ]);
      // De producten zijn inrichting; het beheer leest ze sinds migratie 0078 (AUD-014).
      expect(await rechten('teambeheer')).toEqual(['jeugdproduct:select']);
      for (const rol of ['ketenverzender', 'vernietiger']) expect(await rechten(rol), rol).toEqual([]);
    });
  });

  it('de kennisgever leest geen BSN en geen inhoud buiten de view (JG-I4)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await sql`set local role kennisgever_vlietdorp`.execute(trx);
      const vragen = {
        'persoon.bsn': () => trx.selectFrom('persoon').select('bsn').execute(),
        'persoon.geboortedatum': () => trx.selectFrom('persoon').select('geboortedatum').execute(),
        'jeugdbericht.inhoud': () => trx.selectFrom('jeugdbericht').select('inhoud').execute(),
        'jeugdbetrokkenheid.persoon': () => trx.selectFrom('jeugdbetrokkenheid').select('persoon').execute(),
      };
      for (const [kolom, vraag] of Object.entries(vragen)) {
        expect(await foutVan(trx, vraag), kolom).toMatch(/permission denied/);
      }
      expect(await foutVan(trx, () => trx.selectFrom('jeugdbevoegdheid').selectAll().execute())).toMatch(/denied/);
      expect(await foutVan(trx, () => trx.selectFrom('jeugdbericht_voor_kennisgeving').selectAll().execute())).toBe('');
    });
  });

  it('de view noemt een bericht tot er een afgeronde poging is, met de blokkade van nu', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await aanvraag(trx);
      await bericht(trx);
      await voorkeur(trx);
      expect(await inDeView(trx)).toMatchObject([
        {
          aanvraag: 'JA-0049',
          persoon: 'ouder-0049',
          jeugdige: 'kind-0049',
          geboortedatum: '2019-05-01',
          geblokkeerd: false,
        },
      ]);
      const blokkade = (nummer: number, soort: string, reden: string | null) =>
        trx
          .insertInto('jeugdblokkade')
          .values({
            ouder: 'ouder-0049',
            jeugdige: 'kind-0049',
            nummer,
            soort,
            reden,
            aanvraag: 'JA-0049',
            actor: 'u-proef',
            tijdstip: TIJDSTIP,
          })
          .execute();
      await blokkade(1, 'geblokkeerd', 'uitspraak nog niet in de bron');
      expect(await inDeView(trx)).toMatchObject([{ geblokkeerd: true }]);
      await blokkade(2, 'opgeheven', null);
      expect(await inDeView(trx)).toMatchObject([{ geblokkeerd: false }]);

      await poging(trx, 'mislukt', 'gezagsbron');
      expect(await inDeView(trx)).toHaveLength(1);
      await poging(trx, 'niet verstuurd', 'niet meer bevoegd');
      expect(await inDeView(trx)).toEqual([]);
      expect(await foutVan(trx, () => poging(trx, 'verstuurd', null))).toMatch(/jeugdkennisgeving_afgerond/);
    });
  });

  it('een poging kent alleen de redenen die bij haar uitkomst horen', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await aanvraag(trx);
      await bericht(trx);
      await voorkeur(trx);
      const fout = (...rij: [string, string | null, (string | null)?]) => foutVan(trx, () => poging(trx, ...rij));
      expect(UITKOMSTEN).toEqual(['verstuurd', 'mislukt', 'niet verstuurd']);
      expect(await fout('verstuurd', null)).toBe('');
      expect(await fout('mislukt', 'mailserver')).toBe('');
      for (const reden of ['geen adres', 'afgemeld', 'opnieuw instellen']) {
        expect(await fout('niet verstuurd', reden, null), reden).toBe('');
      }
      for (const [uitkomst, reden] of [
        ['verstuurd', 'mailserver'],
        ['mislukt', null],
        ['mislukt', 'niet meer bevoegd'],
        ['niet verstuurd', null],
        ['niet verstuurd', 'gezagsbron'],
        ['iets anders', null],
      ] as const) {
        expect(await fout(uitkomst, reden), `${uitkomst} ${reden}`).toMatch(/uitkomst_geldig/);
      }
    });
  });

  it('woonplaats, bericht en taak kennen precies de waarden van het domein; een aanvraag heeft per soort één bericht', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await aanvraag(trx);
      const fout = (leg: () => Promise<unknown>) => foutVan(trx, leg);
      for (const uitkomst of WOONPLAATS_UITKOMSTEN) expect(await fout(() => woonplaats(trx, { uitkomst }))).toBe('');
      for (const grond of WOONPLAATS_GRONDEN) expect(await fout(() => woonplaats(trx, { grond })), grond).toBe('');
      expect(await fout(() => woonplaats(trx, { uitkomst: 'onbekend' }))).toMatch(/uitkomst_geldig/);
      expect(await fout(() => woonplaats(trx, { grond: 'gevoel' }))).toMatch(/grond_geldig/);
      // Zonder datum als de zaak zonder besluit eindigt: daar begint geen termijn (`migratie-0062` en `migratie-0136.integratie.test.ts`).
      const ZONDER_DATUM: readonly string[] = ['aanvraag ingetrokken', 'doorgestuurd', 'zaak gesloten'];
      for (const soort of JEUGDBERICHTSOORTEN) {
        const datum = ZONDER_DATUM.includes(soort) ? { datum: null } : {};
        expect(await fout(() => bericht(trx, { soort, ...datum })), soort).toBe('');
      }
      expect(await fout(() => bericht(trx, { soort: 'verslag' }))).toMatch(/soort_geldig/);
      const taak = (naam: string) => () =>
        trx
          .insertInto('jeugdtaakafsluiting')
          .values({ aanvraag: 'JA-0049', taak: naam, tijdstip: TIJDSTIP, actor: 'u-proef' })
          .execute();
      // Twee taken vragen er iets bij: `toewijzing` een taakrij (`migratie-0052.integratie.test.ts`) en een laat antwoord een aantal
      // (`migratie-0053.integratie.test.ts`).
      for (const naam of AF_TE_SLUITEN_TAKEN.filter((t) => t !== 'toewijzing' && t !== 'retourbericht na sluiten'))
        expect(await fout(taak(naam)), naam).toBe('');
      expect(await fout(taak('andere ouder'))).toMatch(/taak_geldig/);
      await bericht(trx);
      expect(await fout(() => bericht(trx, { id: 'JB-0049-2' }))).toMatch(/een_per_soort/);
    });
  });

  it('een concept: leeg mag, een einde vóór het begin en een onbekende eenheid niet', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await aanvraag(trx);
      const fout = (anders: Record<string, unknown>) => foutVan(trx, () => concept(trx, anders));
      expect(await fout({})).toBe('');
      expect(await fout({ ingangsdatum: '2027-04-02', einddatum: '2027-04-01' })).toMatch(/einde_na_ingang/);
      expect(await fout({ omvang_volume: 0 })).toMatch(/volume_geldig/);
      expect(await fout({ omvang_eenheid: 'kilometer' })).toMatch(/eenheid_geldig/);
      expect(await fout({ omvang_frequentie: 'per jaar' })).toMatch(/frequentie_geldig/);
    });
  });

  it('up mag twee keer; down weigert zolang er iets is vastgelegd, en mag daarna twee keer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      // Alles van na 0049 eerst weg: 0052 verwijst naar deze tabellen.
      await maakJeugdLeeg(trx);
      await geefPogingenEenUitkomst(trx);
      await m0119.down(trx);
      await m0117.down(trx);
      await m0073.down(trx);
      await m0072.down(trx);
      await m0071.down(trx);
      await m0060.down(trx);
      await m0058.down(trx);
      await m0055.down(trx);
      await m0052.down(trx);
      await aanvraag(trx);
      await voorkeur(trx);
      await m0049.up(trx);
      await m0050.up(trx);
      await bericht(trx);
      await poging(trx, 'verstuurd', null);
      expect(await foutVan(trx, () => m0050.down(trx))).toContain('de tabel gaat niet weg');
      await sql`truncate jeugdkennisgeving, jeugdbericht`.execute(trx);
      await m0050.down(trx);
      await m0050.down(trx);
      for (const leg of [bericht, woonplaats, concept]) {
        await leg(trx);
        expect(await foutVan(trx, () => m0049.down(trx))).toContain('de tabellen gaan niet weg');
        await sql`truncate jeugdbericht, jeugdbesluit, jeugdaanbieding, jeugdbesluitconcept, jeugdwoonplaats`.execute(
          trx,
        );
      }
      await m0049.down(trx);
      await m0049.down(trx);
      await m0049.up(trx);
      await m0049.up(trx);
      await m0050.up(trx);
      await m0050.up(trx);
      await bericht(trx);
      expect(await inDeView(trx)).toHaveLength(1);
    });
  });
});
