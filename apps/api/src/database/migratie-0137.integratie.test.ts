import { randomUUID } from 'node:crypto';
import { type Insertable, type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  maakInkomenLeeg,
  zetBetaalopdrachtKlaar,
  zetBijstandsaanvraagKlaar,
  zetInkomensbesluit,
} from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0137 from './migraties/0137-bijstand-op-papier.js';
import type { InkomensaanvraagTabel, Schema } from './schema.js';

// Migratie 0137 (R-097 van inkomen; V-I39): een aanvraag bijzondere bijstand op papier. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
// Synthetische ID's.
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const inTransactie = async (
  werk: (trx: Transaction<Schema>, papier: Papier) => Promise<void>,
  eerst?: typeof maakInkomenLeeg,
) =>
  expect(
    db.transaction().execute(async (trx) => {
      await eerst?.(trx);
      const portaal = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      const papier: Papier = async (anders = {}) => {
        const id = `IA-${randomUUID()}`;
        await trx
          .insertInto('inkomensaanvraag')
          .values({
            id,
            team: portaal.team,
            weg: 'post',
            kostensoort: 'eigen bijdrage rechtsbijstand',
            ontvangen_op: '2027-02-10T09:15:00Z',
            datum_van_ontvangst: '2027-02-08',
            persoon: portaal.persoon,
            koppelgrond: 'gelijk BSN',
            koppelherkomst: portaal.aanvraag.replace('IA-', 'h-'),
            buiten_de_route: [],
            instemming_portaal_op: null,
            ingevoerd_door: 'u-imke',
            ...anders,
          })
          .execute();
        return id;
      };
      await werk(trx, papier);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
type Papier = (anders?: Partial<Insertable<InkomensaanvraagTabel>>) => Promise<string>;

/** De fout van een opdracht, binnen een savepoint; leeg als het lukt. */
async function fout(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const uitkomst = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return uitkomst;
}

const KANTOOR = { kantoor: 'Synthetisch Advocaten', kantoor_wil_betaling: false };
const VRAAGT_GELD = { ...KANTOOR, kantoor_wil_betaling: true };

describe('migratie 0137: een aanvraag op papier', () => {
  it('per post of aan de balie, met wie haar aannam en een dag van ontvangst tot en met de dag van invoeren', async () => {
    await inTransactie(async (trx, papier) => {
      for (const goed of [
        {},
        { weg: 'balie', datum_van_ontvangst: '2027-02-10' },
        KANTOOR,
        { ...VRAAGT_GELD, buiten_de_route: ['kantoor vraagt betaling'] },
      ]) {
        expect(await fout(trx, () => papier(goed))).toBe('');
      }
      for (const [anders, verwacht] of [
        [{ weg: 'e-mail' }, 'weg_geldig'],
        [{ datum_van_ontvangst: '2027-02-11' }, 'datum_klopt'],
        [{ ingevoerd_door: null }, 'papier_geldig'],
        [{ ingevoerd_door: ' ' }, 'papier_geldig'],
        [{ instemming_portaal_op: '2027-02-10T09:15:00Z' }, 'papier_geldig'],
        [{ kantoor: 'Synthetisch Advocaten' }, 'papier_geldig'],
        [{ kantoor_wil_betaling: false }, 'papier_geldig'],
        [{ ...KANTOOR, kantoor: ' ' }, 'papier_geldig'],
        [{ ...KANTOOR, kantoor: 'x'.repeat(201) }, 'papier_geldig'],
        [VRAAGT_GELD, 'buiten_de_route_geldig'],
        [{ ...KANTOOR, buiten_de_route: ['kantoor vraagt betaling'] }, 'buiten_de_route_geldig'],
        // Een aanvraag via het portaal heeft geen invoerder en geen kantoor, en haar dag is die van het indienen.
        [{ weg: 'portaal', datum_van_ontvangst: '2027-02-10' }, 'papier_geldig'],
        [{ weg: 'portaal', ingevoerd_door: null }, 'datum_klopt'],
      ] as const) {
        const { buiten_de_route = [], ...rest } = anders as Partial<Insertable<InkomensaanvraagTabel>>;
        expect(await fout(trx, () => papier({ ...rest, buiten_de_route: [...buiten_de_route] })), verwacht).toContain(
          `inkomensaanvraag_${verwacht}`,
        );
      }
    });
  });

  it('V-I39: zonder een enkel feit kan het besluit alleen niet behandelen zijn, met een opgave die niet kwam', async () => {
    await inTransactie(async (trx, papier) => {
      const aanvraag = await papier();
      const concept = (anders: object) =>
        trx
          .insertInto('inkomensbesluitconcept')
          .values({
            aanvraag,
            volgnummer: 1,
            versie: 1,
            soort: 'niet behandelen',
            bedrag: null,
            grond: null,
            stukken: ['opgave woonsituatie', 'opgave vermogen', 'opgave rekeningnummer'],
            hoogstens: null,
            beoordeling: null,
            berekening: null,
            feit: null,
            weigert_om_drempel: null,
            afwijking_reden: null,
            motivering: 'Synthetisch',
            actor: 'u-ivo',
            tijdstip: '2027-03-10T10:00:00Z',
            ...anders,
          })
          .execute();
      expect(await fout(trx, () => concept({}))).toBe('');
      await trx
        .insertInto('inkomensbeoordeling')
        .values({
          aanvraag,
          versie: 1,
          kosten_toelichting: '',
          noodzaak_toelichting: '',
          omstandigheden_toelichting: '',
          uitzondering_toelichting: '',
          actor: 'u-ivo',
          tijdstip: '2027-03-10T10:00:00Z',
        })
        .execute();
      const afwijzing = { soort: 'afwijzing', grond: 'kosten', stukken: null, beoordeling: 1 };
      expect(await fout(trx, () => concept(afwijzing))).toContain('inkomensbesluitconcept_zonder_feit');
      expect(await fout(trx, () => concept({ stukken: ['aanvraag op papier'] }))).toContain('soort_geldig');
    });
  });

  it('wie de aanvraag aannam, stelt niet vast en geeft niet vrij, ook als er niets over te nemen was', async () => {
    await inTransactie(async (trx) => {
      const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      const aangenomenDoor = (wie: string) =>
        sql`update inkomensaanvraag set weg = 'post', ingevoerd_door = ${wie} where id = ${aanvraag}`.execute(trx);
      await aangenomenDoor('u-ines');
      expect(await fout(trx, () => zetInkomensbesluit(trx, aanvraag, 19_600))).toContain('stelt niet vast');
      await aangenomenDoor('u-udo');
      const kenmerk = await zetBetaalopdrachtKlaar(trx, aanvraag, { vrijgegeven: false });
      const geefVrij = (actor: string) =>
        trx
          .insertInto('betaalvrijgave')
          .values({
            kenmerk,
            rekening: 1,
            actor,
            rol: 'uitkeringsadministrateur',
            tijdstip: '2027-02-23T10:00:00Z',
          })
          .execute();
      expect(await fout(trx, () => geefVrij('u-udo'))).toContain('geeft niet vrij');
      expect(await fout(trx, () => geefVrij('u-ulla'))).toBe('');
    });
  });

  it('een dossier dat sloot zonder een enkel feit, is weer open als er een feit bij komt', async () => {
    await inTransactie(async (trx, papier) => {
      const aanvraag = await papier();
      const open = async () =>
        (await trx.selectFrom('gesloten_inkomensdossier').select('aanvraag').where('aanvraag', '=', aanvraag).execute())
          .length === 0;
      await trx
        .insertInto('inkomenssluiting')
        .values({
          aanvraag,
          volgnummer: 1,
          feit: null,
          betaling: null,
          actor: 'u-ivo',
          tijdstip: '2027-05-01T10:00:00Z',
        })
        .execute();
      expect(await open()).toBe(false);
      await trx
        .insertInto('inkomensfeit')
        .values({
          aanvraag,
          volgnummer: 1,
          soort: 'leefvorm',
          bedrag: null,
          getoonde_grens: null,
          leefvorm: 'alleen',
          geldt_vanaf: '2027-02-08',
          bekend_op: '2027-02-08',
          vervangt: null,
          herkomst: 'op papier',
          vastgelegd_door: 'u-imke',
          vastgelegd_op: '2027-05-02T10:00:00Z',
        })
        .execute();
      expect(await open()).toBe(true);
    });
  });

  it('up mag twee keer; down weigert zolang er een aanvraag op papier is, en zet verder alles terug', async () => {
    await inTransactie(async (trx, papier) => {
      const bewakers = async () =>
        (
          await sql<{ tekst: string }>`
            select pg_get_functiondef(f::regprocedure) as tekst
            from unnest(array['inkomensbesluit_bewaak()', 'betaalvrijgave_bewaak()', 'betaalbeslissing_bewaak()']) f`.execute(
            trx,
          )
        ).rows.map((r) => r.tekst.split('ingevoerd_door from').length - 1);
      await m0137.up(trx);
      expect(await bewakers()).toEqual([1, 1, 1]);
      await sql`savepoint leeg`.execute(trx);
      await papier();
      expect(await fout(trx, () => m0137.down(trx))).toContain('die gaan niet weg');
      await sql`rollback to savepoint leeg`.execute(trx);
      await m0137.down(trx);
      await m0137.down(trx);
      expect(await bewakers()).toEqual([0, 0, 0]);
      await m0137.up(trx);
      expect(await bewakers()).toEqual([1, 1, 1]);
      expect(await fout(trx, () => papier())).toBe('');
    }, maakInkomenLeeg);
  });
});
