import { randomUUID } from 'node:crypto';
import type { Kysely, Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { leesInkomenConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import {
  haalBetaalopdrachtWeg,
  zetBetaalopdrachtKlaar,
  zetBewaartermijnen,
  zetBijstandsaanvraagKlaar,
} from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import { InkomenswerkOpslag } from './adapters/database/inkomenswerk-opslag.js';
import type { Inkomensmedewerker } from './application/inkomensmedewerker.js';
import { leesBewaring } from './application/dossierstand.js';
import { InkomensstandPastNiet } from './application/inkomensfouten.js';
import { InkomensVernietigingslijst } from './application/vernietigingslijst.js';

// R-073 De vernietigingslijst van Inkomen op een echte database (migratie 0113; V-I31), met de rechten van inkomen_<gemeente>. De bewaartermijnen zijn van de hele
// gemeente: ze staan er alleen tijdens deze test, en gaan daarna weg.
const GESLOTEN = '2027-06-10T09:00:00.000Z';
const AAN_DE_BEURT = '2037-06-11T09:00:00.000Z';
const run = randomUUID().slice(0, 8);

let VLIETDORP: GemeenteId;
let databases: GemeenteDatabases;
let beheer: Kysely<Schema>;
let opslag: InkomenswerkOpslag;
let TESSA: Inkomensmedewerker;
let aanvraag: string;
let team: string;
let kenmerk: string;
let nu = AAN_DE_BEURT;
let lijst: InkomensVernietigingslijst;

const sluit = (trx: Transaction<Schema>, volgnummer: number, feit: number, tijdstip: string) =>
  trx
    .insertInto('inkomenssluiting')
    .values({ aanvraag, volgnummer, feit, betaling: kenmerk, actor: 'u-ivo', tijdstip })
    .execute();

beforeAll(async () => {
  const configuratie = leesInkomenConfiguratie(process.env);
  VLIETDORP = parseGemeente(
    'vlietdorp',
    configuratie.gemeenten.map((g) => g.gemeente),
  );
  databases = new GemeenteDatabases(configuratie);
  beheer = beheerdatabase('vlietdorp');
  opslag = new InkomenswerkOpslag(databases);
  lijst = new InkomensVernietigingslijst(opslag, () => nu);
  TESSA = { id: `u-tessa-${run}`, gemeente: VLIETDORP, rollen: ['inkomensteamleider'] };
  await beheer.transaction().execute(async (trx) => {
    await zetBewaartermijnen(trx);
    ({ aanvraag, team } = await zetBijstandsaanvraagKlaar(trx, run));
    await trx.insertInto('teamlid').values({ team, medewerker: TESSA.id, rol: 'inkomensteamleider' }).execute();
    kenmerk = await zetBetaalopdrachtKlaar(trx, aanvraag);
    await trx
      .insertInto('betaalantwoord')
      .values({ kenmerk, volgnummer: 1, poging: null, soort: 'uitgevoerd', reden: null, ontvangen_op: GESLOTEN })
      .execute();
    const { feit } = await trx
      .selectFrom('inkomensfeit')
      .select((eb) => eb.fn.max('volgnummer').as('feit'))
      .where('aanvraag', '=', aanvraag)
      .executeTakeFirstOrThrow();
    await sluit(trx, 1, feit, GESLOTEN);
  });
});
afterAll(async () => {
  await beheer?.transaction().execute(async (trx) => {
    await trx.deleteFrom('bewaarcategorie').where('domein', '=', 'inkomen').execute();
    await trx.deleteFrom('inkomensvernietigingsoordeel').where('aanvraag', '=', aanvraag).execute();
    if (kenmerk) await haalBetaalopdrachtWeg(trx, kenmerk);
  });
  await beheer?.destroy();
  await databases?.onModuleDestroy();
});

describe('de vernietigingslijst van Inkomen op een echte database', () => {
  it('rekent met dezelfde termijn als het dossier van de consulent', async () => {
    const [zaak] = await opslag.binnen(VLIETDORP, (o) => o.geslotenZakenVan([team]));
    expect(zaak).toMatchObject({
      id: aanvraag,
      geslotenOp: GESLOTEN,
      eersteBesluit: 'toekenning',
      teruggevorderd: false,
      bezwaarTot: '2027-04-05',
    });
    if (zaak === undefined) throw new Error('geen gesloten dossier');
    const bewaring = await opslag.binnen(VLIETDORP, (o) =>
      leesBewaring(o, aanvraag, '2027-06-10' as never, zaak.bezwaarTot),
    );
    expect(await lijst.bekijk(TESSA)).toMatchObject([
      { id: aanvraag, stand: 'wacht op controle', vroegsteDagVanVernietigen: '2037-06-10' },
    ]);
    expect(bewaring).toMatchObject({ vroegsteDagVanVernietigen: '2037-06-10' });
  });

  it('vijf keer tegelijk akkoord is één akkoord; de auditregels staan bij Inkomen', async () => {
    const samen = await Promise.allSettled(Array.from({ length: 5 }, () => lijst.geefAkkoord(TESSA, aanvraag, true)));
    expect(samen.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
    expect(samen.find((u) => u.status === 'rejected')?.reason).toEqual(new InkomensstandPastNiet('al akkoord'));
    expect((await lijst.bekijk(TESSA)).map((d) => d.stand)).toEqual(['akkoord']);
    const regels = await beheer
      .selectFrom('audit')
      .select(['handeling', 'objecttype', 'doel'])
      .where('object_id', '=', aanvraag)
      .where('handeling', '=', 'akkoord op vernietigen')
      .execute();
    expect(regels).toEqual([
      {
        handeling: 'akkoord op vernietigen',
        objecttype: 'inkomensaanvraag',
        doel: 'bewaartermijn inkomen bewaken',
      },
    ]);
  });

  it('V-I35: uitgezonderd met naam en reden; wijzigen vijf teamleiders tegelijk, dan lukt er één', async () => {
    await beheer.insertInto('medewerker').values({ id: TESSA.id, weergavenaam: 'Tessa Synthetisch' }).execute();
    const einddatum = kalenderdatum('2037-12-31');
    await lijst.zonderUit(TESSA, aanvraag, { reden: 'Er loopt een klacht', einddatum });
    expect(await lijst.bekijk(TESSA)).toEqual([]);
    const [eerst] = await lijst.bekijkUitgezonderd(TESSA);
    expect(eerst).toMatchObject({
      id: aanvraag,
      geslotenOp: '2027-06-10',
      uitgezonderdTotEnMet: '2037-12-31',
      reden: 'Er loopt een klacht',
      door: 'Tessa Synthetisch',
      vastgelegdOp: '2037-06-11',
    });
    const wijziging = {
      reden: 'De klacht is klaar',
      einddatum: kalenderdatum('2037-06-30'),
      vervangt: eerst?.uitzondering,
    };
    const samen = await Promise.allSettled(
      Array.from({ length: 5 }, () => lijst.zonderUit(TESSA, aanvraag, wijziging)),
    );
    expect(samen.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
    expect(samen.find((u) => u.status === 'rejected')?.reason).toEqual(
      new InkomensstandPastNiet('uitzondering geldt niet meer'),
    );
    expect(await lijst.bekijkUitgezonderd(TESSA)).toMatchObject([
      { uitgezonderdTotEnMet: '2037-06-30', reden: 'De klacht is klaar' },
    ]);
  });

  it('komt de betaling terug, dan is het dossier open en staat het er niet meer op, ook niet met akkoord', async () => {
    await beheer
      .insertInto('betaalantwoord')
      .values({ kenmerk, volgnummer: 2, poging: null, soort: 'teruggeboekt', reden: null, ontvangen_op: nu })
      .execute();
    expect(await lijst.bekijk(TESSA)).toEqual([]);
    expect(await lijst.bekijkUitgezonderd(TESSA)).toEqual([]);
    await expect(lijst.geefAkkoord(TESSA, aanvraag, true)).rejects.toEqual(
      new InkomensstandPastNiet('niet op de lijst'),
    );
    expect(await opslag.binnen(VLIETDORP, (o) => o.geslotenZaak(aanvraag))).toBeUndefined();
  });

  it('zonder team is er geen lijst en geen fout', async () => {
    nu = AAN_DE_BEURT;
    expect(await lijst.bekijk({ ...TESSA, id: `u-tom-${run}` })).toEqual([]);
  });
});
