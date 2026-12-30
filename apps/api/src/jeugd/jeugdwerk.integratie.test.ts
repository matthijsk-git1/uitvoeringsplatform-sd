import { randomUUID } from 'node:crypto';
import { type Kysely, sql } from 'kysely';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BeheerOpslag } from '../beheer/adapters/database/beheer-opslag.js';
import { BeheerGeweigerd } from '../beheer/application/beheerhandeling.js';
import { TeamsBeheren } from '../beheer/application/teams-beheren.js';
import type { Schema } from '../database/schema.js';
import { GeheugenInhoudsopslag } from '../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { leesConfiguratie, leesTeambeheerConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { beheerdatabase, nietInDeLijst, zetJeugdaanvraagKlaar } from '../testhulp/jeugd.testhulp.js';
import { JeugdOpslag } from './adapters/database/jeugd-opslag.js';
import { JeugdwerkOpslag } from './adapters/database/jeugdwerk-opslag.js';
import { jeugdOpenWerk } from './adapters/database/open-werk.js';
import { JeugdstandPastNiet } from './application/eigen-aanvraag.js';
import { Beoordelen } from './application/beoordelen.js';
import { GezagBehandelen } from './application/gezag-behandelen.js';
import { JeugdtoewijzingVeranderd, JeugdwerkVerdelen } from './application/jeugdwerk-verdelen.js';
import { JeugddocumentenBehandelen } from './application/jeugddocumenten-consulent.js';
import { JeugdaanvraagNietGevonden, type Jeugdmedewerker } from './application/jeugdmedewerker.js';
import type { Jeugdwerkopslag } from './application/jeugdwerkopslag.js';
import { JeugdstappenBekijken } from './application/jeugdstappen-bekijken.js';
import { JeugdzakenBehandelen } from './application/jeugdzaken-behandelen.js';

// Behandelen en verdelen bij Jeugd op een echte database (R-041 in docs/context/jeugd/regels.md; migratie 0046), met de
// rechten van de app-rol en van het teambeheer. Eigen team, medewerkers en aanvraag per test (LES-0011).
const configuratie = leesConfiguratie(process.env);
const toegestaan = configuratie.gemeenten.map((g) => g.gemeente);
const VLIETDORP: GemeenteId = parseGemeente('vlietdorp', toegestaan);
const HEUVELSTAD: GemeenteId = parseGemeente('heuvelstad', toegestaan);
const NU = '2027-02-22T10:00:00.000Z';

/** De inhoud in het geheugen, met sleutels die per run uniek zijn; de echte objectopslag heeft haar eigen test. */
class GeheugenInhoudsopslagPerRun extends GeheugenInhoudsopslag {
  constructor(private readonly voorvoegsel: string) {
    super();
  }

  override async bewaar(gemeente: GemeenteId, inhoud: Uint8Array) {
    const bewaard = await super.bewaar(gemeente, inhoud);
    this.objecten.set(`${gemeente}/${this.voorvoegsel}-${bewaard.sleutel}/v1`, inhoud);
    return { ...bewaard, sleutel: `${this.voorvoegsel}-${bewaard.sleutel}` };
  }
}

let databases: GemeenteDatabases;
let teambeheer: GemeenteDatabases;
let beheer: Kysely<Schema>;
let zaken: JeugdzakenBehandelen;
let werk: JeugdwerkVerdelen;
let gezag: GezagBehandelen;
let teams: TeamsBeheren;

let run: string;
let team: string;
let aanvraag: string;
let JASMIJN: Jeugdmedewerker;
let JELLE: Jeugdmedewerker;
let JOOST: Jeugdmedewerker;
const BRAM = { id: 'u-bram-jeugdwerk', gemeente: VLIETDORP, rollen: ['beheerder'] };

beforeAll(() => {
  databases = new GemeenteDatabases(configuratie);
  teambeheer = new GemeenteDatabases(leesTeambeheerConfiguratie(process.env));
  beheer = beheerdatabase('vlietdorp');
  const opslag = new JeugdwerkOpslag(databases);
  zaken = new JeugdzakenBehandelen(opslag, () => NU);
  werk = new JeugdwerkVerdelen(opslag, () => NU);
  gezag = new GezagBehandelen(opslag, () => NU);
  teams = new TeamsBeheren(new BeheerOpslag(teambeheer), randomUUID);
});

afterAll(async () => {
  await beheer?.destroy();
  await databases?.onModuleDestroy();
  await teambeheer?.onModuleDestroy();
});

beforeEach(async () => {
  run = randomUUID().slice(0, 8);
  team = `jeugd-${run}`;
  aanvraag = `JA-${run}`;
  const wie = (naam: string, rol: string): Jeugdmedewerker => ({
    id: `u-${naam}-${run}`,
    gemeente: VLIETDORP,
    rollen: [rol],
  });
  JASMIJN = wie('jasmijn', 'jeugdconsulent');
  JELLE = wie('jelle', 'jeugdconsulent');
  JOOST = wie('joost', 'jeugdteamleider');
  await beheer.transaction().execute(async (trx) => {
    await zetJeugdaanvraagKlaar(trx, run);
    await trx
      .insertInto('teamlid')
      .values([JASMIJN, JELLE, JOOST].map((m) => ({ team, medewerker: m.id, rol: m.rollen[0] ?? '' })))
      .execute();
    await trx.insertInto('medewerker').values({ id: JASMIJN.id, weergavenaam: 'Jasmijn Synthetisch' }).execute();
  });
});

// V-J26: wat een medewerker in een van deze tests met de aanvraag deed, vindt de ouder terug in "Wie zag mijn gegevens" (R-024 van wmo-melding).
afterEach(async () => {
  const actoren = [JASMIJN, JELLE, JOOST].map((m) => m.id);
  expect(await nietInDeLijst(beheer, databases, VLIETDORP, [aanvraag], actoren)).toEqual([]);
});

const geefAan = (naar: Jeugdmedewerker, van: Jeugdmedewerker | null = null) =>
  werk.wijsToe(JOOST, aanvraag, { van: van?.id ?? null, naar: naar.id, ...(van && { reden: 'afwezig' }) });
const auditOver = async (gemeente = VLIETDORP) =>
  (
    await databases
      .voor(gemeente)
      .selectFrom('audit')
      .select(['actor', 'handeling'])
      .where('object_id', '=', aanvraag)
      .orderBy('id')
      .execute()
  ).map((r) => [r.actor, r.handeling]);
const toewijzingen = () =>
  databases
    .voor(VLIETDORP)
    .selectFrom('jeugdtoewijzing')
    .select(['nummer', 'consulent', 'reden'])
    .where('aanvraag', '=', aanvraag)
    .orderBy('nummer')
    .execute();

/** Een andere transactie met de lock op de aanvraag, en zo nodig op het team; ze doet haar werk pas na `laatDoor`. */
async function metLock(
  opTeam: boolean,
  werkMetLock: (opslag: Jeugdwerkopslag) => Promise<void>,
): Promise<{ readonly klaar: Promise<void>; readonly laatDoor: () => void }> {
  let laatDoor = () => {};
  const wacht = new Promise<void>((ok) => (laatDoor = ok));
  let heeftLock = () => {};
  const gelockt = new Promise<void>((ok) => (heeftLock = ok));
  const klaar = new JeugdwerkOpslag(databases).binnen(VLIETDORP, async (opslag) => {
    if (opTeam) await opslag.vergrendelTeam(team);
    await opslag.vergrendelAanvraag(aanvraag);
    heeftLock();
    await wacht;
    await werkMetLock(opslag);
  });
  await gelockt;
  return { klaar, laatDoor };
}

const totIemandWacht = () =>
  expect
    .poll(async () => {
      const { rows } = await sql<{ n: string }>`select count(*) n from pg_stat_activity
        where datname = current_database() and cardinality(pg_blocking_pids(pid)) > 0`.execute(beheer);
      return Number(rows[0]?.n);
    })
    .toBeGreaterThan(0);

describe('behandelen en verdelen op een echte database', () => {
  it('boven het team de aanvragen waarbij de e-mail na 48 uur niet weg is, tot de kennisgever klaar is (R-037, AUD-045)', async () => {
    // In een verre toekomst, met een klok die nog verder staat: een draaiende kennisgever raakt het bericht niet aan.
    const signaalOp = async (nu: string) =>
      (await new JeugdwerkVerdelen(new JeugdwerkOpslag(databases), () => nu).teams(JOOST)).map((t) => [
        t.id,
        t.emailNietVerstuurd,
      ]);
    const { id: voorkeur } = await beheer
      .insertInto('kennisgevingvoorkeur')
      .values({
        persoon: `ouder-${run}`,
        adres: 'olga@voorbeeld.example',
        wil_kennisgeving: true,
        tijdstip: '2098-01-01T09:00:00Z',
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    const poging = (uitkomst: string, reden: string, tijdstip: string) =>
      beheer
        .insertInto('jeugdkennisgeving')
        .values({ bericht: `b-${run}`, tijdstip, uitkomst, reden, voorkeur })
        .execute();
    await beheer
      .insertInto('jeugdbericht')
      .values({
        id: `b-${run}`,
        aanvraag,
        persoon: `ouder-${run}`,
        soort: 'aanvraag ingetrokken',
        inhoud: '{}',
        datum: null,
        toegankelijk_op: '2098-01-03T09:00:00Z',
      })
      .execute();
    await poging('mislukt', 'gezagsbron', '2098-01-03T09:01:00Z');

    expect(await signaalOp('2098-01-05T09:00:00.000Z')).toEqual([[team, []]]);
    expect(await signaalOp('2098-01-05T09:00:00.001Z')).toEqual([
      [team, [{ id: aanvraag, zaaknummer: expect.stringMatching(/^\d{4}-\d{6}$/) }]],
    ]);

    await poging('niet verstuurd', 'niet meer bevoegd', '2098-01-05T09:02:00Z');
    expect(await signaalOp('2098-01-05T09:03:00.000Z')).toEqual([[team, []]]);
  });

  it('toewijzen, zien, oppakken, herverdelen: de vorige ziet niets meer en de nieuwe pakt zelf op (V-J11)', async () => {
    expect(await werk.teams(JOOST)).toMatchObject([
      {
        id: team,
        consulenten: [
          { id: JASMIJN.id, naam: 'Jasmijn Synthetisch' },
          { id: JELLE.id, naam: null },
        ],
        aanvragen: [{ id: aanvraag, stand: 'nog niet toegewezen', consulent: null }],
      },
    ]);
    await geefAan(JASMIJN);
    expect(await zaken.inzien(JASMIJN, aanvraag)).toMatchObject({
      stand: 'toegewezen',
      kind: { naam: 'Kai Synthetisch', leeftijd: 7 },
      aanvrager: { naam: 'Olga Synthetisch' },
    });
    await zaken.pakOp(JASMIJN, aanvraag);
    expect(await zaken.werkvoorraad(JASMIJN)).toMatchObject([{ id: aanvraag, stand: 'in behandeling' }]);

    await geefAan(JELLE, JASMIJN);
    expect(await zaken.werkvoorraad(JASMIJN)).toEqual([]);
    await expect(zaken.pakOp(JASMIJN, aanvraag)).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    expect(await zaken.werkvoorraad(JELLE)).toMatchObject([{ id: aanvraag, stand: 'toegewezen' }]);
    expect(await toewijzingen()).toEqual([
      { nummer: 1, consulent: JASMIJN.id, reden: null },
      { nummer: 2, consulent: JELLE.id, reden: 'afwezig' },
    ]);
    expect(await auditOver()).toEqual([
      [JOOST.id, 'raadplegen'],
      [JOOST.id, 'toewijzen'],
      [JASMIJN.id, 'raadplegen'],
      [JASMIJN.id, 'oppakken'],
      [JASMIJN.id, 'raadplegen'],
      [JOOST.id, 'herverdelen'],
      [JASMIJN.id, 'oppakken geweigerd'],
      [JELLE.id, 'raadplegen'],
    ]);
  });

  it('naar een ander Jeugdteam: niemand van het oude team kan er nog bij, en het nieuwe team wijst zelf toe, zonder reden (AUD-017)', async () => {
    const oost = `jeugd-oost-${run}`;
    const JUDITH: Jeugdmedewerker = { id: `u-judith-${run}`, gemeente: VLIETDORP, rollen: ['jeugdteamleider'] };
    const JANNES: Jeugdmedewerker = { id: `u-jannes-${run}`, gemeente: VLIETDORP, rollen: ['jeugdconsulent'] };
    await beheer.insertInto('team').values({ id: oost, naam: 'Jeugd Oost', domein: 'jeugd' }).execute();
    await beheer
      .insertInto('teamlid')
      .values([
        { team: oost, medewerker: JUDITH.id, rol: 'jeugdteamleider' },
        { team: oost, medewerker: JANNES.id, rol: 'jeugdconsulent' },
      ])
      .execute();
    await geefAan(JASMIJN);
    await zaken.pakOp(JASMIJN, aanvraag);
    const eigen = (await werk.teams(JOOST)).find((t) => t.id === team);
    expect(eigen?.andereTeams.filter((t) => t.id.endsWith(run))).toEqual([{ id: oost, naam: 'Jeugd Oost' }]);

    expect(
      await werk.naarAnderTeam(JOOST, aanvraag, {
        van: JASMIJN.id,
        naar: oost,
        reden: 'anders',
        toelichting: 'Synthetische toelichting',
      }),
    ).toEqual({ id: aanvraag, team: oost });

    await expect(zaken.inzien(JASMIJN, aanvraag)).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    expect((await werk.teams(JOOST)).flatMap((t) => t.aanvragen)).toEqual([]);
    expect((await werk.teams(JUDITH)).flatMap((t) => t.aanvragen)).toMatchObject([
      { id: aanvraag, stand: 'nog niet toegewezen', consulent: null },
    ]);
    await expect(geefAan(JELLE, JASMIJN)).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);

    await werk.wijsToe(JUDITH, aanvraag, { van: null, naar: JANNES.id });
    expect(await zaken.inzien(JANNES, aanvraag)).toMatchObject({ id: aanvraag });
    expect(await toewijzingen()).toEqual([
      { nummer: 1, consulent: JASMIJN.id, reden: null },
      { nummer: 2, consulent: null, reden: 'anders' },
      { nummer: 3, consulent: JANNES.id, reden: null },
    ]);
    expect((await auditOver()).filter(([, h]) => h?.startsWith('aan ander team'))).toEqual([
      [JOOST.id, 'aan ander team overdragen'],
    ]);
  });

  it('waar de aanvraag ligt (R-084): een ander team zonder consulent telt vanaf het verplaatsen, verder verplaatsen niet', async () => {
    const ligt = async (op: string) => {
      const bekijken = new JeugdstappenBekijken(new JeugdwerkOpslag(databases), () => op);
      return (await bekijken.overzicht(JOOST)).teams.flatMap((t) =>
        t.stappen.filter((s) => s.aantal > 0).map((s) => [t.id, s.stap, s.aantal, s.langstWachtend]),
      );
    };
    const oost = `jeugd-oost-${run}`;
    await beheer.insertInto('team').values({ id: oost, naam: 'Jeugd Oost', domein: 'jeugd' }).execute();
    await beheer.insertInto('teamlid').values({ team: oost, medewerker: JOOST.id, rol: 'jeugdteamleider' }).execute();
    // Ontvangen op 8 februari.
    expect(await ligt('2027-02-20T10:00:00.000Z')).toEqual([[team, 'toewijzen', 1, 12]]);
    const opslag = new JeugdwerkOpslag(databases);
    const op = (tijdstip: string) => new JeugdwerkVerdelen(opslag, () => tijdstip);
    await op('2027-02-22T10:00:00.000Z').wijsToe(JOOST, aanvraag, { van: null, naar: JASMIJN.id });
    await op('2027-02-24T10:00:00.000Z').wijsToe(JOOST, aanvraag, {
      van: JASMIJN.id,
      naar: JELLE.id,
      reden: 'afwezig',
    });
    expect(await ligt('2027-02-26T10:00:00.000Z')).toEqual([[team, 'voorbereiden', 1, 4]]);
    const verplaats = { reden: 'anders', toelichting: 'Synthetische toelichting' } as const;
    await op('2027-03-01T10:00:00.000Z').naarAnderTeam(JOOST, aanvraag, { van: JELLE.id, naar: oost, ...verplaats });
    expect(await ligt('2027-03-03T10:00:00.000Z')).toEqual([[oost, 'toewijzen', 1, 2]]);
    await op('2027-03-04T10:00:00.000Z').naarAnderTeam(JOOST, aanvraag, { van: null, naar: team, ...verplaats });
    expect(await ligt('2027-03-06T10:00:00.000Z')).toEqual([[team, 'toewijzen', 1, 5]]);
  });

  it('het werk van een consulent in één keer overdragen: wat intussen dichtging, gaat niet mee (AUD-069)', async () => {
    await geefAan(JASMIJN);
    await zaken.pakOp(JASMIJN, aanvraag);

    expect(await werk.eigenTeams(JOOST)).toEqual([
      {
        id: team,
        naam: expect.any(String),
        consulenten: [
          { id: JASMIJN.id, naam: 'Jasmijn Synthetisch' },
          { id: JELLE.id, naam: null },
        ],
      },
    ]);
    const verzoek = { van: JASMIJN.id, naar: JELLE.id, reden: 'anders', toelichting: 'Synthetische toelichting' };
    // Twee opdrachten tegelijk: de tweede wacht op het team en vindt dan niets meer bij Jasmijn.
    const beide = await Promise.all([werk.draagOver(JOOST, team, verzoek), werk.draagOver(JOOST, team, verzoek)]);

    expect(beide.map((o) => o.aanvragen.length).sort()).toEqual([0, 1]);
    expect(await toewijzingen()).toEqual([
      { nummer: 1, consulent: JASMIJN.id, reden: null },
      { nummer: 2, consulent: JELLE.id, reden: 'anders' },
    ]);
    await expect(zaken.inzien(JASMIJN, aanvraag)).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    expect(await zaken.inzien(JELLE, aanvraag)).toMatchObject({ stand: 'toegewezen' });
    expect((await auditOver()).filter(([, h]) => h === 'overdragen')).toEqual([[JOOST.id, 'overdragen']]);

    // Sluit Jelle het dossier terwijl de volgende opdracht wacht, dan blijft het bij Jelle.
    const { klaar, laatDoor } = await metLock(false, (opslag) =>
      opslag.voegSluitingToe({ aanvraag, actor: JELLE.id, tijdstip: NU, retourenGezien: 0 }),
    );
    const terug = werk.draagOver(JOOST, team, { van: JELLE.id, naar: JASMIJN.id, reden: 'afwezig' });
    await totIemandWacht();
    laatDoor();
    await klaar;
    expect((await terug).aanvragen).toEqual([]);
    expect(await toewijzingen()).toHaveLength(2);
  });

  it('in een andere gemeente bestaat het nummer niet; de auditregel staat daar (V-J23)', async () => {
    await geefAan(JASMIJN);
    const voor = await auditOver();
    await expect(zaken.inzien({ ...JASMIJN, gemeente: HEUVELSTAD }, aanvraag)).rejects.toBeInstanceOf(
      JeugdaanvraagNietGevonden,
    );
    expect(await auditOver(HEUVELSTAD)).toEqual([[JASMIJN.id, 'raadplegen geweigerd']]);
    expect(await auditOver()).toEqual(voor);
  });

  it('twee teamleiders tegelijk: één toewijzing, de ander krijgt "toewijzing veranderd"', async () => {
    const uitkomsten = await Promise.allSettled([geefAan(JASMIJN), geefAan(JELLE)]);
    expect(uitkomsten.map((u) => u.status).sort()).toEqual(['fulfilled', 'rejected']);
    const geweigerd = uitkomsten.find((u) => u.status === 'rejected');
    expect(geweigerd?.reason).toBeInstanceOf(JeugdtoewijzingVeranderd);
    expect(await toewijzingen()).toHaveLength(1);
  });

  it('twee keer tegelijk oppakken: één oppakking en één auditregel', async () => {
    await geefAan(JASMIJN);
    await Promise.all([zaken.pakOp(JASMIJN, aanvraag), zaken.pakOp(JASMIJN, aanvraag)]);
    expect((await auditOver()).filter(([, handeling]) => handeling === 'oppakken')).toHaveLength(1);
  });

  it('oppakken wacht op een herverdeling die loopt, en wordt daarna geweigerd (LES-0015)', async () => {
    await geefAan(JASMIJN);
    const { klaar: herverdeling, laatDoor } = await metLock(true, async (opslag) =>
      opslag.voegToewijzingToe({
        aanvraag,
        nummer: 2,
        consulent: JELLE.id,
        reden: 'afwezig',
        toelichting: null,
        actor: JOOST.id,
        tijdstip: NU,
      }),
    );
    const oppakken = zaken.pakOp(JASMIJN, aanvraag).catch((f: unknown) => f);
    await totIemandWacht();
    laatDoor();
    await herverdeling;
    expect(await oppakken).toBeInstanceOf(JeugdaanvraagNietGevonden);
  });

  describe('het gezag (R-039 en R-040; migratie 0047)', () => {
    const vaststelling = (antwoord: string, tijdstip: string, uitkomst = 'niet bevoegd') =>
      databases
        .voor(VLIETDORP)
        .insertInto('jeugdbevoegdheid')
        .values({
          id: randomUUID(),
          ouder: `ouder-${run}`,
          jeugdige: `kind-${run}`,
          aanvraag: null,
          handeling: 'inzien',
          bron: 'proef',
          antwoord,
          uitkomst,
          tijdstip,
        })
        .execute();
    const opgepakt = async () => {
      await geefAan(JASMIJN);
      await zaken.pakOp(JASMIJN, aanvraag);
    };
    const geblokkeerd = () =>
      new JeugdOpslag(databases).binnen(VLIETDORP, (o) => o.isGeblokkeerd(`ouder-${run}`, `kind-${run}`));

    it('het laatste antwoord telt, niet een storing daarna; elke uitkomst over de andere ouder blijft staan (V-J10)', async () => {
      await opgepakt();
      await vaststelling('eenhoofdig ouderlijk gezag', '2027-02-08T09:15:00Z', 'bevoegd');
      await vaststelling('gezamenlijk ouderlijk gezag', '2027-02-09T09:15:00Z', 'bevoegd');
      await vaststelling('bron niet bereikbaar', '2027-02-10T09:15:00Z', 'bron niet bereikbaar');
      await gezag.legAndereOuderVast(JASMIJN, aanvraag, {
        uitkomst: 'geen bezwaar gebleken',
        dag: '2027-02-10',
        manier: 'telefoon',
      });
      await gezag.legAndereOuderVast(JASMIJN, aanvraag, { uitkomst: 'bezwaar', dag: '2027-02-12', manier: 'e-mail' });

      expect(await zaken.inzien(JASMIJN, aanvraag)).toMatchObject({
        gezag: { antwoord: 'gezamenlijk ouderlijk gezag', inOnderzoek: false, op: '2027-02-09T09:15:00.000Z' },
        andereOuder: {
          nodig: true,
          houdtTegen: 'bezwaar van de andere ouder',
          uitkomsten: [
            { uitkomst: 'bezwaar', dag: '2027-02-12', manier: 'e-mail', vastgelegdOp: NU },
            { uitkomst: 'geen bezwaar gebleken', dag: '2027-02-10', manier: 'telefoon', vastgelegdOp: NU },
          ],
        },
        taken: ['andere ouder'],
      });
    });

    it('een blokkade geldt meteen voor de route van de ouder, en opheffen ook; twee tegelijk geeft er één (V-J6)', async () => {
      await opgepakt();
      expect(await geblokkeerd()).toBe(false);
      const blokkeer = () => gezag.blokkeer(JASMIJN, aanvraag, { reden: 'uitspraak nog niet in de bron' });
      const uitkomsten = await Promise.allSettled([blokkeer(), blokkeer()]);
      expect(uitkomsten.map((u) => u.status).sort()).toEqual(['fulfilled', 'rejected']);
      expect(uitkomsten.find((u) => u.status === 'rejected')?.reason).toEqual(new JeugdstandPastNiet('al geblokkeerd'));
      expect(await geblokkeerd()).toBe(true);

      await gezag.hefBlokkadeOp(JASMIJN, aanvraag);
      expect(await geblokkeerd()).toBe(false);
      expect((await auditOver()).slice(-3).map(([, handeling]) => handeling)).toEqual([
        'blokkeren',
        'blokkeren geweigerd',
        'blokkade opheffen',
      ]);
    });
  });

  it('de beoordeling en een document (R-042; migratie 0048): versies, vrijgave en twee schermen tegelijk', async () => {
    await geefAan(JASMIJN);
    await zaken.pakOp(JASMIJN, aanvraag);
    const opslag = new JeugdwerkOpslag(databases);
    const beoordelen = new Beoordelen(opslag, () => NU);
    const VOL = {
      hulpvraag: 'a',
      problemen: 'b',
      nodigeHulp: 'c',
      eigenMogelijkheden: 'd',
      andereWet: 'e',
      betrokkenheidKind: 'f',
      verantwoordelijke: 'g',
    };
    const twee = await Promise.allSettled([0, 0].map((v) => beoordelen.slaOp(JASMIJN, aanvraag, v, VOL)));
    expect(twee.map((u) => u.status).sort()).toEqual(['fulfilled', 'rejected']);
    const zaakkop = {
      kind: { naam: 'Kai Synthetisch', leeftijd: 7 },
      aanvrager: { naam: 'Olga Synthetisch' },
      stand: 'in behandeling',
      termijn: { status: 'ruim', resterendeDagen: 42 },
    };
    expect(await beoordelen.inzien(JASMIJN, aanvraag)).toEqual({
      ...VOL,
      aanvraag,
      zaaknummer: expect.stringMatching(/^\d{4}-\d{6}$/),
      versie: 1,
      opgeslagenOp: NU,
      ontbreekt: [],
      zaakkop,
    });
    // Zonder concept telt ook wie de beoordeling schreef als voorbereider (R-043, GC-224).
    const stukken = await opslag.binnen(VLIETDORP, (o) => o.besluitstukken(aanvraag));
    expect(stukken.voorbereiders).toEqual([JASMIJN.id]);

    const id = `JD-${run}`;
    const documenten = new JeugddocumentenBehandelen(
      opslag,
      new GeheugenInhoudsopslagPerRun(run),
      () => NU,
      () => id,
    );
    const inhoud = new TextEncoder().encode('%PDF-1.7 synthetisch');
    const toegevoegd = await documenten.voegToe(JASMIJN, aanvraag, { soort: 'stuk van de ouder', inhoud });
    expect((await documenten.haal(JASMIJN, aanvraag, id)).inhoud).toEqual(inhoud);
    await documenten.geefVrij(JASMIJN, aanvraag, id);
    expect(await documenten.lijst(JASMIJN, aanvraag)).toEqual({
      zaaknummer: expect.stringMatching(/^\d{4}-\d{6}$/),
      zaakkop,
      documenten: [{ ...toegevoegd, vrijgegevenOp: NU }],
    });
    const vanDeOuder = await new JeugdOpslag(databases).binnen(VLIETDORP, (o) => o.documenten(aanvraag));
    expect(vanDeOuder.map((d) => [d.id, d.soort, d.vrijgegevenOp])).toEqual([[id, 'stuk van de ouder', NU]]);
  });

  it('het beheer houdt een jeugdconsulent met een aanvraag vast, en laat hem gaan na het herverdelen (BH8)', async () => {
    await geefAan(JASMIJN);
    const weg = () => teams.beeindigLid(BRAM, team, { medewerker: JASMIJN.id, rol: 'jeugdconsulent' });
    await expect(weg()).rejects.toEqual(new BeheerGeweigerd('nog werk in dit team'));
    await geefAan(JELLE, JASMIJN);
    expect((await weg()).leden.map((l) => l.medewerker)).not.toContain(JASMIJN.id);
    const tel = (wie: Jeugdmedewerker) =>
      teambeheer
        .voor(VLIETDORP)
        .transaction()
        .execute((trx) => jeugdOpenWerk(trx, team, wie.id));
    expect([await tel(JASMIJN), await tel(JELLE)]).toEqual([0, 1]);
  });

  it('het beheer geeft een Jeugdteam geen Wmo-rol, en ziet het domein van elk team', async () => {
    await expect(teams.voegLidToe(BRAM, team, { medewerker: JASMIJN.id, rol: 'consulent' })).rejects.toEqual(
      new BeheerGeweigerd('rol past niet bij het team'),
    );
    expect((await teams.teams(BRAM)).teams.find((t) => t.id === team)?.domein).toBe('jeugd');
  });
});
