import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { maakInkomenLeeg, zetBetaalopdrachtKlaar, zetBijstandsaanvraagKlaar } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0104 from './migraties/0104-vervangende-betaalopdracht.js';
import * as m0105 from './migraties/0105-betaalstop.js';
import * as m0106 from './migraties/0106-gevonden-betaling.js';
import * as m0107 from './migraties/0107-inkomen-na-het-besluit.js';
import * as m0108 from './migraties/0108-tweede-besluit-inkomen.js';
import * as m0109 from './migraties/0109-inkomensdossier-sluiten.js';
import * as m0110 from './migraties/0110-bewaartermijn-inkomen.js';
import * as m0112 from './migraties/0112-betaling-buiten-het-systeem.js';
import type { Schema } from './schema.js';

// Migratie 0104 (R-069 van inkomen; ADR-0049, aanvulling 2026-12-26; V-I23, V-I27): een opdracht vervangen die terugkwam of om het rekeningnummer is
// geweigerd. Als beheerrol in een transactie die altijd teruggaat (LES-0011). Synthetische ID's, en rekeningnummers uit de documentatie van IBAN.
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const EERSTE = 'NL91ABNA0417164300';
const TWEEDE = 'NL20INGB0001234567';
const NU = '2027-03-03T10:00:00Z';
const LATER = '2027-03-08T10:00:00Z';

/** Een vrijgegeven opdracht. */
const metOpdracht = async (
  werk: (trx: Transaction<Schema>, oud: string, aanvraag: string) => Promise<void>,
  eerst?: typeof maakInkomenLeeg,
) =>
  expect(
    db.transaction().execute(async (trx) => {
      await eerst?.(trx);
      const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      await werk(trx, await zetBetaalopdrachtKlaar(trx, aanvraag), aanvraag);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);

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

const poging = (trx: Transaction<Schema>, kenmerk: string, nummer = 1, tijdstip = NU) =>
  trx.insertInto('betaalpoging').values({ kenmerk, nummer, rekening: 1, tijdstip }).execute();
const antwoord = (trx: Transaction<Schema>, kenmerk: string, volgnummer: number, soort: string, anders: object = {}) =>
  trx
    .insertInto('betaalantwoord')
    .values({ kenmerk, volgnummer, soort, poging: null, reden: null, ontvangen_op: NU, ...anders })
    .execute();
const komtTerug = async (trx: Transaction<Schema>, kenmerk: string) => {
  await poging(trx, kenmerk);
  await antwoord(trx, kenmerk, 1, 'uitgevoerd');
  await antwoord(trx, kenmerk, 2, 'teruggeboekt');
};
const nieuwKenmerk = () => randomUUID().replaceAll('-', '');
const vervang = (trx: Transaction<Schema>, aanvraag: string, vervangt: string | null, anders: object = {}) =>
  trx
    .insertInto('betaalopdracht')
    .values({
      kenmerk: nieuwKenmerk(),
      aanvraag,
      besluit: 1,
      bedrag: 19_600,
      naam: 'Nora Synthetisch',
      actor: 'u-ivo',
      klaargezet_op: LATER,
      vervangt,
      ...anders,
    })
    .execute();
const nummerBijAanvraag = (
  trx: Transaction<Schema>,
  aanvraag: string,
  volgnummer: number,
  nummer: string,
  door: string,
) =>
  trx
    .insertInto('inkomensrekening')
    .values({
      aanvraag,
      volgnummer,
      rekeningnummer: nummer,
      herkomst: 'medewerker',
      vastgelegd_door: door,
      vastgelegd_op: LATER,
    })
    .execute();
const rekening = (trx: Transaction<Schema>, kenmerk: string, volgnummer: number, rekeningnummer: string) =>
  trx
    .insertInto('betaalrekening')
    .values({ kenmerk, volgnummer, rekeningnummer, actor: 'u-ivo', tijdstip: LATER })
    .execute();
const vrijgave = (trx: Transaction<Schema>, kenmerk: string, actor: string) =>
  trx
    .insertInto('betaalvrijgave')
    .values({ kenmerk, rekening: 1, actor, rol: 'uitkeringsadministrateur', tijdstip: LATER })
    .execute();

const NIET = 'alleen na een teruggave of een weigering om het rekeningnummer';

describe('migratie 0104: een vervangende betaalopdracht', () => {
  it('V-I23: na een teruggave één keer, bij hetzelfde besluit en bedrag', async () => {
    await metOpdracht(async (trx, oud, aanvraag) => {
      expect(await fout(trx, () => vervang(trx, aanvraag, oud))).toContain(NIET);
      await komtTerug(trx, oud);
      expect(await fout(trx, () => vervang(trx, aanvraag, null))).toContain('betaalopdracht_een_per_aanvraag');
      expect(await fout(trx, () => vervang(trx, aanvraag, nieuwKenmerk()))).toContain('bij hetzelfde besluit');
      expect(await fout(trx, () => vervang(trx, aanvraag, oud, { bedrag: 19_601 }))).toContain('hetzelfde bedrag');
      const nieuw = nieuwKenmerk();
      await vervang(trx, aanvraag, oud, { kenmerk: nieuw });
      expect(await fout(trx, () => vervang(trx, aanvraag, oud))).toContain('betaalopdracht_een_keer_vervangen');
      // De nieuwe is nog niet terug: ook daar komt niets voor in de plaats.
      expect(await fout(trx, () => vervang(trx, aanvraag, nieuw))).toContain(NIET);
      await rekening(trx, nieuw, 1, EERSTE);
      await vrijgave(trx, nieuw, 'u-udo');
      await komtTerug(trx, nieuw);
      expect(await fout(trx, () => vervang(trx, aanvraag, nieuw))).toBe('');
    });
  });

  it('verwijst niet naar de opdracht van een andere aanvraag', async () => {
    await metOpdracht(async (trx, oud) => {
      await komtTerug(trx, oud);
      const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      const eigen = await zetBetaalopdrachtKlaar(trx, aanvraag);
      expect(eigen).not.toBe(oud);
      expect(await fout(trx, () => vervang(trx, aanvraag, oud))).toContain('bij hetzelfde besluit');
    });
  });

  it.each([
    ['aangenomen', null, false],
    ['uitgevoerd', null, false],
    ['geweigerd', null, false],
    ['geweigerd', 'anders', false],
    ['geweigerd', 'kenmerk bekend', false],
    ['geweigerd', 'rekeningnummer', true],
  ])('V-I27: na %s (%s) kan vervangen: %s', async (soort, reden, mag) => {
    await metOpdracht(async (trx, oud, aanvraag) => {
      await poging(trx, oud);
      await antwoord(trx, oud, 1, soort, { reden });
      const uitkomst = await fout(trx, () => vervang(trx, aanvraag, oud));
      if (mag) expect(uitkomst).toBe('');
      else expect(uitkomst).toContain(NIET);
    });
  });

  it('V-I27: na een beslissing van een mens en een tweede poging, als het systeem de eerste niet kende', async () => {
    await metOpdracht(async (trx, oud, aanvraag) => {
      await poging(trx, oud);
      await antwoord(trx, oud, 1, 'niet bekend', { poging: 1 });
      const beslissing = { actor: 'u-udo', rol: 'uitkeringsadministrateur', tijdstip: LATER };
      await trx
        .insertInto('betaalbeslissing')
        .values({ kenmerk: oud, poging: 1, ...beslissing })
        .execute();
      await poging(trx, oud, 2, LATER);
      await antwoord(trx, oud, 2, 'geweigerd', { reden: 'rekeningnummer', poging: 2 });
      expect(await fout(trx, () => vervang(trx, aanvraag, oud))).toBe('');
      // Weet niemand hoe het met de eerste afliep, dan is er misschien wel betaald.
      await trx.deleteFrom('betaalantwoord').where('kenmerk', '=', oud).where('volgnummer', '=', 1).execute();
      expect(await fout(trx, () => vervang(trx, aanvraag, oud))).toContain(NIET);
    });
  });

  it('V-I27: een geweigerd nummer komt bij deze aanvraag niet nog een keer; na een teruggave mag het wel', async () => {
    await metOpdracht(async (trx, oud, aanvraag) => {
      await poging(trx, oud);
      await antwoord(trx, oud, 1, 'geweigerd', { reden: 'rekeningnummer' });
      const nieuw = nieuwKenmerk();
      await vervang(trx, aanvraag, oud, { kenmerk: nieuw });
      expect(await fout(trx, () => rekening(trx, nieuw, 1, EERSTE))).toContain('al geweigerd');
      await nummerBijAanvraag(trx, aanvraag, 2, TWEEDE, 'u-ivo');
      await rekening(trx, nieuw, 1, TWEEDE);
      await nummerBijAanvraag(trx, aanvraag, 3, EERSTE, 'u-ivo');
      expect(await fout(trx, () => rekening(trx, nieuw, 2, EERSTE))).toContain('al geweigerd');
    });
    await metOpdracht(async (trx, oud, aanvraag) => {
      await komtTerug(trx, oud);
      const nieuw = nieuwKenmerk();
      await vervang(trx, aanvraag, oud, { kenmerk: nieuw });
      expect(await fout(trx, () => rekening(trx, nieuw, 1, EERSTE))).toBe('');
    });
  });

  it('V-I23: wie haar klaarzette, het nummer vastlegde of het besluit vaststelde, geeft niet vrij en beslist niet', async () => {
    await metOpdracht(async (trx, oud, aanvraag) => {
      await komtTerug(trx, oud);
      const nieuw = nieuwKenmerk();
      await vervang(trx, aanvraag, oud, { kenmerk: nieuw, actor: 'u-klaarzetter' });
      await nummerBijAanvraag(trx, aanvraag, 2, TWEEDE, 'u-nummer');
      await rekening(trx, nieuw, 1, TWEEDE);
      for (const actor of ['u-klaarzetter', 'u-nummer', 'u-ines', 'u-ivo']) {
        expect(await fout(trx, () => vrijgave(trx, nieuw, actor)), actor).toContain('geeft niet vrij');
      }
      await vrijgave(trx, nieuw, 'u-udo');
      await poging(trx, nieuw);
      await antwoord(trx, nieuw, 1, 'niet bekend', { poging: 1 });
      const beslis = (actor: string) =>
        trx
          .insertInto('betaalbeslissing')
          .values({ kenmerk: nieuw, poging: 1, actor, rol: 'uitkeringsadministrateur', tijdstip: LATER })
          .execute();
      for (const actor of ['u-klaarzetter', 'u-nummer', 'u-ines']) {
        expect(await fout(trx, () => beslis(actor)), actor).toContain('beslist niet over het betalen');
      }
      expect(await fout(trx, () => beslis('u-udo'))).toBe('');
    });
  });

  it('up mag twee keer; down weigert zolang er een vervangende opdracht is, en geeft de oude regel terug', async () => {
    await metOpdracht(async (trx, oud, aanvraag) => {
      await komtTerug(trx, oud);
      await sql`savepoint zonder`.execute(trx);
      await vervang(trx, aanvraag, oud);
      await m0104.up(trx);
      expect(await fout(trx, () => m0104.down(trx))).toContain('het betaaljournaal gaat niet weg');
      await sql`rollback to savepoint zonder`.execute(trx);
      await m0112.down(trx);
      await m0110.down(trx);
      await m0109.down(trx);
      await m0108.down(trx);
      await m0107.down(trx);
      await m0106.down(trx);
      await m0105.down(trx);
      await m0104.down(trx);
      await m0104.down(trx);
      expect(await fout(trx, () => vervang(trx, aanvraag, undefined as never))).toContain(
        'betaalopdracht_een_per_aanvraag',
      );
      await m0104.up(trx);
      await m0104.up(trx);
      expect(await fout(trx, () => vervang(trx, aanvraag, oud))).toBe('');
    }, maakInkomenLeeg);
  });
});
