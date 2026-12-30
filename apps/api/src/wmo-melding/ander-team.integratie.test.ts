import { randomUUID } from 'node:crypto';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Audittrail } from '../audit/audittrail.js';
import { BeheerOpslag } from '../beheer/adapters/database/beheer-opslag.js';
import { TeamsBeheren } from '../beheer/application/teams-beheren.js';
import type { Schema } from '../database/schema.js';
import { leesConfiguratie, leesTeambeheerConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import { GesimuleerdeBrp } from '../personen/adapters/gesimuleerde-brp.js';
import { parseBsn } from '../personen/domain/koppelen.js';
import { KEES_GEGEVENS, willekeurigTestnummer } from '../testhulp/bsn.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import { MeldingOpslag } from './adapters/database/melding-opslag.js';
import { MijnTeamsOpslag } from './adapters/database/team-opslag.js';
import { VerdeelOpslag } from './adapters/database/verdeel-opslag.js';
import { ZaakOpslag } from './adapters/database/zaak-opslag.js';
import { MeldingAanAnderTeam } from './application/melding-aan-ander-team.js';
import { ToewijzingVeranderd } from './application/melding-herverdelen.js';
import { MeldingIndienen } from './application/melding-indienen.js';
import { MeldingInzien, MeldingNietGevonden } from './application/melding-inzien.js';
import { MijnTeamsBekijken } from './application/mijn-teams-bekijken.js';
import type { Medewerker } from './application/poorten.js';
import { PersoonKoppelen } from './application/persoon-koppelen.js';

// Een melding naar een ander team, en het team dat nieuwe meldingen krijgt, tegen een echte postgres met de rechten van de app-rol en van
// het teambeheer (R-010 en R-023; ADR-0027 en ADR-0035, aanvulling 2026-12-25; migratie 0075; AUD-017). Eigen teams, medewerkers en
// melding per test (LES-0011); alles synthetisch.
const configuratie = leesConfiguratie(process.env);
const vlietdorp: GemeenteId = parseGemeente(
  'vlietdorp',
  configuratie.gemeenten.map((g) => g.gemeente),
);
const NU = '2027-02-22T10:00:00.000Z';

let databases: GemeenteDatabases;
let teambeheer: GemeenteDatabases;
let beheer: Kysely<Schema>;
let overdragen: MeldingAanAnderTeam;
let inzien: MeldingInzien;

let run: string;
const id = (naam: string) => `${naam}-${run}`;
const wie = (naam: string, rol: string): Medewerker => ({ id: id(naam), gemeente: vlietdorp, rollen: [rol] });

beforeAll(() => {
  databases = new GemeenteDatabases(configuratie);
  teambeheer = new GemeenteDatabases(leesTeambeheerConfiguratie(process.env));
  beheer = beheerdatabase('vlietdorp');
  overdragen = new MeldingAanAnderTeam(new VerdeelOpslag(databases), () => NU);
  const opslag = new MeldingOpslag(databases);
  inzien = new MeldingInzien(opslag, new Audittrail(databases), () => kalenderdatum('2027-02-22'), opslag);
});

afterAll(async () => {
  await beheer?.destroy();
  await databases?.onModuleDestroy();
  await teambeheer?.onModuleDestroy();
});

beforeEach(async () => {
  run = randomUUID().slice(0, 8);
  await beheer
    .insertInto('team')
    .values([
      { id: id('noord'), naam: 'Team Noord' },
      { id: id('oost'), naam: 'Team Oost' },
      { id: id('west'), naam: 'Team West' },
    ])
    .execute();
  await beheer
    .insertInto('teamlid')
    .values([
      { team: id('noord'), medewerker: id('tara'), rol: 'teamleider' },
      { team: id('noord'), medewerker: id('fatima'), rol: 'consulent' },
      { team: id('oost'), medewerker: id('olaf'), rol: 'teamleider' },
      { team: id('west'), medewerker: id('fatima'), rol: 'consulent' },
    ])
    .execute();
  await beheer
    .insertInto('melding')
    .values({
      id: id('M-1'),
      meldingsdatum: '2027-02-08',
      team: id('noord'),
      toegewezen_aan: id('fatima'),
      status: 'in behandeling',
    })
    .execute();
});

const zaak = () =>
  databases
    .voor(vlietdorp)
    .selectFrom('melding')
    .select(['team', 'toegewezen_aan', 'status'])
    .where('id', '=', id('M-1'))
    .executeTakeFirstOrThrow();
const auditOver = async () =>
  (
    await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .select(['actor', 'handeling', 'doel'])
      .where('object_id', '=', id('M-1'))
      .orderBy('id')
      .execute()
  ).map((r) => [r.actor, r.handeling, r.doel]);
const invoer = (anders: Record<string, string | null> = {}) => ({
  van: id('fatima'),
  naar: id('oost'),
  reden: 'hoort bij een ander team',
  ...anders,
});

describe('een melding naar een ander team (R-010, AUD-017)', () => {
  it('de melding ligt bij het andere team, de oude consulent kan er niet meer bij, en de geschiedenis noemt beide teams', async () => {
    await inzien.inzien(wie('fatima', 'consulent'), id('M-1'));

    expect(await overdragen.draagOver(wie('tara', 'teamleider'), id('M-1'), invoer())).toEqual({
      melding: id('M-1'),
      team: id('oost'),
    });

    expect(await zaak()).toEqual({ team: id('oost'), toegewezen_aan: null, status: 'in behandeling' });
    await expect(inzien.inzien(wie('fatima', 'consulent'), id('M-1'))).rejects.toBeInstanceOf(MeldingNietGevonden);
    // Terughalen kan de teamleider van het oude team ook niet: de melding is voor haar weg.
    await expect(
      overdragen.draagOver(wie('tara', 'teamleider'), id('M-1'), invoer({ van: null, naar: id('oost') })),
    ).rejects.toBeInstanceOf(MeldingNietGevonden);
    expect(
      await databases
        .voor(vlietdorp)
        .selectFrom('toewijzing')
        .select(['soort', 'consulent', 'van_team', 'naar_team', 'reden', 'toelichting', 'actor'])
        .where('melding', '=', id('M-1'))
        .execute(),
    ).toEqual([
      {
        soort: 'ander team',
        consulent: null,
        van_team: id('noord'),
        naar_team: id('oost'),
        reden: 'hoort bij een ander team',
        toelichting: null,
        actor: id('tara'),
      },
    ]);
    const [bijOost] = await new MeldingOpslag(databases).bijTeams(vlietdorp, [id('oost')]);
    expect(bijOost?.waaromBijTeam).toBe('ander team');
    expect(await auditOver()).toEqual([
      [id('fatima'), 'raadplegen', 'onderzoek'],
      [id('tara'), 'aan ander team overdragen', 'werk verdelen'],
      [id('fatima'), 'raadplegen geweigerd', 'onderzoek'],
      [id('tara'), 'aan ander team overdragen geweigerd', 'werk verdelen'],
    ]);
  });

  it('twee keer tegelijk: één overdracht, de ander krijgt een weigering en geen tweede rij', async () => {
    const tara = wie('tara', 'teamleider');
    const uitkomsten = await Promise.allSettled([
      overdragen.draagOver(tara, id('M-1'), invoer()),
      overdragen.draagOver(tara, id('M-1'), invoer()),
    ]);
    expect(uitkomsten.map((u) => u.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await beheer.selectFrom('toewijzing').select('id').where('melding', '=', id('M-1')).execute()).toHaveLength(
      1,
    );
    expect((await auditOver()).map(([, handeling]) => handeling).sort()).toEqual([
      'aan ander team overdragen',
      'aan ander team overdragen geweigerd',
    ]);
  });

  it('ligt de melding intussen bij een ander: 409, en niets verandert', async () => {
    await beheer
      .updateTable('melding')
      .set({ toegewezen_aan: id('daan') })
      .where('id', '=', id('M-1'))
      .execute();
    await expect(overdragen.draagOver(wie('tara', 'teamleider'), id('M-1'), invoer())).rejects.toBeInstanceOf(
      ToewijzingVeranderd,
    );
    expect(await zaak()).toMatchObject({ team: id('noord'), toegewezen_aan: id('daan') });
  });

  it('de teamleider ziet alleen teams van de Wmo met een teamleider, niet het eigen', async () => {
    const { teams } = await new MijnTeamsBekijken(new MijnTeamsOpslag(databases), () => new Date().toISOString()).voor(
      wie('tara', 'teamleider'),
    );
    const andere = teams[0]?.andereTeams.filter((t) => t.id.endsWith(run));
    expect(andere).toEqual([{ id: id('oost'), naam: 'Team Oost' }]);
  });
});

describe('het team dat nieuwe meldingen krijgt (R-023, AUD-017)', () => {
  it('na de keuze van de beheerder komt een nieuwe melding bij dat team binnen; wat er al ligt, blijft liggen', async () => {
    const bram = { id: id('bram'), gemeente: vlietdorp, rollen: ['beheerder'] };
    const teams = new TeamsBeheren(new BeheerOpslag(teambeheer), randomUUID);
    const eerst = await beheer.selectFrom('gemeente_instelling').select('wmo_team').executeTakeFirstOrThrow();
    try {
      expect(await teams.laatOntvangen(bram, id('oost'))).toMatchObject({ id: id('oost'), ontvangtNieuweZaken: true });
      expect((await teams.teams(bram)).teams.filter((t) => t.domein === 'wmo' && t.ontvangtNieuweZaken)).toMatchObject([
        { id: id('oost') },
      ]);

      const bsn = parseBsn(await vrijTestnummer());
      const melding = id('M-nieuw');
      await new MeldingIndienen(
        new ZaakOpslag(databases),
        new PersoonKoppelen(new GesimuleerdeBrp({ vlietdorp: { [bsn]: KEES_GEGEVENS } }), randomUUID),
        () => melding,
        () => NU,
      ).indienen(
        { id: id('inlog'), gemeente: vlietdorp, rollen: ['inwoner'], bsn },
        { melding: { voor: 'zichzelf' }, hulpvraag: 'Synthetische hulpvraag' },
      );

      expect(
        await beheer.selectFrom('melding').select('team').where('id', '=', melding).executeTakeFirstOrThrow(),
      ).toEqual({ team: id('oost') });
      expect((await zaak()).team).toBe(id('noord'));
      expect(
        await beheer
          .selectFrom('audit')
          .select(['handeling', 'objecttype', 'doel', 'actortype'])
          .where('actor', '=', bram.id)
          .where('doel', '=', 'inrichting beheren')
          .execute(),
      ).toEqual([
        {
          handeling: 'wijzigen',
          objecttype: 'gemeente_instelling',
          doel: 'inrichting beheren',
          actortype: 'medewerker',
        },
      ]);
    } finally {
      await beheer.updateTable('gemeente_instelling').set(eerst).execute();
    }
  });
});

/** Een testnummer dat deze database nog niet kent (LES-0011). */
async function vrijTestnummer(): Promise<string> {
  for (let poging = 0; poging < 200; poging += 1) {
    const bsn = willekeurigTestnummer();
    if (!(await beheer.selectFrom('persoon').select('id').where('bsn', '=', bsn).executeTakeFirst())) return bsn;
  }
  throw new Error('Geen vrij testnummer meer in deze database; gooi het volume weg met pnpm infra:down');
}
