import { randomUUID } from 'node:crypto';
import { type Kysely, sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { DATABASEROLLEN, leesInkomenConfiguratie, leesKennisgeverConfiguratie } from '../gemeente/configuratie.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import { Kennisgever, type Mail } from '../kennisgeving/application/kennisgever.js';
import { alsBrpPersoon } from '../personen/adapters/gesimuleerde-brp.js';
import { TESTINWONERS } from '../personen/adapters/testinwoners.js';
import type { Inwoner } from '../personen/application/inwoner.js';
import { parseBsn } from '../personen/domain/koppelen.js';
import { vrijeTestnummers } from '../testhulp/bsn.testhulp.js';
import { TESTTEAM_INKOMEN, zetInkomensteam, zetVermogensgrens } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import { GeheugenInhoudsopslag } from '../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { InkomenswerkOpslag } from './adapters/database/inkomenswerk-opslag.js';
import { InkomensOpslag } from './adapters/database/inkomens-opslag.js';
import { InkomenskennisgevingOpslag } from './adapters/database/inkomenskennisgeving-opslag.js';
import { InkomensaanvraagNietGevonden } from './application/aanvrager.js';
import { type Aanvraaginvoer, BijstandAanvragen } from './application/bijstand-aanvragen.js';
import { BijstandAanvullen } from './application/bijstand-aanvullen.js';
import { InkomensdocumentToevoegen } from './application/inkomensdocument-toevoegen.js';
import { EigenBijstandsaanvragen } from './application/eigen-bijstandsaanvragen.js';
import { Inkomensberichten } from './application/inkomensberichten.js';
import { PapierenAanvraagAannemen, type Papierinvoer } from './application/papieren-aanvraag-aannemen.js';
import { centen } from './domain/centen.js';

// Bijzondere bijstand aanvragen tegen een echte database, met de rol inkomen_<gemeente> (R-060 tot en met R-062; ADR-0046, ADR-0047, ADR-0050). De
// klok staat vast op V-I1. Herhaalbaar: elke test neemt een testnummer dat de gemeente nog niet kent (LES-0011).
const NU = '2027-02-08T09:15:00.000Z';
let beheer: Kysely<Schema>;
let databases: GemeenteDatabases;
let aanvragen: BijstandAanvragen;
let eigen: EigenBijstandsaanvragen;
let vrij: string[];

beforeAll(async () => {
  for (const gemeente of ['vlietdorp', 'heuvelstad']) {
    const db = beheerdatabase(gemeente);
    await zetInkomensteam(db);
    await zetVermogensgrens(db);
    if (gemeente === 'vlietdorp') beheer = db;
    else await db.destroy();
  }
  databases = new GemeenteDatabases(leesInkomenConfiguratie(process.env));
  const opslag = new InkomensOpslag(databases);
  aanvragen = new BijstandAanvragen(
    opslag,
    { bevraag: async () => alsBrpPersoon(TESTINWONERS.karolien) },
    () => NU,
    randomUUID,
  );
  eigen = new EigenBijstandsaanvragen(opslag, () => NU);
  const personen = await beheer.selectFrom('persoon').select('bsn').execute();
  const gebruikt = new Set(personen.map((p) => p.bsn));
  vrij = vrijeTestnummers().filter((n) => !gebruikt.has(n));
});
afterAll(async () => {
  await databases?.onModuleDestroy();
  await beheer?.destroy();
});

const nieuweInwoner = (gemeente = 'vlietdorp'): Inwoner => {
  const nummer = vrij.pop();
  if (nummer === undefined) throw new Error('Geen vrij testnummer meer');
  const [naam] = databases.gemeenten.filter((g) => g === gemeente);
  if (naam === undefined) throw new Error(`Geen verbinding voor ${gemeente}`);
  return { id: `sub-${randomUUID()}`, gemeente: naam, rollen: ['inwoner'], bsn: parseBsn(nummer) };
};
const invoer = (over: Partial<Aanvraaginvoer> = {}): Aanvraaginvoer => ({
  leefvorm: 'alleen',
  inkomensmaand: kalenderdatum('2027-01-01'),
  maandinkomen: centen(144_805),
  getoondeGrens: centen(826_500),
  vermogen: null,
  rekeningnummer: 'NL91ABNA0417164300',
  instemmingPortaal: true,
  ...over,
});

describe('bijzondere bijstand aanvragen, met de rol inkomen_<gemeente>', () => {
  it('V-I1: het formulier, de aanvraag en het terugzien', async () => {
    const nora = nieuweInwoner();
    expect(await aanvragen.formulier(nora)).toEqual({
      inkomensmaand: '2027-01-01',
      vermogensgrens: 826_500,
      vermogensgrensMetPartner: 1_653_000,
    });
    const { id, zaaknummer, ontvangstbevestiging } = await aanvragen.vraagAan(nora, invoer());
    expect(zaaknummer).toMatch(/^\d{4}-\d{6,}$/);
    expect(ontvangstbevestiging.beslissing.einddatum).toBe('2027-04-05');
    expect(await eigen.inzien(nora, id)).toMatchObject({
      zaaknummer,
      leefvorm: 'alleen',
      maandinkomen: 144_805,
      vermogen: null,
      rekeningnummer: 'NL91ABNA0417164300',
    });
    expect((await eigen.bekijk(nora)).map((a) => a.id)).toEqual([id]);
    expect(
      await beheer
        .selectFrom('inkomensaanvraag')
        .select(['team', 'kostensoort', 'buiten_de_route', 'datum_van_ontvangst'])
        .where('id', '=', id)
        .execute(),
    ).toEqual([
      {
        team: TESTTEAM_INKOMEN,
        kostensoort: 'eigen bijdrage rechtsbijstand',
        buiten_de_route: [],
        datum_van_ontvangst: '2027-02-08',
      },
    ]);
    const regels = await beheer
      .selectFrom('audit')
      .select('handeling')
      .where('object_id', '=', id)
      .orderBy('id')
      .execute();
    expect(regels.map((r) => r.handeling)).toEqual(['aanvragen', 'raadplegen', 'raadplegen']);
  });

  it('V-I16: wie samenwoont, krijgt de reden bij de aanvraag; het vermogen boven de grens blijft bewaard', async () => {
    const { id } = await aanvragen.vraagAan(
      nieuweInwoner(),
      invoer({ leefvorm: 'met partner', vermogen: centen(900_000) }),
    );
    const { buiten_de_route } = await beheer
      .selectFrom('inkomensaanvraag')
      .select('buiten_de_route')
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    expect(buiten_de_route).toEqual(['niet alleenstaand']);
    const feiten = await beheer
      .selectFrom('inkomensfeit')
      .select(['soort', 'bedrag', 'getoonde_grens', 'leefvorm', 'geldt_vanaf', 'bekend_op', 'herkomst'])
      .where('aanvraag', '=', id)
      .orderBy('volgnummer')
      .execute();
    const bekend = { bekend_op: '2027-02-08', herkomst: 'inwoner' };
    expect(feiten).toEqual([
      { soort: 'inkomen', bedrag: 144_805, getoonde_grens: null, leefvorm: null, geldt_vanaf: '2027-01-01', ...bekend },
      {
        soort: 'vermogen',
        bedrag: 900_000,
        getoonde_grens: 826_500,
        leefvorm: null,
        geldt_vanaf: '2027-02-08',
        ...bekend,
      },
      {
        soort: 'leefvorm',
        bedrag: null,
        getoonde_grens: null,
        leefvorm: 'met partner',
        geldt_vanaf: '2027-02-08',
        ...bekend,
      },
    ]);
  });

  it('dezelfde inzending vijf keer tegelijk is één aanvraag, met de herhalingen in de audit (ADR-0046)', async () => {
    const nora = nieuweInwoner();
    const inzending = randomUUID();
    const antwoorden = await Promise.all(
      Array.from({ length: 5 }, () => aanvragen.vraagAan(nora, invoer({ inzending }))),
    );
    for (const antwoord of antwoorden) expect(antwoord).toEqual(antwoorden[0]);
    const id = antwoorden[0]?.id ?? '';
    expect((await eigen.bekijk(nora)).map((a) => a.id)).toEqual([id]);
    const regels = await beheer.selectFrom('audit').select('handeling').where('object_id', '=', id).execute();
    expect(regels.map((r) => r.handeling).sort()).toEqual([
      'aanvragen',
      ...Array<string>(4).fill('aanvragen herhaald'),
      'raadplegen',
    ]);
  });

  it('V-I25: het besluit van de Raad komt later, ook vijf keer tegelijk met dezelfde sleutel (ADR-0046)', async () => {
    const nora = nieuweInwoner();
    const { id } = await aanvragen.vraagAan(nora, invoer());
    const besluiten = new InkomensdocumentToevoegen(
      new InkomensOpslag(databases),
      new GeheugenInhoudsopslag(randomUUID),
      () => NU,
      randomUUID,
    );
    const pdf = new TextEncoder().encode('%PDF-1.7 synthetisch besluit');
    const inzending = randomUUID();
    const ontvangen = await Promise.all(
      Array.from({ length: 5 }, () => besluiten.voegToe(nora, id, 'besluit van de Raad', pdf, inzending)),
    );
    for (const document of ontvangen) expect(document).toEqual(ontvangen[0]);
    expect((await eigen.inzien(nora, id)).documenten).toEqual([ontvangen[0]]);
    const rijen = await beheer.selectFrom('inkomensdocument').selectAll().where('aanvraag', '=', id).execute();
    expect(rijen).toEqual([
      expect.objectContaining({ soort: 'besluit van de Raad', mediatype: 'application/pdf', herkomst: 'inwoner' }),
    ]);
  });

  it('V-I28: een stuk toevoegen wacht op wie met de aanvraag bezig is, zodat niet behandelen nooit langs een ontvangen stuk gaat', async () => {
    const nora = nieuweInwoner();
    const { id } = await aanvragen.vraagAan(nora, invoer());
    const toevoegen = new InkomensdocumentToevoegen(
      new InkomensOpslag(databases),
      new GeheugenInhoudsopslag(randomUUID),
      () => NU,
      randomUUID,
    );
    const pdf = new TextEncoder().encode('%PDF-1.7 synthetisch besluit');
    const documenten = () => beheer.selectFrom('inkomensdocument').select('id').where('aanvraag', '=', id).execute();
    let klaar = false;
    const { bezig, tijdens } = await new InkomenswerkOpslag(databases).binnen(nora.gemeente, async (opslag) => {
      await opslag.vergrendelAanvraag(id);
      const lopend = toevoegen.voegToe(nora, id, 'besluit van de Raad', pdf).finally(() => (klaar = true));
      // Lang genoeg voor een toevoeging die niet wacht, ruim binnen de tijd die een verzoek op een lock wacht.
      await new Promise((verder) => setTimeout(verder, 500));
      return { bezig: { lopend }, tijdens: { klaar, documenten: await documenten() } };
    });
    expect(tijdens).toEqual({ klaar: false, documenten: [] });
    const { id: document } = await bezig.lopend;
    expect(await documenten()).toEqual([{ id: document }]);
  });

  it('V-I1: de bevestiging staat in het postvak, en de kennisgever mailt één keer, met de eigen rol (ADR-0031)', async () => {
    const nora = nieuweInwoner();
    const { id: aanvraag, ontvangstbevestiging } = await aanvragen.vraagAan(nora, invoer());
    const berichten = new Inkomensberichten(new InkomensOpslag(databases));
    const lijst = await berichten.lijst(nora);
    expect(lijst).toMatchObject([{ aanvraag, soort: 'ontvangstbevestiging', toegankelijkOp: NU }]);
    const id = lijst[0]?.id ?? '';
    expect((await berichten.inzien(nora, id)).inhoud).toEqual(ontvangstbevestiging);

    const { persoon } = await beheer
      .selectFrom('inkomensaanvraag')
      .select('persoon')
      .where('id', '=', aanvraag)
      .executeTakeFirstOrThrow();
    const adres = `nora-${id}@example.org`;
    await beheer
      .insertInto('kennisgevingvoorkeur')
      .values({ persoon, adres, wil_kennisgeving: true, tijdstip: NU })
      .execute();
    const alsKennisgever = new GemeenteDatabases(leesKennisgeverConfiguratie(process.env));
    try {
      const mails: Mail[] = [];
      const kennisgever = new Kennisgever(
        [new InkomenskennisgevingOpslag(alsKennisgever)],
        { verstuur: async (mail) => void mails.push(mail) },
        () => 'Vlietdorp',
        'https://portaal.example',
      );
      // Meer rondes: een ronde doet hoogstens 100 berichten, en een tweede mail mag er niet komen.
      for (let ronde = 0; ronde < 3; ronde += 1) await kennisgever.ronde(nora.gemeente, NU);
      expect(mails.filter((m) => m.aan === adres).map((m) => m.tekst)).toEqual([
        expect.stringContaining(`https://portaal.example/berichten/${id}`),
      ]);
    } finally {
      await alsKennisgever.onModuleDestroy();
    }
    const regels = await beheer
      .selectFrom('audit')
      .select(['actor', 'handeling'])
      .where('objecttype', '=', 'inkomensbericht')
      .where('object_id', '=', id)
      .where('actor', '=', 'kennisgever')
      .execute();
    expect(regels).toEqual([{ actor: 'kennisgever', handeling: 'kennisgeving sturen' }]);
  });

  it('de vraag om stukken staat als bericht in het postvak, en in het portaal bij de aanvraag (R-063)', async () => {
    const nora = nieuweInwoner();
    const { id: aanvraag } = await aanvragen.vraagAan(nora, invoer());
    const ivo = { id: `u-ivo-${aanvraag}`, gemeente: nora.gemeente, rollen: ['inkomensconsulent'] };
    const vast = { aanvraag, nummer: 1, tijdstip: NU };
    const toewijzing = { ...vast, consulent: ivo.id, reden: null, toelichting: null, actor: 'u-tessa' };
    await beheer.insertInto('inkomenstoewijzing').values(toewijzing).execute();
    await beheer.insertInto('inkomensoppakking').values(vast).execute();
    const uiterlijk = kalenderdatum('2027-02-22');
    const berichten = new Inkomensberichten(new InkomensOpslag(databases));
    const { brief } = await new BijstandAanvullen(new InkomenswerkOpslag(databases), () => NU, randomUUID).vraag(
      ivo,
      aanvraag,
      { stukken: ['bewijs van inkomen'], uiterlijk },
    );
    const bericht = (await berichten.lijst(nora)).find((b) => b.soort === 'aanvulling gevraagd');
    expect(await berichten.inzien(nora, bericht?.id ?? '')).toEqual({ ...bericht, inhoud: brief });
    const rij = beheer
      .selectFrom('inkomensbericht')
      .select('datum')
      .where('id', '=', bericht?.id ?? '');
    expect(await rij.execute()).toEqual([{ datum: uiterlijk }]);
    expect(await eigen.inzien(nora, aanvraag)).toMatchObject({
      beslissing: { staatStil: true },
      aanvulling: { uiterlijk, stukken: [{ soort: 'bewijs van inkomen', ontvangenOp: null }] },
    });
  });

  it('een ander in dezelfde gemeente en dezelfde persoon in een andere gemeente zien haar niet (V-I14, punt 2)', async () => {
    const nora = nieuweInwoner();
    const { id } = await aanvragen.vraagAan(nora, invoer());
    const elders = { ...nora, gemeente: nieuweInwoner('heuvelstad').gemeente };
    for (const wie of [nieuweInwoner(), elders]) {
      await expect(eigen.inzien(wie, id)).rejects.toEqual(new InkomensaanvraagNietGevonden());
      expect(await eigen.bekijk(wie)).toEqual([]);
    }
  });

  it('elke andere databaserol ziet geen aanvraag en geen auditregel ervan (V-I14, punt 1 en 3)', async () => {
    const { id } = await aanvragen.vraagAan(nieuweInwoner(), invoer());
    for (const rol of DATABASEROLLEN) {
      const regels = await beheer.transaction().execute(async (trx) => {
        await sql`set local role ${sql.id(`${rol}_vlietdorp`)}`.execute(trx); // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste rolnaam uit deze test
        // De andere rollen lezen de audit niet of maar deels: `migratie-0086.integratie.test.ts`.
        if (!['app', 'inkomen'].includes(rol)) return [];
        return trx.selectFrom('audit').select('handeling').where('object_id', '=', id).execute();
      });
      expect(regels, rol).toHaveLength(rol === 'inkomen' ? 1 : 0);
      const lezen = beheer.transaction().execute(async (trx) => {
        await sql`set local role ${sql.id(`${rol}_vlietdorp`)}`.execute(trx); // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste rolnaam uit deze test
        // De vernietiger zoekt op het nummer (migratie 0114), en leest niet wat er is aangevraagd.
        return trx.selectFrom('inkomensaanvraag').select(['id', 'kostensoort']).where('id', '=', id).execute();
      });
      if (rol === 'inkomen') expect(await lezen).toMatchObject([{ id }]);
      else await expect(lezen, rol).rejects.toThrow('permission denied');
    }
  });
});

// R-097: een aanvraag op papier, met dezelfde databaserol. De medewerker zit in het team van Inkomen.
describe('een aanvraag op papier aannemen, met de rol inkomen_<gemeente>', () => {
  const imke = { id: `u-imke-${randomUUID().slice(0, 8)}`, rollen: ['inkomensteamleider'] };
  const medewerker = () => {
    const [gemeente] = databases.gemeenten.filter((g) => g === 'vlietdorp');
    if (gemeente === undefined) throw new Error('Geen verbinding voor vlietdorp');
    return { ...imke, gemeente };
  };
  const papier = () =>
    new PapierenAanvraagAannemen(
      new InkomensOpslag(databases),
      new GeheugenInhoudsopslag(randomUUID),
      { bevraag: async () => alsBrpPersoon(TESTINWONERS.karolien) },
      () => NU,
      randomUUID,
    );
  const brief = (bsn: string, over: Partial<Papierinvoer> = {}): Papierinvoer => ({
    bsn,
    weg: 'post',
    ontvangenOp: kalenderdatum('2027-02-05'),
    leefvorm: null,
    maandinkomen: null,
    vermogen: null,
    rekeningnummer: null,
    kantoor: null,
    scan: Buffer.from('%PDF-1.7 synthetisch'),
    inzending: randomUUID(),
    ...over,
  });

  beforeAll(async () => {
    await beheer
      .insertInto('teamlid')
      .values({ team: TESTTEAM_INKOMEN, medewerker: imke.id, rol: 'inkomensteamleider' })
      .execute();
  });
  afterAll(async () => {
    await beheer.deleteFrom('teamlid').where('medewerker', '=', imke.id).execute();
  });

  it('V-I39: wat in de brief staat komt precies zo terug, en de inwoner vindt haar in het portaal', async () => {
    const nora = nieuweInwoner();
    const invoer = brief(nora.bsn, {
      weg: 'balie',
      leefvorm: 'alleen',
      maandinkomen: centen(144_805),
      vermogen: { getoondeGrens: centen(826_500), bedrag: null },
      rekeningnummer: 'NL91ABNA0417164300',
      kantoor: { naam: 'Synthetisch Advocaten', wilBetaling: false },
    });
    // Drie keer tegelijk hetzelfde verzoek is één aanvraag (ADR-0046).
    const antwoorden = await Promise.all([1, 2, 3].map(() => papier().neemAan(medewerker(), invoer)));
    expect(new Set(antwoorden.map((a) => a.id)).size).toBe(1);
    const id = antwoorden[0]?.id ?? '';
    expect(await eigen.inzien(nora, id)).toMatchObject({
      weg: 'balie',
      leefvorm: 'alleen',
      maandinkomen: 144_805,
      vermogen: null,
      rekeningnummer: 'NL91ABNA0417164300',
    });
    const rij = await beheer
      .selectFrom('inkomensaanvraag')
      .select(['weg', 'datum_van_ontvangst', 'ingevoerd_door', 'kantoor', 'kantoor_wil_betaling', 'buiten_de_route'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    expect(rij).toEqual({
      weg: 'balie',
      datum_van_ontvangst: '2027-02-05',
      ingevoerd_door: imke.id,
      kantoor: 'Synthetisch Advocaten',
      kantoor_wil_betaling: false,
      buiten_de_route: [],
    });
    const documenten = await beheer
      .selectFrom('inkomensdocument')
      .select(['soort', 'herkomst', 'toegevoegd_door'])
      .where('aanvraag', '=', id)
      .execute();
    expect(documenten).toEqual([{ soort: 'aanvraag op papier', herkomst: 'medewerker', toegevoegd_door: imke.id }]);
  });

  it('een lege brief geeft een aanvraag zonder feiten; vraagt het kantoor zelf geld, dan buiten de route', async () => {
    const nora = nieuweInwoner();
    const { id } = await papier().neemAan(
      medewerker(),
      brief(nora.bsn, { kantoor: { naam: 'Synthetisch Advocaten', wilBetaling: true } }),
    );
    expect(await eigen.inzien(nora, id)).toMatchObject({
      weg: 'post',
      leefvorm: null,
      maandinkomen: null,
      rekeningnummer: null,
    });
    const { buiten_de_route } = await beheer
      .selectFrom('inkomensaanvraag')
      .select('buiten_de_route')
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    expect(buiten_de_route).toEqual(['kantoor vraagt betaling']);
  });

  it('opzoeken maakt niets aan, en het BSN staat niet in de audit', async () => {
    const nora = nieuweInwoner();
    expect(Object.keys(await papier().zoekOp(medewerker(), nora.bsn))).toEqual(['naam', 'geboortedatum', 'adres']);
    expect(await beheer.selectFrom('persoon').select('id').where('bsn', '=', nora.bsn).execute()).toEqual([]);
    const regels = await beheer
      .selectFrom('audit')
      .select(['handeling', 'objecttype', 'object_id'])
      .where('actor', '=', imke.id)
      .where('objecttype', '=', 'inkomensopzoeking')
      .execute();
    expect(regels).toHaveLength(1);
    expect(regels[0]).toMatchObject({ handeling: 'raadplegen' });
    expect(regels[0]?.object_id).not.toContain(nora.bsn);
  });
});
