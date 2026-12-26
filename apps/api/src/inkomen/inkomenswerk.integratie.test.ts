import { randomUUID } from 'node:crypto';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BeheerOpslag } from '../beheer/adapters/database/beheer-opslag.js';
import { BeheerGeweigerd, TeamsBeheren } from '../beheer/application/teams-beheren.js';
import type { Schema } from '../database/schema.js';
import { GeheugenInhoudsopslag } from '../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { leesInkomenConfiguratie, leesTeambeheerConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { zetBijstandsaanvraagKlaar } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import { InkomenswerkOpslag } from './adapters/database/inkomenswerk-opslag.js';
import { inkomenOpenWerk } from './adapters/database/open-werk.js';
import { InkomensaanvraagNietGevonden } from './application/aanvrager.js';
import { BijstandBehandelen } from './application/bijstand-behandelen.js';
import type { Inkomensmedewerker } from './application/inkomensmedewerker.js';
import { InkomenswerkVerdelen, ToewijzingVeranderd } from './application/inkomenswerk-verdelen.js';

// Behandelen en verdelen bij Inkomen op een echte database (R-072 van inkomen; migratie 0092), met de rechten van inkomen_<gemeente> en van het
// teambeheer. Eigen team, medewerkers en aanvraag per test (LES-0011).
const NU = '2027-02-22T10:00:00.000Z';
let VLIETDORP: GemeenteId;
let databases: GemeenteDatabases;
let teambeheer: GemeenteDatabases;
let beheer: Kysely<Schema>;
let zaken: BijstandBehandelen;
let werk: InkomenswerkVerdelen;
let teams: TeamsBeheren;

let team: string;
let aanvraag: string;
let IVO: Inkomensmedewerker;
let IMRE: Inkomensmedewerker;
let TESSA: Inkomensmedewerker;

beforeAll(() => {
  const configuratie = leesInkomenConfiguratie(process.env);
  VLIETDORP = parseGemeente(
    'vlietdorp',
    configuratie.gemeenten.map((g) => g.gemeente),
  );
  databases = new GemeenteDatabases(configuratie);
  teambeheer = new GemeenteDatabases(leesTeambeheerConfiguratie(process.env));
  beheer = beheerdatabase('vlietdorp');
  const opslag = new InkomenswerkOpslag(databases);
  zaken = new BijstandBehandelen(opslag, new GeheugenInhoudsopslag(), () => NU);
  werk = new InkomenswerkVerdelen(opslag, () => NU);
  teams = new TeamsBeheren(new BeheerOpslag(teambeheer), randomUUID);
});
afterAll(async () => {
  await beheer?.destroy();
  await databases?.onModuleDestroy();
  await teambeheer?.onModuleDestroy();
});

beforeEach(async () => {
  const run = randomUUID().slice(0, 8);
  const wie = (naam: string, rol: string): Inkomensmedewerker => ({
    id: `u-${naam}-${run}`,
    gemeente: VLIETDORP,
    rollen: [rol],
  });
  IVO = wie('ivo', 'inkomensconsulent');
  IMRE = wie('imre', 'inkomensconsulent');
  TESSA = wie('tessa', 'inkomensteamleider');
  await beheer.transaction().execute(async (trx) => {
    ({ team, aanvraag } = await zetBijstandsaanvraagKlaar(trx, run));
    await trx
      .insertInto('teamlid')
      .values([IVO, IMRE, TESSA].map((m) => ({ team, medewerker: m.id, rol: m.rollen[0] ?? '' })))
      .execute();
    await trx.insertInto('medewerker').values({ id: IVO.id, weergavenaam: 'Ivo Synthetisch' }).execute();
  });
});

const geefAan = (naar: Inkomensmedewerker, van: Inkomensmedewerker | null = null) =>
  werk.wijsToe(TESSA, aanvraag, { van: van?.id ?? null, naar: naar.id, ...(van && { reden: 'afwezig' }) });
const toewijzingen = () =>
  beheer
    .selectFrom('inkomenstoewijzing')
    .select(['nummer', 'consulent', 'reden'])
    .where('aanvraag', '=', aanvraag)
    .orderBy('nummer')
    .execute();

describe('bijzondere bijstand verdelen en behandelen op een echte database', () => {
  it('toewijzen, zien, oppakken, herverdelen: de vorige ziet niets meer en de nieuwe pakt zelf op', async () => {
    expect(await werk.teams(TESSA)).toMatchObject([
      {
        id: team,
        consulenten: [
          { id: IVO.id, naam: 'Ivo Synthetisch' },
          { id: IMRE.id, naam: null },
        ],
        aanvragen: [{ id: aanvraag, stand: 'nog niet toegewezen', consulent: null }],
      },
    ]);
    await geefAan(IVO);
    expect(await zaken.inzien(IVO, aanvraag)).toMatchObject({
      stand: 'toegewezen',
      inwoner: { naam: 'Nora Synthetisch', leeftijd: 34 },
      antwoorden: { leefvorm: 'alleen', maandinkomen: 144_805, vermogen: null },
      documenten: [{ soort: 'besluit van de Raad' }],
    });
    await zaken.pakOp(IVO, aanvraag);
    expect(await zaken.werkvoorraad(IVO)).toMatchObject([{ id: aanvraag, stand: 'in behandeling' }]);

    await geefAan(IMRE, IVO);
    expect(await zaken.werkvoorraad(IVO)).toEqual([]);
    await expect(zaken.pakOp(IVO, aanvraag)).rejects.toEqual(new InkomensaanvraagNietGevonden());
    expect(await zaken.werkvoorraad(IMRE)).toMatchObject([{ id: aanvraag, stand: 'toegewezen' }]);
    expect(await toewijzingen()).toEqual([
      { nummer: 1, consulent: IVO.id, reden: null },
      { nummer: 2, consulent: IMRE.id, reden: 'afwezig' },
    ]);
    const audit = await beheer
      .selectFrom('audit')
      .select(['actor', 'handeling'])
      .where('object_id', '=', aanvraag)
      .orderBy('id')
      .execute();
    expect(audit.map((r) => [r.actor, r.handeling])).toEqual([
      [TESSA.id, 'raadplegen'],
      [TESSA.id, 'toewijzen'],
      [IVO.id, 'raadplegen'],
      [IVO.id, 'oppakken'],
      [IVO.id, 'raadplegen'],
      [TESSA.id, 'herverdelen'],
      [IVO.id, 'oppakken geweigerd'],
      [IMRE.id, 'raadplegen'],
    ]);
  });

  it('twee teamleiders tegelijk: één toewijzing, en de ander hoort dat de lijst verouderd is', async () => {
    const uitkomsten = await Promise.allSettled([geefAan(IVO), geefAan(IMRE)]);
    expect(uitkomsten.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
    expect(uitkomsten.find((u) => u.status === 'rejected')?.reason).toEqual(new ToewijzingVeranderd());
    expect(await toewijzingen()).toHaveLength(1);
  });

  it('vijf keer tegelijk oppakken is één keer oppakken', async () => {
    await geefAan(IVO);
    await Promise.all(Array.from({ length: 5 }, () => zaken.pakOp(IVO, aanvraag)));
    expect(
      await beheer.selectFrom('inkomensoppakking').select('nummer').where('aanvraag', '=', aanvraag).execute(),
    ).toEqual([{ nummer: 1 }]);
  });

  it('boven het team de aanvragen waarbij de e-mail na 48 uur niet weg is, tot de kennisgever klaar is', async () => {
    const signaal = async () =>
      (
        await new InkomenswerkVerdelen(new InkomenswerkOpslag(databases), () => '2098-01-05T09:00:00.001Z').teams(TESSA)
      ).map((t) => t.emailNietVerstuurd.map((z) => z.id));
    // In een verre toekomst: een draaiende kennisgever raakt het bericht niet aan.
    const bericht = `IB-${aanvraag}`;
    await beheer
      .insertInto('inkomensbericht')
      .values({
        id: bericht,
        aanvraag,
        soort: 'ontvangstbevestiging',
        inhoud: '{}',
        datum: '2098-03-01',
        toegankelijk_op: '2098-01-03T09:00:00Z',
      })
      .execute();
    expect(await signaal()).toEqual([[aanvraag]]);
    await beheer
      .insertInto('inkomenskennisgeving')
      .values({ bericht, tijdstip: '2098-01-05T09:00:00Z', uitkomst: 'niet verstuurd', reden: 'geen adres' })
      .execute();
    expect(await signaal()).toEqual([[]]);
  });

  it('het beheer haalt een consulent met open werk niet uit het team, en noemt het domein niet (R-023, IN-I7)', async () => {
    const BRAM = { id: 'u-bram-inkomenswerk', gemeente: VLIETDORP, rollen: ['beheerder'] };
    await geefAan(IVO);
    const telling = (medewerker: string) =>
      teambeheer
        .voor(VLIETDORP)
        .transaction()
        .execute((trx) => inkomenOpenWerk(trx, team, medewerker));
    expect([await telling(IVO.id), await telling(IMRE.id)]).toEqual([1, 0]);
    const haalWeg = teams.beeindigLid(BRAM, team, { medewerker: IVO.id, rol: 'inkomensconsulent' });
    await expect(haalWeg).rejects.toBeInstanceOf(BeheerGeweigerd);
    await expect(haalWeg).rejects.toThrow(/^(?!.*(inkomen|bijstand)).*$/i);
    await geefAan(IMRE, IVO);
    expect([await telling(IVO.id), await telling(IMRE.id)]).toEqual([0, 1]);
    await teams.beeindigLid(BRAM, team, { medewerker: IVO.id, rol: 'inkomensconsulent' });
  });
});
