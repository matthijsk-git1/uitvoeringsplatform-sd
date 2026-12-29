import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Kysely } from 'kysely';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { Administratie, type AdministratieSchema, ROL } from '../financieel-nagebootst/administratie.js';
import type { Gedrag } from '../financieel-nagebootst/gedrag.js';
import { maakDatabase } from '../financieel-nagebootst/inrichten.js';
import { leesFinancieelInstellingen } from '../financieel-nagebootst/instellingen.js';
import { maakServer } from '../financieel-nagebootst/server.js';
import { verbind } from '../financieel-nagebootst/verbinding.js';
import { leesBeheerConfiguratie, leesBetalerConfiguratie, leesInkomenConfiguratie } from '../gemeente/configuratie.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { dagInNederland } from '../kalender/domain/dag-in-nederland.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import {
  haalBetaalopdrachtWeg,
  nietInDeLijst,
  zetBetaalopdrachtKlaar,
  zetToekenningBekend,
  zetBijstandsaanvraagKlaar,
  zetEigenBijdrage,
} from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import { BetalerOpslag } from './adapters/database/betaler-opslag.js';
import { InkomenswerkOpslag } from './adapters/database/inkomenswerk-opslag.js';
import { NagebootstFinancieelSysteem } from './adapters/financieel/nagebootst-financieel-systeem.js';
import { Betaler } from './application/betaler.js';
import { BetalenHervatten } from './application/betalen-hervatten.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './application/inkomensfouten.js';
import { BijstandBetalen } from './application/bijstand-betalen.js';
import type { Inkomensmedewerker } from './application/inkomensmedewerker.js';
import { RekeningnummerWijzigen } from './application/rekeningnummer-wijzigen.js';

// R-069 Het betaalproces met de eigen databaserol tegen het nagebootste financiële systeem, over HTTP en met zijn eigen database (ADR-0049; V-I9, V-I20). Er
// wordt geteld aan de kant van dat systeem. Een andere test kan ook opdrachten hebben achtergelaten: alles filtert op het eigen kenmerk. Synthetische gegevens.

const configuratie = leesBetalerConfiguratie(process.env);
const vlietdorp: GemeenteId = parseGemeente(
  'vlietdorp',
  configuratie.gemeenten.map((g) => g.gemeente),
);
const instellingen = leesFinancieelInstellingen(process.env);
const beheerrol = leesBeheerConfiguratie(process.env);

let databases: GemeenteDatabases;
let inkomen: GemeenteDatabases;
let beheer: Kysely<Schema>;
let financieel: Kysely<AdministratieSchema>;
let financieelBeheer: Kysely<AdministratieSchema>;
let server: Server;
let systeem: NagebootstFinancieelSysteem;
let kenmerk: string;
let aanvraag: string;
let nu: string;

beforeAll(async () => {
  await maakDatabase(instellingen.database, beheerrol);
  await maakDatabase(instellingen.database, beheerrol);
  financieel = verbind(instellingen.database, ROL, instellingen.database.wachtwoord);
  financieelBeheer = verbind(instellingen.database, beheerrol.gebruiker, beheerrol.wachtwoord);
  server = maakServer(new Administratie(financieel, () => nu, 5), (fout) => {
    throw fout;
  });
  await new Promise<void>((klaar) => server.listen(0, '127.0.0.1', klaar));
  systeem = new NagebootstFinancieelSysteem(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  databases = new GemeenteDatabases(configuratie);
  inkomen = new GemeenteDatabases(leesInkomenConfiguratie(process.env));
  beheer = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  server?.closeAllConnections();
  server?.close();
  await Promise.all([
    databases?.onModuleDestroy(),
    inkomen?.onModuleDestroy(),
    beheer?.destroy(),
    financieel?.destroy(),
    financieelBeheer?.destroy(),
  ]);
});

beforeEach(async () => {
  nu = '2027-03-03T10:00:00.000Z';
  kenmerk = await beheer.transaction().execute(async (trx) => {
    ({ aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID()));
    await zetEigenBijdrage(trx, aanvraag);
    return zetBetaalopdrachtKlaar(trx, aanvraag);
  });
});
afterEach(async () => {
  // V-I36: wat het betaalproces deed, vindt de inwoner terug in "Wie zag mijn gegevens" (R-072).
  const personen = await beheer.selectFrom('inkomensaanvraag').select('persoon').where('id', '=', aanvraag).execute();
  const ontbreekt = await nietInDeLijst(
    beheer,
    inkomen,
    vlietdorp,
    personen.map((p) => p.persoon),
    { object: kenmerk },
  );
  await beheer.transaction().execute((trx) => haalBetaalopdrachtWeg(trx, kenmerk));
  expect(ontbreekt).toEqual([]);
});

const nieuwProces = () => new Betaler(new BetalerOpslag(databases), systeem, { navraagNaSeconden: 1 });
const ronde = (betaler = nieuwProces()) => betaler.ronde(vlietdorp, () => nu);
const later = (seconden: number) => (nu = new Date(Date.parse(nu) + seconden * 1000).toISOString());
const metGedrag = (gedrag: Gedrag) =>
  financieelBeheer
    .insertInto('aanwijzing')
    .values({ gemeente: 'vlietdorp', kenmerk, gedrag })
    .onConflict((c) => c.columns(['gemeente', 'kenmerk']).doUpdateSet({ gedrag }))
    .execute();
const ontvangen = () =>
  financieelBeheer
    .selectFrom('ontvangst')
    .select(['gemeente', 'rekeningnummer', 'naam', 'bedrag'])
    .where('kenmerk', '=', kenmerk)
    .execute();
const antwoorden = async () =>
  (
    await beheer
      .selectFrom('betaalantwoord')
      .select(['poging', 'soort', 'reden'])
      .where('kenmerk', '=', kenmerk)
      .orderBy('volgnummer')
      .execute()
  ).map((a) => [a.soort, a.poging, a.reden]);
const pogingen = async () =>
  (await beheer.selectFrom('betaalpoging').select('nummer').where('kenmerk', '=', kenmerk).execute()).length;

describe('het betaalproces', () => {
  it('betaalt één keer, ook met vijf processen tegelijk en na vijf rondes, met auditregels van Inkomen', async () => {
    await Promise.all(Array.from({ length: 5 }, () => ronde()));
    const betaler = nieuwProces();
    for (let i = 0; i < 4; i += 1) {
      await ronde(betaler);
      later(5);
    }
    expect(await ontvangen()).toEqual([
      { gemeente: 'vlietdorp', rekeningnummer: 'NL91ABNA0417164300', naam: 'Nora Synthetisch', bedrag: 19_600 },
    ]);
    expect(await antwoorden()).toEqual([
      ['aangenomen', 1, null],
      ['uitgevoerd', null, null],
    ]);
    const audit = await beheer
      .selectFrom('audit')
      .select(['actor', 'actortype', 'handeling', 'objecttype', 'doel'])
      .where('object_id', '=', kenmerk)
      .orderBy('id')
      .execute();
    const regel = { actor: 'betaler', actortype: 'systeem', objecttype: 'inkomensbetaling', doel: 'bijstand betalen' };
    expect(audit).toEqual(
      ['aanbieden aan het financiële systeem', 'stand aangenomen', 'stand uitgevoerd'].map((handeling) => ({
        ...regel,
        handeling,
      })),
    );
  });

  it('V-I9 het antwoord komt niet aan: navragen, en één opdracht geteld', async () => {
    await metGedrag('geen antwoord');
    const eerste = await ronde();
    expect([eerste.onbekend, eerste.geenAntwoord]).toEqual([1, true]);
    expect([await pogingen(), await antwoorden()]).toEqual([1, []]);
    later(10);
    await ronde();
    expect(await antwoorden()).toEqual([
      ['aangenomen', null, null],
      ['uitgevoerd', null, null],
    ]);
    expect([await pogingen(), (await ontvangen()).length]).toEqual([1, 1]);
  });

  it('V-I9 de opdracht kwam niet aan: alleen na een beslissing van een mens gaat ze nog een keer', async () => {
    await metGedrag('niet ontvangen');
    await ronde();
    await metGedrag('uitvoeren');
    for (let i = 0; i < 3; i += 1) {
      later(86_400);
      await ronde();
    }
    expect([await pogingen(), await antwoorden(), await ontvangen()]).toEqual([1, [['niet bekend', 1, null]], []]);
    await beheer
      .insertInto('betaalbeslissing')
      .values({ kenmerk, poging: 1, actor: 'u-udo', rol: 'uitkeringsadministrateur', tijdstip: nu })
      .execute();
    await ronde();
    later(10);
    await ronde();
    expect([await pogingen(), (await ontvangen()).length]).toEqual([2, 1]);
    expect((await antwoorden()).map((a) => a[0])).toEqual(['niet bekend', 'aangenomen', 'uitgevoerd']);
  });

  it('V-I20 het proces stopt tussen de aanname en het opslaan: een nieuw proces betaalt niet opnieuw', async () => {
    const biedAan = systeem.biedAan.bind(systeem);
    const gestopt = Object.assign(new NagebootstFinancieelSysteem('http://127.0.0.1:1'), {
      vraagNa: systeem.vraagNa.bind(systeem),
      // De opdracht is aangekomen, en dan is het proces weg.
      biedAan: async (...[gemeente, betaling]: Parameters<typeof biedAan>) => {
        await biedAan(gemeente, betaling);
        throw new Error('het proces stopt');
      },
    });
    const verslag = await new Betaler(new BetalerOpslag(databases), gestopt, { navraagNaSeconden: 1 }).ronde(
      vlietdorp,
      () => nu,
    );
    expect(verslag.onverwacht.map((o) => o.kenmerk)).toContain(kenmerk);
    expect([await pogingen(), await antwoorden()]).toEqual([1, []]);
    later(10);
    await ronde();
    expect([await pogingen(), (await ontvangen()).length]).toEqual([1, 1]);
    expect((await antwoorden()).map((a) => a[0])).toEqual(['aangenomen', 'uitgevoerd']);
  });

  it('bewaart een weigering met de reden', async () => {
    await metGedrag('weigeren om het rekeningnummer');
    await ronde();
    expect(await antwoorden()).toEqual([['geweigerd', 1, 'rekeningnummer']]);
  });

  it('ziet dat een uitgevoerde betaling terugkomt', async () => {
    await metGedrag('terugboeken');
    const betaler = nieuwProces();
    await ronde(betaler);
    later(5);
    await ronde(betaler);
    later(5);
    await ronde(betaler);
    expect((await antwoorden()).map((a) => a[0])).toEqual(['aangenomen', 'uitgevoerd', 'teruggeboekt']);
  });

  it('het nagebootste systeem heeft een eigen database: geen rol van een gemeente komt erin, en andersom', async () => {
    const betaler = configuratie.gemeenten.find((g) => g.gemeente === vlietdorp)!;
    const vreemd = verbind(instellingen.database, betaler.gebruiker, betaler.wachtwoord);
    await expect(vreemd.selectFrom('ontvangst').select('id').execute()).rejects.toMatchObject({ code: '42501' });
    await vreemd.destroy();
    await expect(financieel.deleteFrom('ontvangst').where('kenmerk', '=', kenmerk).execute()).rejects.toMatchObject({
      code: '42501',
    });
  });
});

describe('een vervangende opdracht (ADR-0049, aanvulling 2026-12-26)', () => {
  const ANDER_NUMMER = 'NL20INGB0001234567';
  const IVO: Inkomensmedewerker = { id: 'u-ivo', gemeente: vlietdorp, rollen: ['inkomensconsulent'] };
  const UDO: Inkomensmedewerker = { id: 'u-udo', gemeente: vlietdorp, rollen: ['uitkeringsadministrateur'] };
  let rekening: RekeningnummerWijzigen;
  let betalen: BijstandBetalen;

  beforeEach(async () => {
    rekening = new RekeningnummerWijzigen(new InkomenswerkOpslag(inkomen), () => nu, randomUUID);
    betalen = new BijstandBetalen(new InkomenswerkOpslag(inkomen), () => nu);
    const bij = { aanvraag, nummer: 1, tijdstip: nu };
    await beheer
      .insertInto('inkomenstoewijzing')
      .values({ ...bij, consulent: IVO.id, reden: null, toelichting: null, actor: 'u-tessa' })
      .execute();
    await beheer.insertInto('inkomensoppakking').values(bij).execute();
  });

  /** De standen die het nagebootste systeem zelf bijhoudt; leeg als het de opdracht niet kent. */
  const standenVan = async (welk: string) => (await systeem.vraagNa(vlietdorp, welk)).map((a) => a.stand);
  /** Elke opdracht van deze aanvraag, met haar laatste stand daar. */
  const bijHetSysteem = async () => {
    const opdrachten = await beheer
      .selectFrom('betaalopdracht')
      .select(['kenmerk', 'vervangt'])
      .where('aanvraag', '=', aanvraag)
      .orderBy('klaargezet_op')
      .execute();
    return Promise.all(opdrachten.map(async (o) => [o.vervangt, (await standenVan(o.kenmerk)).at(-1)]));
  };
  const rondes = async (aantal: number) => {
    const betaler = nieuwProces();
    for (let i = 0; i < aantal; i += 1) {
      await ronde(betaler);
      later(5);
    }
  };

  it('V-I23 de betaling komt terug: vijf keer tegelijk vervangen is één keer, en Nora houdt één bedrag over', async () => {
    await metGedrag('terugboeken');
    await rondes(3);
    expect(await rekening.inzien(IVO, aanvraag)).toMatchObject({ stand: 'teruggeboekt', mogelijk: 'vervangen' });
    const invoer = { gezien: 1, rekeningnummer: ANDER_NUMMER };
    const pogingen = await Promise.allSettled(Array.from({ length: 5 }, () => rekening.vervang(IVO, aanvraag, invoer)));
    expect(pogingen.filter((p) => p.status === 'fulfilled')).toHaveLength(1);
    expect(pogingen.find((p) => p.status === 'rejected')?.reason).toEqual(
      new InkomensstandPastNiet('niets te vervangen'),
    );
    const nieuw = (await betalen.lijst(UDO)).betalingen.find(
      (b) => b.rekeningnummer === ANDER_NUMMER && b.kenmerk !== kenmerk,
    );
    if (nieuw === undefined) throw new Error('De vervangende opdracht staat niet in de lijst');
    // Zonder vrijgave gaat er niets; Ivo en Ines geven haar niet vrij.
    await rondes(1);
    expect(await standenVan(nieuw.kenmerk)).toEqual([]);
    for (const id of ['u-ivo', 'u-ines']) {
      await expect(betalen.geefVrij({ ...UDO, id }, nieuw.kenmerk, 1)).rejects.toEqual(
        new InkomensinvoerGeweigerd('eigen zaak'),
      );
    }
    await betalen.geefVrij(UDO, nieuw.kenmerk, 1);
    await rondes(3);
    expect(await bijHetSysteem()).toEqual([
      [null, 'teruggeboekt'],
      [kenmerk, 'uitgevoerd'],
    ]);
    expect(await rekening.inzien(IVO, aanvraag)).toMatchObject({ stand: 'uitgevoerd', mogelijk: null });
  });

  it('V-I27 het rekeningnummer is geweigerd: alleen naar een ander nummer', async () => {
    await metGedrag('weigeren om het rekeningnummer');
    await rondes(1);
    await expect(rekening.vervang(IVO, aanvraag, { gezien: 1, rekeningnummer: 'NL91ABNA0417164300' })).rejects.toEqual(
      new InkomensinvoerGeweigerd('rekeningnummer al geweigerd'),
    );
    await rekening.vervang(IVO, aanvraag, { gezien: 1, rekeningnummer: ANDER_NUMMER });
    expect(await bijHetSysteem()).toEqual([
      [null, 'geweigerd'],
      [kenmerk, undefined],
    ]);
  });

  it('V-I29 geweigerd zonder reden: vijf keer tegelijk afhandelen is één keer, en daarna gaat er niets meer weg', async () => {
    await metGedrag('weigeren zonder reden');
    await rondes(1);
    expect((await betalen.lijst(UDO)).betalingen).toContainEqual(
      expect.objectContaining({ kenmerk, afTeHandelen: true }),
    );
    const invoer = { betaaldOp: dagInNederland(nu), toelichting: 'Spoedbetaling via de kas.' };
    const legVast = () => betalen.legBuitenHetSysteemBetaaldVast(UDO, kenmerk, invoer);
    const pogingen = await Promise.allSettled(Array.from({ length: 5 }, legVast));
    expect(pogingen.filter((p) => p.status === 'fulfilled')).toHaveLength(1);
    expect(pogingen.find((p) => p.status === 'rejected')?.reason).toEqual(
      new InkomensstandPastNiet('betaling niet af te handelen'),
    );
    expect((await betalen.lijst(UDO)).betalingen.map((b) => b.kenmerk)).not.toContain(kenmerk);
    expect(await rekening.inzien(IVO, aanvraag)).toMatchObject({
      stand: 'buiten het systeem betaald',
      afhandeling: invoer,
      mogelijk: null,
    });
    await rondes(1);
    expect(await bijHetSysteem()).toEqual([[null, 'geweigerd']]);
  });

  it('de aansluiting telt per dag wat het financiële systeem zei, en een vervallen vrijgave niet (F4)', async () => {
    // Een maand waarin geen andere test iets doet.
    nu = '2031-05-06T10:00:00.000Z';
    const EEN = { aantal: 1, totaal: 19_600 };
    const NIETS = { aantal: 0, totaal: 0 };
    const mei = () => betalen.aansluiting(UDO, kalenderdatum('2031-05-01'));
    await metGedrag('terugboeken');
    await rondes(1);
    later(86_400);
    await rondes(2);
    expect(await mei()).toEqual({
      maand: '2031-05-01',
      nogBezig: true,
      dagen: [
        { dag: '2031-05-06', vrijgegeven: NIETS, aangenomen: EEN, uitgevoerd: NIETS, teruggeboekt: NIETS },
        { dag: '2031-05-07', vrijgegeven: NIETS, aangenomen: NIETS, uitgevoerd: EEN, teruggeboekt: EEN },
      ],
      totaal: { vrijgegeven: NIETS, aangenomen: EEN, uitgevoerd: EEN, teruggeboekt: EEN },
      verschil: [],
      buitenHetSysteem: NIETS,
    });

    await rekening.vervang(IVO, aanvraag, { gezien: 1, rekeningnummer: ANDER_NUMMER });
    const nieuw = (await betalen.lijst(UDO)).betalingen.find((b) => b.rekeningnummer === ANDER_NUMMER);
    await betalen.geefVrij(UDO, nieuw?.kenmerk ?? '', 1);
    expect(await mei()).toMatchObject({
      totaal: { vrijgegeven: EEN, aangenomen: EEN },
      verschil: [{ stand: 'vrijgegeven', ...EEN }],
    });
    await rekening.wijzig(IVO, aanvraag, { gezien: 2, rekeningnummer: 'NL91ABNA0417164300' });
    expect(await mei()).toMatchObject({ totaal: { vrijgegeven: NIETS, aangenomen: EEN }, verschil: [] });
  });

  it('een ander nummer tijdens een ronde: het geld gaat naar het oude, of er is niets aangeboden', async () => {
    const [wijziging] = await Promise.allSettled([
      rekening.wijzig(IVO, aanvraag, { gezien: 1, rekeningnummer: ANDER_NUMMER }),
      ronde(),
    ]);
    const nummers = (await ontvangen()).map((o) => o.rekeningnummer);
    if (wijziging.status === 'fulfilled') expect(nummers).toEqual([]);
    else
      expect([wijziging.reason, nummers]).toEqual([
        new InkomensstandPastNiet('betaling loopt al'),
        ['NL91ABNA0417164300'],
      ]);
  });
});

describe('na een herstel uit een back-up (ADR-0049, V-I10; het herstel zelf in scripts/ci/test-herstel-schema.sh, geval 8)', () => {
  const STOP = `BS-${randomUUID()}`;
  const UDO: Inkomensmedewerker = { id: 'u-udo', gemeente: vlietdorp, rollen: ['uitkeringsadministrateur'] };
  let hervatten: BetalenHervatten;
  let betalen: BijstandBetalen;

  beforeEach(async () => {
    hervatten = new BetalenHervatten(new InkomenswerkOpslag(inkomen), () => nu);
    betalen = new BijstandBetalen(new InkomenswerkOpslag(inkomen), () => nu);
  });
  const legStil = (anders: { journaal_bekend?: boolean; sinds?: string } = {}) =>
    beheer
      .insertInto('betaalstop')
      .values({ id: STOP, journaal_bekend: true, sinds: null, begonnen_op: nu, actor: 'beheer', ...anders })
      .execute();
  afterEach(async () => {
    const gevonden = beheer.selectFrom('gevonden_betaling').select('kenmerk').where('stop', '=', STOP);
    await beheer.deleteFrom('gevonden_betaling_uitkomst').where('kenmerk', 'in', gevonden).execute();
    await beheer.deleteFrom('gevonden_betaling').where('stop', '=', STOP).execute();
    for (const tabel of ['betaalhervatting', 'betaling_nagegaan', 'betaalvergelijking', 'betaallijst'] as const) {
      await beheer.deleteFrom(tabel).where('stop', '=', STOP).execute();
    }
    await beheer.deleteFrom('betaalstop').where('id', '=', STOP).execute();
  });
  const dezeBetaling = async () => (await hervatten.inzien(UDO))?.betalingen.find((b) => b.kenmerk === kenmerk);
  /** Een andere test kan opdrachten hebben achtergelaten: ook die gaat hij na. */
  const gaAllesNa = async () => {
    for (const b of (await hervatten.inzien(UDO))?.betalingen ?? []) {
      if (b.zonderBesluit && !b.nagegaan) await hervatten.gaNa(UDO, STOP, b.kenmerk);
    }
  };

  it('ligt het betalen stil tot de uitkeringsadministrateur het aanzet, ook als hij vijf keer tegelijk klikt', async () => {
    await legStil();
    await ronde();
    expect(await ontvangen()).toEqual([]);
    expect(await dezeBetaling()).toMatchObject({
      stand: 'vrijgegeven',
      vergelijking: 'niet bekend',
      zonderBesluit: false,
    });
    await gaAllesNa();
    const klikken = await Promise.allSettled(Array.from({ length: 5 }, () => hervatten.hervat(UDO, STOP)));
    expect(klikken.filter((k) => k.status === 'fulfilled')).toHaveLength(1);
    expect(klikken.find((k) => k.status === 'rejected')?.reason).toEqual(
      new InkomensstandPastNiet('betalen staat niet stil'),
    );
    expect(await hervatten.inzien(UDO)).toBeNull();
    await ronde();
    expect(await ontvangen()).toHaveLength(1);
  });

  it('toont een betaling waarvan het besluit weg is, met wat het financiële systeem zegt, en waarschuwt bij het vrijgeven', async () => {
    await ronde();
    await beheer.deleteFrom('inkomensbekendmaking').where('aanvraag', '=', aanvraag).execute();
    await legStil();
    later(5);
    await ronde();
    expect(await dezeBetaling()).toEqual({
      kenmerk,
      naam: 'Nora Synthetisch',
      rekeningnummer: 'NL91ABNA0417164300',
      bedrag: 19_600,
      stand: 'uitgevoerd',
      vergelijking: 'nieuwe stand',
      zonderBesluit: true,
      nagegaan: false,
    });
    await expect(hervatten.hervat(UDO, STOP)).rejects.toEqual(new InkomensstandPastNiet('betalingen nog nagaan'));
    const tweede = await beheer.transaction().execute(async (trx) => {
      const { aanvraag: opnieuw } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      return zetBetaalopdrachtKlaar(trx, opnieuw, { vrijgegeven: false });
    });
    expect((await betalen.lijst(UDO)).betalingen.find((b) => b.kenmerk === tweede)).toMatchObject({
      eerderBetaald: true,
    });
    await beheer.transaction().execute((trx) => haalBetaalopdrachtWeg(trx, tweede));
    await gaAllesNa();
    await hervatten.hervat(UDO, STOP);
  });

  it('V-I21 de database was weg: de betaling komt uit het financiële systeem, hoort weer bij de aanvraag, en er komt geen tweede', async () => {
    const klaargezet = kenmerk;
    await ronde();
    later(5);
    // De back-up is van vóór het besluit: de aanvraag staat er, het besluit en het hele betaaljournaal niet.
    await beheer.transaction().execute((trx) => haalBetaalopdrachtWeg(trx, klaargezet));
    await legStil({ journaal_bekend: false, sinds: '2027-02-26T23:00:00.000Z' });
    await expect(hervatten.hervat(UDO, STOP)).rejects.toEqual(new InkomensstandPastNiet('betalingen niet bekend'));
    expect((await ronde()).gevonden).toBeGreaterThan(0);
    const { zaaknummer } = await beheer
      .selectFrom('inkomensaanvraag')
      .select('zaaknummer')
      .where('id', '=', aanvraag)
      .executeTakeFirstOrThrow();
    const stil = await hervatten.inzien(UDO);
    expect(stil?.wachtOp).toBe('betalingen nog koppelen');
    const deze = stil?.gevonden.find((g) => g.kenmerk === klaargezet);
    expect(deze).toMatchObject({ naam: 'Nora Synthetisch', bedrag: 19_600, stand: 'uitgevoerd', uitkomst: null });
    expect(deze?.mogelijk).toContainEqual({ zaaknummer, datumVanOntvangst: '2027-02-08' });
    // Wat andere tests in dezelfde administratie achterlieten.
    for (const g of stil?.gevonden ?? []) {
      if (g.kenmerk !== klaargezet) await hervatten.koppel(UDO, STOP, g.kenmerk, null);
    }
    const klikken = await Promise.allSettled(
      Array.from({ length: 5 }, () => hervatten.koppel(UDO, STOP, klaargezet, zaaknummer)),
    );
    expect(klikken.filter((k) => k.status === 'fulfilled')).toHaveLength(1);
    // Ines stelt het besluit opnieuw vast. Er is al een opdracht, en de database weigert een tweede.
    await beheer.transaction().execute((trx) => zetToekenningBekend(trx, aanvraag));
    const opslag = new InkomenswerkOpslag(inkomen);
    expect(await opslag.binnen(vlietdorp, (o) => o.laatsteBetaalopdracht(aanvraag))).toMatchObject({
      kenmerk: klaargezet,
      systeemstand: 'uitgevoerd',
    });
    await ronde();
    await gaAllesNa();
    await hervatten.hervat(UDO, STOP);
    await ronde();
    expect(await ontvangen()).toHaveLength(1);
  });

  it('de aansluiting telt een gevonden betaling één keer mee, ook als haar aanvraag er niet meer is (F4)', async () => {
    // Een maand waarin geen andere test iets doet.
    nu = '2031-07-03T10:00:00.000Z';
    const zonderAanvraag = randomUUID().replaceAll('-', '');
    await legStil({ journaal_bekend: false });
    await beheer.transaction().execute((trx) => haalBetaalopdrachtWeg(trx, kenmerk));
    await beheer.insertInto('betaallijst').values({ stop: STOP, tijdstip: nu }).execute();
    const gevonden = { stop: STOP, naam: 'Nora Synthetisch', rekeningnummer: 'NL91ABNA0417164300', reden: null };
    await beheer
      .insertInto('gevonden_betaling')
      .values([
        { ...gevonden, kenmerk, bedrag: 19_600, ontvangen_op: nu, standen: ['aangenomen', 'uitgevoerd'] },
        {
          ...gevonden,
          kenmerk: zonderAanvraag,
          bedrag: 5_000,
          ontvangen_op: nu,
          standen: ['uitgevoerd', 'teruggeboekt'],
        },
      ])
      .execute();
    const NIETS = { aantal: 0, totaal: 0 };
    const juli = {
      vrijgegeven: NIETS,
      aangenomen: { aantal: 1, totaal: 19_600 },
      uitgevoerd: { aantal: 2, totaal: 24_600 },
      teruggeboekt: { aantal: 1, totaal: 5_000 },
    };
    const klopt = async () =>
      expect(await betalen.aansluiting(UDO, kalenderdatum('2031-07-01'))).toMatchObject({
        dagen: [{ dag: '2031-07-03', ...juli }],
        totaal: juli,
        verschil: [],
      });
    await klopt();
    const { zaaknummer } = await beheer
      .selectFrom('inkomensaanvraag')
      .select('zaaknummer')
      .where('id', '=', aanvraag)
      .executeTakeFirstOrThrow();
    await hervatten.koppel(UDO, STOP, zonderAanvraag, null);
    await hervatten.koppel(UDO, STOP, kenmerk, zaaknummer);
    await klopt();
    expect(await betalen.aansluiting(UDO, kalenderdatum('2031-08-01'))).toMatchObject({ dagen: [] });
  });
});
