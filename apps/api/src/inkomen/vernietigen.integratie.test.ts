import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ObjectWachtrij } from '../archief/adapters/database/object-wachtrij.js';
import { schrijfVerklaring } from '../archief/adapters/database/verklaring-opslag.js';
import { ObjectenOpruimen } from '../archief/application/objecten-opruimen.js';
import { verklaringVoor } from '../archief/domain/vernietigen.js';
import type { Schema } from '../database/schema.js';
import { leesInkomenConfiguratie, leesVernietigerConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import {
  inkomensbucketVan,
  leesInkomensopslagConfiguratie,
  leesObjectopslagBeheer,
} from '../objectopslag/configuratie.js';
import { Objectopslag } from '../objectopslag/objectopslag.js';
import { Objectvernietiger } from '../objectopslag/objectvernietiger.js';
import {
  haalBetaalopdrachtWeg,
  zetBetaalopdrachtKlaar,
  zetBewaartermijnen,
  zetBijstandsaanvraagKlaar,
  zetPartner,
} from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import { InkomenswerkOpslag } from './adapters/database/inkomenswerk-opslag.js';
import { InkomensVernietigOpslag, verwijderDossierMetPersoon } from './adapters/database/vernietig-opslag.js';
import type { Inkomensmedewerker } from './application/inkomensmedewerker.js';
import { InkomensdossiersVernietigen } from './application/vernietigen.js';
import { InkomensVernietigingslijst } from './application/vernietigingslijst.js';

// R-073 Dossiers bijzondere bijstand echt vernietigen (migratie 0114; V-I32), met de rol vernietiger_<gemeente>. Alleen dossiers die deze test zelf maakt: elke ronde
// noemt ze (`zaken`). De bewaartermijnen zijn van de hele gemeente: ze staan er alleen tijdens deze test. Alle gegevens zijn synthetisch.
const run = randomUUID().slice(0, 8);
const GESLOTEN = '2027-06-10T09:00:00.000Z';
const NU = '2037-06-12T09:00:00.000Z';
const SYSTEEM = 'integratietest';
const ROL = 'vernietiger_vlietdorp';

let VLIETDORP: GemeenteId;
let inkomen: GemeenteDatabases;
let vernietiger: GemeenteDatabases;
let beheer: Kysely<Schema>;
let lijst: InkomensVernietigingslijst;
let commando: InkomensdossiersVernietigen;
let TESSA: Inkomensmedewerker;
let teller = 0;
const kenmerken: string[] = [];

beforeAll(async () => {
  const configuratie = leesInkomenConfiguratie(process.env);
  VLIETDORP = parseGemeente(
    'vlietdorp',
    configuratie.gemeenten.map((g) => g.gemeente),
  );
  inkomen = new GemeenteDatabases(configuratie);
  vernietiger = new GemeenteDatabases(leesVernietigerConfiguratie(process.env));
  beheer = beheerdatabase('vlietdorp');
  lijst = new InkomensVernietigingslijst(new InkomenswerkOpslag(inkomen), () => NU);
  commando = new InkomensdossiersVernietigen(new InkomensVernietigOpslag(vernietiger), () => NU, SYSTEEM);
  TESSA = { id: `u-tessa-${run}`, gemeente: VLIETDORP, rollen: ['inkomensteamleider'] };
  await beheer.transaction().execute(zetBewaartermijnen);
});
afterAll(async () => {
  await beheer?.transaction().execute(async (trx) => {
    await trx.deleteFrom('bewaarcategorie').where('domein', '=', 'inkomen').execute();
    // Wat bleef staan, heeft een berekening zonder parameters; een andere test rekent elke berekening na.
    const staat = trx.selectFrom('betaalopdracht').select('kenmerk').where('kenmerk', 'in', kenmerken);
    for (const { kenmerk } of kenmerken.length === 0 ? [] : await staat.execute())
      await haalBetaalopdrachtWeg(trx, kenmerk);
  });
  await beheer?.destroy();
  await inkomen?.onModuleDestroy();
  await vernietiger?.onModuleDestroy();
});

interface Dossier {
  readonly aanvraag: string;
  readonly team: string;
  readonly persoon: string;
  readonly kenmerk: string;
  readonly document: string;
}

/** Een toegekend en betaald dossier dat op 10 juni 2027 is gesloten. */
async function maakDossier(volgende?: Dossier): Promise<Dossier> {
  teller += 1;
  const eigen = `${run}-${teller}`;
  return beheer.transaction().execute(async (trx) => {
    const { aanvraag, team, persoon } = await zetBijstandsaanvraagKlaar(
      trx,
      eigen,
      volgende && { team: volgende.team, persoon: volgende.persoon, dag: '2027-06-01' },
    );
    if (volgende === undefined) {
      await trx.insertInto('teamlid').values({ team, medewerker: TESSA.id, rol: 'inkomensteamleider' }).execute();
    }
    const kenmerk = await zetBetaalopdrachtKlaar(trx, aanvraag);
    kenmerken.push(kenmerk);
    await antwoord(trx, kenmerk, 1, 'uitgevoerd', GESLOTEN);
    await trx
      .insertInto('inkomenssluiting')
      .values({ aanvraag, volgnummer: 1, feit: 3, betaling: kenmerk, actor: 'u-ivo', tijdstip: GESLOTEN })
      .execute();
    return { aanvraag, team, persoon, kenmerk, document: `ID-${eigen}` };
  });
}
const antwoord = (
  db: Kysely<Schema>,
  kenmerk: string,
  volgnummer: number,
  soort: 'uitgevoerd' | 'teruggeboekt',
  ontvangen_op: string,
) =>
  db
    .insertInto('betaalantwoord')
    .values({ kenmerk, volgnummer, poging: null, soort, reden: null, ontvangen_op })
    .execute();

const geefAkkoord = ({ aanvraag }: Dossier) => lijst.geefAkkoord(TESSA, aanvraag, true);
const ronde = (dossiers: readonly Dossier[], voerUit = true) =>
  commando.ronde(VLIETDORP, { voerUit, zaken: dossiers.map((d) => d.aanvraag) });

/** De opdrachten van `inkomenszaak_sql` in scripts/cluster/herstelzaken.sh: een dossier met een rij in elke tabel. `pnpm controle` bewaakt dat er geen tabel mist. */
function volDossier(merkteken: string): string {
  const script = readFileSync(
    fileURLToPath(new URL('../../../../scripts/cluster/herstelzaken.sh', import.meta.url)),
    'utf8',
  );
  const opdrachten = /^inkomenszaak_sql\(\).*?<<SQL\n(.*?)^SQL$/ms.exec(script)?.[1];
  if (opdrachten === undefined) throw new Error('inkomenszaak_sql staat niet meer in herstelzaken.sh');
  return opdrachten.replaceAll('$m', merkteken);
}

/** In welke tabellen nog iets staat met dit merkteken, of met de md5 ervan (het kenmerk van de betaling in `volDossier`). */
async function tabellenMet(db: Kysely<Schema>, merkteken: string): Promise<string[]> {
  const tabellen = await sql<{ naam: string }>`
    select c.relname as naam from pg_class c
    where c.relkind = 'r' and c.relnamespace = 'public'::regnamespace order by c.relname collate "C"`.execute(db);
  const gevonden: string[] = [];
  for (const { naam } of tabellen.rows) {
    const { rows } = await sql`
      select 1 from ${sql.table(naam)} t
      where strpos(t::text, ${merkteken}) > 0 or strpos(t::text, md5(${merkteken})) > 0 limit 1`.execute(db);
    if (rows.length > 0) gevonden.push(naam);
  }
  return gevonden;
}

const auditVan = async (aanvraag: string) =>
  (
    await beheer
      .selectFrom('audit')
      .select(['actor', 'actortype', 'handeling', 'objecttype', 'doel'])
      .where('object_id', '=', aanvraag)
      .where('actortype', '=', 'beheer')
      .orderBy('id')
      .execute()
  ).map((r) => `${r.actor} ${r.handeling} ${r.objecttype} (${r.doel})`);
const auditregel = (handeling: string) => `${ROL} ${handeling} inkomensaanvraag (bewaartermijn inkomen bewaken)`;

const draagkrachtVan = async (persoon: string) => {
  const { rows } = await sql<{ door: number; aanvraag: string | null; bedrag: number; reden: string | null }>`
    select p.verbruikt_door_vernietigde as door, v.aanvraag, v.bedrag, v.reden
    from draagkrachtperiode p join draagkrachtvaststelling v on v.persoon = p.persoon and v.vanaf = p.vanaf
    where p.persoon = ${persoon} order by v.volgnummer`.execute(beheer);
  return rows;
};
const bestaat = async (tabel: 'inkomensaanvraag' | 'persoon', id: string) =>
  (await beheer.selectFrom(tabel).select('id').where('id', '=', id).execute()).length === 1;

class TerugDraaien extends Error {}

describe('alles van een dossier (migratie 0114)', () => {
  it('elke tabel die naar een aanvraag of een betaling verwijst, mag de vernietiger verwijderen, of gaat met de draagkracht', async () => {
    const { rows } = await sql<{ tabel: string }>`
      with recursive afhankelijk as (
        select c.conrelid as tabel from pg_constraint c
        where c.contype = 'f' and c.confrelid in ('inkomensaanvraag'::regclass, 'betaalopdracht'::regclass)
        union
        select c.conrelid from pg_constraint c join afhankelijk a on c.confrelid = a.tabel where c.contype = 'f'
      )
      select a.tabel::regclass::text as tabel from afhankelijk a
      where not has_table_privilege(${ROL}, a.tabel, 'DELETE') order by 1`.execute(beheer);
    expect(rows.map((r) => r.tabel)).toEqual([
      'draagkrachtvaststelling',
      'draagkrachtverbruik',
      'inkomensberekening_draagkracht',
    ]);
  });

  it('V-I32, punt 5: een dossier met een rij in elke tabel laat alleen het oordeel, de verklaring en het team na', async () => {
    const m = `vn-${run}`;
    const poging = beheer.transaction().execute(async (trx) => {
      // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit het script, met een merkteken uit deze test
      await sql.raw(volDossier(m)).execute(trx);
      await na_een_herstel(trx, m);
      const vooraf = await tabellenMet(trx, m);
      expect(vooraf.filter((t) => /^(inkomen|betaal|betaling_|draagkracht)/.test(t))).toEqual(
        expect.arrayContaining(['betaalvergelijking', 'betaling_nagegaan', 'inkomensaanvraag', 'inkomensrekening']),
      );

      await sql`set local role vernietiger_vlietdorp`.execute(trx);
      await verklaar(trx, `${m}-IA`);
      expect(await verwijderDossierMetPersoon(trx, `${m}-IA`)).toEqual({ personen: 2 });
      await sql`reset role`.execute(trx);

      expect(await tabellenMet(trx, m)).toEqual([
        // De auditregel gaat over het team, dat blijft.
        'audit',
        'inkomensvernietigingsoordeel',
        'team',
        'team_geschiedenis',
        'vernietigingsverklaring',
      ]);
      throw new TerugDraaien();
    });
    await expect(poging).rejects.toBeInstanceOf(TerugDraaien);
  });

  it('een betaling die na een herstel is gevonden, gaat met het dossier mee, met de naam en het nummer', async () => {
    const poging = beheer.transaction().execute(async (trx) => {
      const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      const kenmerk = randomUUID().replaceAll('-', '');
      await zetStop(trx, 'BS-gevonden');
      await sql`insert into betaallijst (stop, tijdstip) values ('BS-gevonden', now())`.execute(trx);
      await trx
        .insertInto('gevonden_betaling')
        .values({
          kenmerk,
          stop: 'BS-gevonden',
          naam: 'Nora Synthetisch',
          rekeningnummer: 'NL91ABNA0417164300',
          bedrag: 19_600,
          ontvangen_op: GESLOTEN,
          standen: ['aangenomen', 'uitgevoerd'],
          reden: null,
        })
        .execute();
      await trx
        .insertInto('gevonden_betaling_uitkomst')
        .values({ kenmerk, aanvraag, ...UDO })
        .execute();
      expect(await tabellenMet(trx, kenmerk)).toContain('betaalopdracht');

      await sql`set local role vernietiger_vlietdorp`.execute(trx);
      await verklaar(trx, aanvraag);
      await verwijderDossierMetPersoon(trx, aanvraag);
      await sql`reset role`.execute(trx);

      expect(await tabellenMet(trx, kenmerk)).toEqual([]);
      throw new TerugDraaien();
    });
    await expect(poging).rejects.toBeInstanceOf(TerugDraaien);
  });
});

const UDO = { actor: 'u-udo', rol: 'uitkeringsadministrateur', tijdstip: GESLOTEN };
const zetStop = (trx: Transaction<Schema>, id: string) =>
  sql`insert into betaalstop (id, journaal_bekend, sinds, begonnen_op, actor) values (${id}, false, null, now(), 'proef')`.execute(
    trx,
  );
/** Na een herstel is de betaling vergeleken en nagegaan (ADR-0049); het dossier van het script heeft dat niet. */
async function na_een_herstel(trx: Transaction<Schema>, m: string): Promise<void> {
  await zetStop(trx, 'BS-proef');
  await sql`insert into betaalvergelijking (stop, kenmerk, uitkomst, tijdstip) values ('BS-proef', md5(${m}), 'niet bekend', now())`.execute(
    trx,
  );
  await sql`insert into betaling_nagegaan (stop, kenmerk, actor, rol, tijdstip)
    values ('BS-proef', md5(${m}), ${UDO.actor}, ${UDO.rol}, now())`.execute(trx);
}
const verklaar = (trx: Transaction<Schema>, zaak: string) =>
  schrijfVerklaring(
    trx,
    verklaringVoor({
      zaak,
      domein: 'inkomen',
      bewaring: {
        categorie: { nummer: '8.1', omschrijving: 'Synthetisch' },
        grondslag: 'Synthetisch',
        bewaartermijnJaren: 10,
        bewaartermijnWeken: null,
        laatsteWijziging: kalenderdatum('2027-06-10'),
        vroegsteDagVanVernietigen: kalenderdatum('2037-06-10'),
      },
      akkoordDoor: 'u-tessa',
      akkoordOp: NU,
      vernietigdOp: NU,
      systeem: SYSTEEM,
      versie: 'proef',
      aantalDocumenten: 0,
    }),
    [],
  );

describe('het commando op een echte database (R-073)', () => {
  it('V-I32, punt 6: twee dossiers van één inwoner delen draagkracht: de bedragen blijven tot het tweede dossier ook weg is', async () => {
    const eerste = await maakDossier();
    const tweede = await maakDossier(eerste);
    const { persoon } = eerste;
    const periode = { persoon, vanaf: '2027-02-01' };
    const verbruik = { ...periode, besluit: 1, nummer: 0, herkomst: null };
    await beheer
      .insertInto('draagkrachtperiode')
      .values({ ...periode, tot_en_met: '2028-01-31' })
      .execute();
    await beheer
      .insertInto('draagkrachtvaststelling')
      .values([
        {
          ...periode,
          volgnummer: 1,
          bedrag: 37_404,
          reden: null,
          aanvraag: eerste.aanvraag,
          berekening: 1,
          actor: 'u-ines',
          tijdstip: GESLOTEN,
        },
      ])
      .execute();
    await beheer
      .insertInto('draagkrachtverbruik')
      .values([
        { ...verbruik, aanvraag: eerste.aanvraag, bedrag: 10_500 },
        { ...verbruik, aanvraag: tweede.aanvraag, bedrag: 5_000 },
      ])
      .execute();
    await geefAkkoord(eerste);

    // Een proef verandert niets.
    expect(await ronde([eerste, tweede], false)).toMatchObject({ uitgevoerd: false, vernietigd: [eerste.aanvraag] });
    expect(await bestaat('inkomensaanvraag', eerste.aanvraag)).toBe(true);

    expect(await ronde([eerste, tweede])).toEqual({
      gemeente: VLIETDORP,
      uitgevoerd: true,
      vernietigd: [eerste.aanvraag],
      geweigerd: [{ zaak: tweede.aanvraag, reden: 'geen akkoord', zonderTeamleider: false }],
      bezet: [],
      uitgesteld: 0,
      documenten: 1,
      personen: 0,
    });
    const blijft = ['audit', 'inkomensvernietigingsoordeel', 'vernietigingsverklaring'];
    expect(await tabellenMet(beheer, eerste.aanvraag)).toEqual([...blijft, 'te_vernietigen_object'].sort());
    expect(await tabellenMet(beheer, eerste.kenmerk)).toEqual([]);
    expect(await auditVan(eerste.aanvraag)).toEqual([auditregel('raadplegen'), auditregel('vernietigen')]);
    expect(await bestaat('persoon', persoon)).toBe(true);
    expect(await draagkrachtVan(persoon)).toEqual([{ door: 10_500, aanvraag: null, bedrag: 37_404, reden: null }]);
    // Een volgende berekening van deze inwoner telt mee wat het vernietigde dossier verbruikte.
    const perioden = await new InkomenswerkOpslag(inkomen).binnen(VLIETDORP, (o) => o.draagkrachtperioden([persoon]));
    expect(perioden.map((p) => p.verbruik)).toEqual([
      [
        { aanvraag: null, bedrag: 10_500, herkomst: null },
        { aanvraag: tweede.aanvraag, bedrag: 5_000, herkomst: null },
      ],
    ]);
    expect(
      await beheer.selectFrom('vernietigingsverklaring').selectAll().where('zaak', '=', eerste.aanvraag).execute(),
    ).toMatchObject([
      {
        domein: 'inkomen',
        categorie: '8.1',
        bewaartermijn_jaren: 10,
        bewaartermijn_weken: null,
        akkoord_door: TESSA.id,
        aantal_documenten: 1,
        objecten_verwijderd_op: null,
      },
    ]);

    await geefAkkoord(tweede);
    expect(await ronde([eerste, tweede])).toMatchObject({ vernietigd: [tweede.aanvraag], geweigerd: [], personen: 1 });
    expect(await draagkrachtVan(persoon)).toEqual([]);
    expect(await tabellenMet(beheer, persoon)).toEqual([]);
  });

  it('V-I40: de partner gaat pas mee weg als die geen eigen dossier meer heeft, en zo lang blijft ook hun gezamenlijke draagkracht', async () => {
    const samen = await maakDossier();
    const vanDePartner = await maakDossier();
    const { persoon } = samen;
    const partner = vanDePartner.persoon;
    // Eerst vroeg de een aan, later de ander: twee dossiers, één periode.
    await beheer.transaction().execute(async (trx) => {
      await zetPartner(trx, samen.aanvraag, partner);
      await zetPartner(trx, vanDePartner.aanvraag, persoon);
    });
    const periode = { persoon, vanaf: '2027-02-01' };
    await beheer
      .insertInto('draagkrachtperiode')
      .values({ ...periode, partner, tot_en_met: '2028-01-31' })
      .execute();
    await beheer
      .insertInto('draagkrachtvaststelling')
      .values({
        ...periode,
        volgnummer: 1,
        bedrag: 10_586,
        reden: null,
        aanvraag: samen.aanvraag,
        berekening: 1,
        actor: 'u-ines',
        tijdstip: GESLOTEN,
      })
      .execute();
    await beheer
      .insertInto('draagkrachtverbruik')
      .values([
        { ...periode, aanvraag: samen.aanvraag, besluit: 1, nummer: 0, bedrag: 10_000, herkomst: null },
        { ...periode, aanvraag: vanDePartner.aanvraag, besluit: 1, nummer: 0, bedrag: 586, herkomst: null },
      ])
      .execute();

    await geefAkkoord(samen);
    expect(await ronde([samen])).toMatchObject({ vernietigd: [samen.aanvraag], personen: 0 });
    for (const wie of [persoon, partner]) expect(await bestaat('persoon', wie)).toBe(true);
    expect(await draagkrachtVan(persoon)).toEqual([{ door: 10_000, aanvraag: null, bedrag: 10_586, reden: null }]);

    await geefAkkoord(vanDePartner);
    expect(await ronde([vanDePartner])).toMatchObject({ vernietigd: [vanDePartner.aanvraag], personen: 2 });
    expect(await draagkrachtVan(persoon)).toEqual([]);
    for (const wie of [persoon, partner]) expect(await tabellenMet(beheer, wie)).toEqual([]);
  });

  it('V-I32, punt 7: twee runs tegelijk vernietigen het dossier één keer', async () => {
    const dossier = await maakDossier();
    await geefAkkoord(dossier);
    const verslagen = await Promise.all([ronde([dossier]), ronde([dossier])]);
    expect(verslagen.flatMap((v) => v.vernietigd)).toEqual([dossier.aanvraag]);
    expect(verslagen.flatMap((v) => v.geweigerd)).toEqual([]);
    expect(await auditVan(dossier.aanvraag)).toEqual([auditregel('vernietigen')]);
  });

  it('V-I32, punt 4: kwam de betaling na het akkoord terug, dan is het dossier open en blijft het staan', async () => {
    const dossier = await maakDossier();
    await geefAkkoord(dossier);
    await antwoord(beheer, dossier.kenmerk, 2, 'teruggeboekt', NU);
    expect(await ronde([dossier])).toMatchObject({
      vernietigd: [],
      geweigerd: [{ zaak: dossier.aanvraag, reden: 'niet aan de beurt' }],
    });
    expect(await bestaat('inkomensaanvraag', dossier.aanvraag)).toBe(true);
    expect(await auditVan(dossier.aanvraag)).toEqual([auditregel('vernietigen geweigerd')]);
  });

  it('een antwoord van het financiële systeem dat net wordt vastgelegd, houdt het dossier vast: niets weg, en een auditregel', async () => {
    const dossier = await maakDossier();
    await geefAkkoord(dossier);
    let laatLos: () => void = () => undefined;
    const vrij = new Promise<void>((klaar) => (laatLos = klaar));
    let heeftLock: () => void = () => undefined;
    const vergrendeld = new Promise<void>((klaar) => (heeftLock = klaar));
    const vastgehouden = beheer.transaction().execute(async (trx) => {
      await sql`select pg_advisory_xact_lock(hashtextextended(${`betaling:${dossier.kenmerk}`}, 0))`.execute(trx);
      heeftLock();
      await vrij;
    });
    await vergrendeld;
    try {
      expect(await ronde([dossier])).toMatchObject({ vernietigd: [], bezet: [dossier.aanvraag] });
    } finally {
      laatLos();
      await vastgehouden;
    }
    expect(await bestaat('inkomensaanvraag', dossier.aanvraag)).toBe(true);
    expect(await auditVan(dossier.aanvraag)).toEqual([auditregel('vernietigen bezet')]);
  }, 20_000);

  it('V-I32, punt 8: de inhoud van het document gaat weg uit de bucket van Inkomen, met alle versies', async () => {
    const namen = leesInkomenConfiguratie(process.env).gemeenten.map((g) => g.gemeente);
    const objectopslag = new Objectopslag(leesInkomensopslagConfiguratie(process.env, namen));
    const objectvernietiger = new Objectvernietiger(leesObjectopslagBeheer(process.env), VLIETDORP, inkomensbucketVan);
    const opruimen = new ObjectenOpruimen(new ObjectWachtrij(vernietiger, 'inkomen'), () => NU);
    try {
      const inhoud = new TextEncoder().encode(`%PDF-1.7 synthetisch besluit van de Raad ${run}`);
      const bewaard = await objectopslag.bewaar(VLIETDORP, inhoud, 'application/pdf');
      const dossier = await maakDossier();
      await sql`update inkomensdocument set objectsleutel = ${bewaard.sleutel}, objectversie = ${bewaard.versie}
        where id = ${dossier.document}`.execute(beheer);
      await geefAkkoord(dossier);
      const zaken = [dossier.aanvraag];
      expect(await ronde([dossier])).toMatchObject({ vernietigd: zaken, documenten: 1 });
      expect(await objectopslag.haal(VLIETDORP, bewaard)).toEqual(inhoud);

      // De ronde van de Wmo laat dit dossier liggen: haar documenten staan in een andere bucket.
      const vanDeWmo = new ObjectenOpruimen(new ObjectWachtrij(vernietiger, 'wmo'), () => NU);
      expect(await vanDeWmo.ronde(VLIETDORP, objectvernietiger, { zaken })).toMatchObject({ objecten: 0 });

      expect(await opruimen.ronde(VLIETDORP, objectvernietiger, { zaken })).toEqual({
        uitgevoerd: true,
        zaken,
        objecten: 1,
        versies: 1,
        mislukt: [],
      });
      await expect(objectopslag.haal(VLIETDORP, bewaard)).rejects.toThrow();
      expect(await auditVan(dossier.aanvraag)).toEqual([auditregel('vernietigen'), auditregel('objecten vernietigen')]);
      expect(
        await beheer
          .selectFrom('vernietigingsverklaring')
          .select('objecten_verwijderd_op')
          .where('zaak', '=', dossier.aanvraag)
          .execute(),
      ).toEqual([{ objecten_verwijderd_op: new Date(NU) }]);
    } finally {
      objectopslag.sluit();
      objectvernietiger.sluit();
    }
  });
});
