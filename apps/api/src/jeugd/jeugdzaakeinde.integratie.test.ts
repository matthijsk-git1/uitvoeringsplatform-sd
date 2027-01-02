import { randomUUID } from 'node:crypto';
import { type Kysely, sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../bezet/melding-bezet.js';
import type { Schema } from '../database/schema.js';
import { leesConfiguratie, leesKennisgeverConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import type { Gezagsbron } from '../personen/application/gezagsbron.js';
import { parseBsn } from '../personen/domain/koppelen.js';
import { vrijeTestnummers } from '../testhulp/bsn.testhulp.js';
import { beheerdatabase, nietInDeLijst, zetJeugdaanvraagKlaar } from '../testhulp/jeugd.testhulp.js';
import { JeugdkennisgevingOpslag } from './adapters/database/jeugdkennisgeving-opslag.js';
import { JeugdOpslag } from './adapters/database/jeugd-opslag.js';
import { JeugdwerkOpslag } from './adapters/database/jeugdwerk-opslag.js';
import { jeugdOpenWerk } from './adapters/database/open-werk.js';
import { JeugdaanvraagDoorsturen } from './application/aanvraag-doorsturen.js';
import type { Jeugdmedewerker } from './application/jeugdmedewerker.js';
import { JeugdwerkVerdelen } from './application/jeugdwerk-verdelen.js';
import { JeugdzaakSluiten } from './application/jeugdzaak-sluiten.js';
import { JeugdzaakeindeInzien } from './application/jeugdzaakeinde-inzien.js';
import { JeugdzakenBehandelen } from './application/jeugdzaken-behandelen.js';
import type { KinderenToetsen } from './application/kinderen-toetsen.js';

// Doorsturen, sluiten zonder besluit en heropenen op een echte database (R-095 en R-096 in docs/context/jeugd/regels.md; migratie 0136). Eigen team, gezin en
// twee aanvragen over hetzelfde kind per test (LES-0011). Synthetisch.
const configuratie = leesConfiguratie(process.env);
const VLIETDORP: GemeenteId = parseGemeente(
  'vlietdorp',
  configuratie.gemeenten.map((g) => g.gemeente),
);

let databases: GemeenteDatabases;
let kennisgeverdatabases: GemeenteDatabases;
let beheer: Kysely<Schema>;
let werk: JeugdwerkOpslag;
let doorsturen: JeugdaanvraagDoorsturen;
let sluiten: JeugdzaakSluiten;
let inzien: JeugdzaakeindeInzien;
let zaken: JeugdzakenBehandelen;
let verdelen: JeugdwerkVerdelen;

let nu: string;
let run: string;
let eerste: string;
let tweede: string;
let nummer: Record<string, string>;
let JASMIJN: Jeugdmedewerker;
let JELLE: Jeugdmedewerker;
let JOOST: Jeugdmedewerker;

beforeAll(() => {
  databases = new GemeenteDatabases(configuratie);
  kennisgeverdatabases = new GemeenteDatabases(leesKennisgeverConfiguratie(process.env));
  beheer = beheerdatabase('vlietdorp');
  werk = new JeugdwerkOpslag(databases);
  const klok = () => nu;
  const toets: Pick<KinderenToetsen, 'vanDeAanvrager'> = {
    vanDeAanvrager: async (_gemeente, aanvraag, handeling, tijdstip) => ({
      bevoegdheid: { regel: 'R-039', uitkomst: 'bevoegd', andereOuderNodig: false },
      legVast: (o) =>
        o.voegVaststellingToe({
          id: `JV-${randomUUID()}`,
          ouder: `ouder-${run}`,
          jeugdige: `kind-${run}`,
          aanvraag,
          handeling,
          bron: 'proef',
          antwoord: 'eenhoofdig ouderlijk gezag',
          inOnderzoek: false,
          uitkomst: 'bevoegd',
          tijdstip,
        }),
    }),
  };
  doorsturen = new JeugdaanvraagDoorsturen(werk, toets, klok, randomUUID);
  sluiten = new JeugdzaakSluiten(werk, toets, klok, randomUUID);
  inzien = new JeugdzaakeindeInzien(werk, toets, klok);
  zaken = new JeugdzakenBehandelen(werk, klok);
  verdelen = new JeugdwerkVerdelen(werk, klok);
});

afterAll(async () => {
  await beheer?.destroy();
  await databases?.onModuleDestroy();
  await kennisgeverdatabases?.onModuleDestroy();
});

beforeEach(async () => {
  run = randomUUID().slice(0, 8);
  [eerste, tweede] = [`JA-${run}`, `JA-${run}-2`];
  nu = '2027-02-17T10:00:00.000Z';
  const wie = (naam: string, rol: string): Jeugdmedewerker => ({
    id: `u-${naam}-${run}`,
    gemeente: VLIETDORP,
    rollen: [rol],
  });
  JASMIJN = wie('jasmijn', 'jeugdconsulent');
  JELLE = wie('jelle', 'jeugdconsulent');
  JOOST = wie('joost', 'jeugdteamleider');
  await beheer.transaction().execute(async (trx) => {
    await zetJeugdaanvraagKlaar(trx, run, { instemmingPortaalOp: '2027-02-08T09:15:00Z' });
    const kopie = await trx
      .selectFrom('jeugdaanvraag')
      .select(['team', 'weg', 'ontvangen_op', 'datum_van_ontvangst', 'voorziening', 'hulpvraag'])
      .where('id', '=', eerste)
      .executeTakeFirstOrThrow();
    await trx
      .insertInto('jeugdaanvraag')
      .values({ ...kopie, id: tweede, ontvangen_op: kopie.ontvangen_op.toISOString() })
      .execute();
    await sql`insert into jeugdbetrokkenheid (aanvraag, rol, persoon, koppelgrond, koppelherkomst)
      select ${tweede}, rol, persoon, koppelgrond, koppelherkomst from jeugdbetrokkenheid where aanvraag = ${eerste}`.execute(
      trx,
    );
    await trx
      .insertInto('teamlid')
      .values([JASMIJN, JELLE, JOOST].map((m) => ({ team: `jeugd-${run}`, medewerker: m.id, rol: m.rollen[0] ?? '' })))
      .execute();
  });
  const rijen = await beheer
    .selectFrom('jeugdaanvraag')
    .select(['id', 'zaaknummer'])
    .where('id', 'in', [eerste, tweede])
    .execute();
  nummer = Object.fromEntries(rijen.map((r) => [r.id, r.zaaknummer]));
  for (const id of [eerste, tweede]) {
    await verdelen.wijsToe(JOOST, id, { van: null, naar: JASMIJN.id });
    await zaken.pakOp(JASMIJN, id);
  }
});

const NAAR = { soort: 'andere instantie', naar: 'Instantie X', dag: '2027-02-17', reden: 'Synthetische reden' };
const alsDubbel = (id: string, van: string) =>
  sluiten.sluit(JASMIJN, id, { reden: 'dubbel', andereZaak: nummer[van] ?? '' });
const openWerk = () =>
  beheer.transaction().execute(async (trx) => {
    await sql`set local role teambeheer_vlietdorp`.execute(trx);
    return jeugdOpenWerk(trx, `jeugd-${run}`, JASMIJN.id);
  });
const ouderZiet = () =>
  new JeugdOpslag(databases).binnen(VLIETDORP, async (o) => ({
    berichten: (await o.berichtenVan(`ouder-${run}`)).map((b) => [b.soort, b.aanvraag]),
    einde: await o.einde(eerste),
  }));

describe('een Jeugdzaak die zonder besluit eindigt, op een echte database', () => {
  it('doorsturen: twee keer tegelijk geeft er één, met een bericht en een dicht dossier', async () => {
    const uitkomsten = await Promise.allSettled([
      doorsturen.stuurDoor(JASMIJN, eerste, NAAR),
      doorsturen.stuurDoor(JASMIJN, eerste, NAAR),
    ]);
    expect(uitkomsten.map((u) => u.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await zaken.inzien(JASMIJN, eerste)).toMatchObject({
      besluit: 'doorgestuurd',
      stand: 'gesloten',
      termijn: null,
      dossier: { geslotenOp: nu, bewaring: 'geen categorie' },
    });
    expect((await zaken.werkvoorraad(JASMIJN)).map((z) => z.id)).toEqual([tweede]);
    expect(await ouderZiet()).toEqual({
      berichten: [['doorgestuurd', eerste]],
      einde: { soort: 'doorgestuurd', op: nu },
    });
    expect((await inzien.inzien(JASMIJN, eerste)).doorsturing).toEqual({
      soort: 'andere instantie',
      naar: 'Instantie X',
      doorgestuurdOp: '2027-02-17',
      reden: 'Synthetische reden',
      vastgelegdOp: '2027-02-17',
      door: null,
      kanaal: 'portaal',
    });
    expect(await openWerk()).toBe(1);
    expect(await nietInDeLijst(beheer, databases, VLIETDORP, [eerste, tweede], [JASMIJN.id])).toEqual([]);
  });

  it('sluiten en heropenen: uit de lijsten en het open werk, en daarna precies terug', async () => {
    const voorheen = await zaken.inzien(JASMIJN, eerste);
    expect(await openWerk()).toBe(2);
    expect(await alsDubbel(eerste, tweede)).toMatchObject({ geslotenOp: '2027-02-17', kanaal: 'portaal' });
    expect(await ouderZiet()).toEqual({ berichten: [['zaak gesloten', eerste]], einde: { soort: 'gesloten', op: nu } });
    expect((await zaken.werkvoorraad(JASMIJN)).map((z) => z.id)).toEqual([tweede]);
    expect(await openWerk()).toBe(1);
    expect(await zaken.geslotenZonderBesluit(JASMIJN)).toEqual([
      {
        id: eerste,
        zaaknummer: nummer[eerste],
        voorziening: 'ambulante jeugdhulp',
        geslotenOp: '2027-02-17',
        reden: 'dubbel',
      },
    ]);

    nu = '2027-02-18T10:00:00.000Z';
    await sluiten.heropen(JASMIJN, eerste);
    nu = '2027-02-17T10:00:00.000Z';
    // Anders dan voorheen: het gezag is bij het sluiten opnieuw gevraagd, en er staat een bericht klaar.
    expect(await zaken.inzien(JASMIJN, eerste)).toEqual({
      ...voorheen,
      gezag: expect.objectContaining({ antwoord: 'eenhoofdig ouderlijk gezag' }),
      dossier: { ...voorheen.dossier, openstaand: ['besluit niet bekendgemaakt', 'mail niet verstuurd'] },
    });
    expect(await openWerk()).toBe(2);
    expect((await ouderZiet()).einde).toBeUndefined();
    expect(await zaken.geslotenZonderBesluit(JASMIJN)).toEqual([]);

    // Nog een keer: dan zijn er twee berichten, en onthoudt de zaak elke stap.
    nu = '2027-02-19T10:00:00.000Z';
    await alsDubbel(eerste, tweede);
    expect((await ouderZiet()).berichten).toHaveLength(2);
    expect(
      (await inzien.inzien(JASMIJN, eerste)).verloop.map((h) => [h.handeling, h.vastgelegdOp, h.andereZaak]),
    ).toEqual([
      ['gesloten', '2027-02-17', nummer[tweede]],
      ['heropend', '2027-02-18', null],
      ['gesloten', '2027-02-19', nummer[tweede]],
    ]);
    expect(await nietInDeLijst(beheer, databases, VLIETDORP, [eerste, tweede], [JASMIJN.id])).toEqual([]);
  });

  it('twee zaken tegelijk als dubbel van elkaar: hoogstens één gaat dicht, zonder op elkaar te blijven wachten', async () => {
    const begin = Date.now();
    const uitkomsten = await Promise.allSettled([alsDubbel(eerste, tweede), alsDubbel(tweede, eerste)]);
    expect(Date.now() - begin).toBeLessThan(1000);
    const gelukt = uitkomsten.filter((u) => u.status === 'fulfilled').length;
    expect(gelukt).toBeLessThanOrEqual(1);
    for (const u of uitkomsten) {
      if (u.status === 'rejected') expect([MeldingBezet.name, 'JeugdinvoerGeweigerd']).toContain(u.reason.name);
    }
    const dicht = await beheer
      .selectFrom('gesloten_jeugddossier')
      .select('aanvraag')
      .where('aanvraag', 'in', [eerste, tweede])
      .execute();
    expect(dicht).toHaveLength(gelukt);
  });

  it('werkt een ander aan de zaak die doorloopt, dan meteen bezet', async () => {
    await werk.binnen(VLIETDORP, async (o) => {
      await o.vergrendelAanvraag(tweede);
      await expect(alsDubbel(eerste, tweede)).rejects.toBeInstanceOf(MeldingBezet);
    });
    expect(await alsDubbel(eerste, tweede)).toMatchObject({ reden: 'dubbel' });
  });

  it('draagt een consulent al het werk over, dan gaat de gesloten zaak mee: alleen dan kan iemand haar heropenen', async () => {
    await sluiten.sluit(JASMIJN, eerste, { reden: 'overleden' });
    await verdelen.draagOver(JOOST, `jeugd-${run}`, { van: JASMIJN.id, naar: JELLE.id, reden: 'afwezig' });
    expect((await zaken.geslotenZonderBesluit(JELLE)).map((z) => z.id)).toEqual([eerste]);
    expect(await zaken.geslotenZonderBesluit(JASMIJN)).toEqual([]);
    await sluiten.heropen(JELLE, eerste);
    expect((await zaken.werkvoorraad(JELLE)).map((z) => z.id).sort()).toEqual([eerste, tweede].sort());
  });

  it('na een overlijden gaat er geen mail meer uit, ook niet over een bericht dat al klaarstond of net aan de beurt was', async () => {
    await alsDubbel(eerste, tweede);
    await sluiten.heropen(JASMIJN, eerste);
    const bron: Gezagsbron = {
      naam: 'proef',
      gezagOver: () => Promise.reject(new Error('mag niet gevraagd worden')),
      kinderenVan: async () => [],
    };
    const mail = new JeugdkennisgevingOpslag(kennisgeverdatabases, bron, randomUUID);
    const { id: bericht } = await beheer
      .selectFrom('jeugdbericht')
      .select('id')
      .where('aanvraag', '=', eerste)
      .executeTakeFirstOrThrow();
    const open = async () => (await mail.openBerichten(VLIETDORP, '2027-02-17T10:05:00.000Z')).map((b) => b.id);
    // Zonder BSN kent de mail dit gezin niet; het gaat hier om welke berichten de kennisgever ziet.
    expect(await open()).toContain(bericht);
    expect(await mail.metSlot(VLIETDORP, bericht, async () => 'aan de beurt')).toBe('aan de beurt');

    await sluiten.sluit(JASMIJN, eerste, { reden: 'overleden' });
    expect(await open()).not.toContain(bericht);
    expect(await mail.metSlot(VLIETDORP, bericht, async () => 'aan de beurt')).toBeUndefined();
    expect((await ouderZiet()).berichten).toHaveLength(1);
  });

  it('sluit de zaak na een overlijden terwijl de kennisgever op de gezagsbron wacht, dan gaat de mail niet uit', async () => {
    await alsDubbel(eerste, tweede);
    await sluiten.heropen(JASMIJN, eerste);
    const gebruikt = new Set((await beheer.selectFrom('persoon').select('bsn').execute()).map((p) => p.bsn));
    const [kind, ouder] = vrijeTestnummers().filter((n) => !gebruikt.has(n)) as [string, string];
    const zetBsn = (persoon: string, bsn: string | null) =>
      beheer
        .updateTable('persoon')
        .set({ bsn, bsn_herkomst: bsn && `h-${run}` })
        .where('id', '=', persoon)
        .execute();
    await zetBsn(`kind-${run}`, kind);
    await zetBsn(`ouder-${run}`, ouder);
    const bron: Gezagsbron = {
      naam: 'proef',
      gezagOver: async () => {
        await sluiten.sluit(JASMIJN, eerste, { reden: 'overleden' });
        return {
          kind: parseBsn(kind),
          antwoord: 'eenhoofdig ouderlijk gezag',
          gezagsdragers: [parseBsn(ouder)],
          inOnderzoek: false,
        };
      },
      kinderenVan: async () => [],
    };
    const mail = new JeugdkennisgevingOpslag(kennisgeverdatabases, bron, randomUUID);
    const { id: bericht } = await beheer
      .selectFrom('jeugdbericht')
      .select('id')
      .where('aanvraag', '=', eerste)
      .executeTakeFirstOrThrow();
    try {
      await expect(
        mail.metSlot(VLIETDORP, bericht, async (opslag) => opslag.magNog?.(bericht, '2027-02-17T10:05:00.000Z')),
      ).rejects.toThrow('De zaak sloot tijdens de toets van het gezag');
    } finally {
      await zetBsn(`kind-${run}`, null);
      await zetBsn(`ouder-${run}`, null);
    }
  });
});
