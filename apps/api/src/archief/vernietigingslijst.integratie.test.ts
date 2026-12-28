import { randomUUID } from 'node:crypto';
import { type Kysely, sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { nuAlsTijdstip, vandaagInNederland } from '../klok.js';
import { MeldingBezet } from '../bezet/melding-bezet.js';
import { MeldingNietGevonden } from '../wmo-melding/application/melding-inzien.js';
import type { Medewerker } from '../wmo-melding/application/poorten.js';
import { kalenderdatum, plusDagen } from '../kalender/domain/kalenderdatum.js';
import { BewaringOpslag } from './adapters/database/bewaring-opslag.js';
import { VernietigingslijstOpslag } from './adapters/database/vernietigingslijst-opslag.js';
import { BewaringAfleiden } from './application/bewaring-afleiden.js';
import { VernietigingOordelen, VernietigingslijstBekijken } from './application/vernietigingslijst.js';

// De vernietigingslijst en het oordeel (R-035; ADR-0041, optie 1A en 2A; migratie 0038) tegen de echte database, met
// de app-rol. Een oordeel valt op de echte klok: de zaken hier zijn daarom bekendgemaakt in 2011, zodat ze vandaag
// voorbij hun vijftien jaar zijn. De beheerrol zet de zaak en haar auditregels met een vast tijdstip neer. Elke test
// maakt een eigen zaak in een eigen team van deze run (LES-0011). Alle gegevens synthetisch, zonder persoon.
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-VL-${run}`;

const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const namen = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', namen);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', namen);

function alsBeheerder(gemeente: GemeenteId): Kysely<Schema> {
  const verbinding = configuratie.gemeenten.find((g) => g.gemeente === gemeente);
  if (!verbinding) throw new Error(`Geen verbinding voor ${gemeente}`);
  return maakPostgresDatabase(
    {
      host: configuratie.host,
      poort: configuratie.poort,
      database: verbinding.database,
      gebruiker: beheer.gebruiker,
      wachtwoord: beheer.wachtwoord,
    },
    gemeente,
  );
}

const TEAM = id('team');
const ANDER_TEAM = id('ander');
const tara: Medewerker = { id: id('tara'), gemeente: vlietdorp, rollen: ['teamleider'] };
const andereTeamleider: Medewerker = { id: id('tl2'), gemeente: vlietdorp, rollen: ['teamleider'] };
// Dezelfde interne ID in een andere gemeente: er is geen pad naar de database van Vlietdorp.
const taraInHeuvelstad: Medewerker = { ...tara, gemeente: heuvelstad };

let databases: GemeenteDatabases;
let vd: Kysely<Schema>;
let teller = 0;

beforeAll(async () => {
  databases = new GemeenteDatabases(configuratie);
  vd = alsBeheerder(vlietdorp);
  await vd
    .insertInto('team')
    .values([
      { id: TEAM, naam: 'Team Vernietigingslijst' },
      { id: ANDER_TEAM, naam: 'Team Ander' },
    ])
    .execute();
  await vd
    .insertInto('teamlid')
    .values([
      { team: TEAM, medewerker: tara.id, rol: 'teamleider' },
      { team: ANDER_TEAM, medewerker: andereTeamleider.id, rol: 'teamleider' },
      // Lid zijn van een team maakt geen teamleider van dat team.
      { team: TEAM, medewerker: andereTeamleider.id, rol: 'consulent' },
    ])
    .execute();
});

afterAll(async () => {
  await vd?.destroy();
  await databases?.onModuleDestroy();
});

const lijst = () => new VernietigingslijstBekijken(new VernietigingslijstOpslag(databases), () => vandaagInNederland());
const oordelen = () => new VernietigingOordelen(new VernietigingslijstOpslag(databases), () => nuAlsTijdstip());
const eigen = (zaken: readonly { zaak: string }[], melding: string) => zaken.filter((z) => z.zaak === melding);

async function audit(tijdstip: string, handeling: string, objecttype: string, objectId: string): Promise<void> {
  await sql`
    insert into audit (tijdstip, gemeente, actor, actortype, handeling, objecttype, object_id, doel)
    values (${tijdstip}, ${vlietdorp}, ${id('actor')}, 'medewerker', ${handeling}, ${objecttype}, ${objectId},
      'besluit nemen')`.execute(vd);
}

/** Een afgeronde zaak in het team, met een toekenning die op 2011-02-15 is bekendgemaakt. */
async function maakZaak(team = TEAM): Promise<string> {
  teller += 1;
  const melding = id(`M-${teller}`);
  const aanvraag = id(`A-${teller}`);
  const op = '2011-02-15T10:00:00.000Z';
  await vd
    .insertInto('melding')
    .values({ id: melding, meldingsdatum: '2011-01-11', toegewezen_aan: id('C-15'), status: 'afgerond', team })
    .execute();
  await vd
    .insertInto('aanvraag')
    .values({
      id: aanvraag,
      melding,
      voorziening: 'begeleiding',
      aanvraagdatum: '2011-02-08',
      weg: 'portaal',
      ontvangen_op: '2011-02-08T09:15:00.000Z',
      geregistreerd_op: null,
      geregistreerd_door: null,
    })
    .execute();
  await vd
    .insertInto('conceptbeschikking')
    .values({ aanvraag, volgnummer: 1, opgeslagen_door: id('C-15'), opgeslagen_op: op })
    .execute();
  await vd
    .insertInto('aanbieding')
    .values({ aanvraag, volgnummer: 1, aangeboden_door: id('C-15'), aangeboden_op: op })
    .execute();
  await vd
    .insertInto('beschikking')
    .values({
      aanvraag,
      volgnummer: 1,
      inhoud: JSON.stringify({ synthetisch: true }),
      sjabloonversie: 'test',
      toets: 'nooit',
      dagtekening: '2011-02-15',
      bekendgemaakt_op: op,
      vastgesteld_door: id('T-1'),
    })
    .execute();
  await audit('2011-01-11T08:00:00.000Z', 'melding indienen', 'melding', melding);
  await audit(op, 'vaststellen', 'beschikking', aanvraag);
  return melding;
}

/** De toewijzing aan de aanbieder bij de beschikking van deze zaak, tot en met `einddatum`. */
async function kenToe(melding: string, einddatum: string): Promise<void> {
  await sql`insert into toewijzing_aanbieder (id, aanvraag, melding, toewijzingsnummer, aanbieder, categorie, code,
      toegewezen_op, ingangsdatum, einddatum, omvang_volume, omvang_eenheid, omvang_frequentie)
    values (${id(`TW-${teller}`)}, (select a.id from aanvraag a where a.melding = ${melding}), ${melding},
      nextval('toewijzingsnummer_reeks'), (select a.id from aanbieder a order by a.id limit 1), '02', '02A01',
      '2011-02-15T10:00:00Z', '2011-03-01', ${einddatum}, 2, 'uur', 'per week')`.execute(vd);
}

const auditVan = async (melding: string) =>
  (
    await vd
      .selectFrom('audit')
      .select(['actor', 'actortype', 'handeling', 'doel'])
      .where('objecttype', '=', 'melding')
      .where('object_id', '=', melding)
      .where('handeling', '!=', 'melding indienen')
      .orderBy('id')
      .execute()
  ).map((r) => `${r.actor === tara.id ? 'tara' : 'ander'} ${r.actortype} ${r.handeling} (${r.doel})`);

describe('de vernietigingslijst tegen de database (R-035, ADR-0041)', () => {
  it('de teamleider ziet de zaak van het eigen team met vaste velden, met één auditregel (GC-180 en GC-181)', async () => {
    const melding = await maakZaak();

    const { zaken } = await lijst().voor(tara);

    expect(eigen(zaken, melding)).toEqual([
      {
        zaak: melding,
        zaaknummer: expect.stringMatching(/^\d{4}-\d{6}$/),
        categorie: { nummer: '8.1.1', omschrijving: 'Wmo-voorziening verstrekt' },
        grondslag: 'Wmo 2015 art. 5.3.4',
        laatsteWijziging: '2011-02-15',
        vroegsteDagVanVernietigen: '2026-02-15',
        toegekendTot: null,
        stand: 'wacht op controle',
      },
    ]);
    expect(await auditVan(melding)).toEqual(['tara medewerker raadplegen (bewaartermijn bewaken)']);
  });

  it('op de vroegste dag zelf staat de zaak er nog niet; de dag erna wel (GC-180)', async () => {
    const melding = await maakZaak();

    expect(eigen((await lijst().voor(tara, kalenderdatum('2026-02-15'))).zaken, melding)).toEqual([]);
    expect(eigen((await lijst().voor(tara, kalenderdatum('2026-02-16'))).zaken, melding)).toHaveLength(1);
  });

  it('AUD-085: de einddatum van de toekenning staat erbij, en zolang ze loopt staat de zaak er niet op (GC-226)', async () => {
    const melding = await maakZaak();
    await kenToe(melding, '2026-06-30');

    expect(eigen((await lijst().voor(tara, kalenderdatum('2026-06-30'))).zaken, melding)).toEqual([]);
    expect(eigen((await lijst().voor(tara, kalenderdatum('2026-07-01'))).zaken, melding)).toMatchObject([
      { toegekendTot: '2026-06-30', stand: 'wacht op controle' },
    ]);
  });

  it('een andere teamleider, ook als lid van het team, en dezelfde ID in een andere gemeente zien haar niet (GC-181)', async () => {
    const melding = await maakZaak();

    expect(eigen((await lijst().voor(andereTeamleider)).zaken, melding)).toEqual([]);
    expect(eigen((await lijst().voor(taraInHeuvelstad)).zaken, melding)).toEqual([]);
    expect(await auditVan(melding)).toEqual([]);
  });

  it('een zaak die nog loopt of jonger is dan de termijn staat er niet op', async () => {
    const lopend = await maakZaak();
    await vd.updateTable('melding').set({ status: 'in behandeling' }).where('id', '=', lopend).execute();
    const jong = await maakZaak();
    await audit('2020-06-01T08:00:00.000Z', 'opnieuw versturen', 'melding', jong);

    const { zaken } = await lijst().voor(tara);

    expect(eigen(zaken, lopend)).toEqual([]);
    expect(eigen(zaken, jong)).toEqual([]);
  });

  it('akkoord: een oordeel met de laatste wijziging, een auditregel, en de vroegste dag verschuift niet', async () => {
    const melding = await maakZaak();

    expect(await oordelen().geefAkkoord(tara, melding)).toMatchObject({ zaak: melding, stand: 'akkoord' });

    const rijen = await vd.selectFrom('vernietigingsoordeel').selectAll().where('zaak', '=', melding).execute();
    expect(rijen).toMatchObject([
      { oordeel: 'akkoord', reden: null, einddatum: null, door: tara.id, laatste_wijziging: '2011-02-15' },
    ]);
    expect(await auditVan(melding)).toEqual(['tara medewerker akkoord op vernietigen (bewaartermijn bewaken)']);
    // Het akkoord is geen vastlegging bij de zaak (R-034): de bewaring en de stand blijven.
    const bewaring = await new BewaringAfleiden(new BewaringOpslag(databases)).vanMelding(
      vlietdorp,
      melding,
      vandaagInNederland(),
    );
    expect(bewaring).toMatchObject({ laatsteWijziging: '2011-02-15', vroegsteDagVanVernietigen: '2026-02-15' });
    expect(eigen((await lijst().voor(tara)).zaken, melding)).toMatchObject([{ stand: 'akkoord' }]);
    await expect(oordelen().geefAkkoord(tara, melding)).rejects.toMatchObject({ reden: 'al akkoord' });
  });

  it('een vastlegging na het akkoord haalt de zaak van de lijst (GC-185)', async () => {
    const melding = await maakZaak();
    await oordelen().geefAkkoord(tara, melding);

    await audit(nuAlsTijdstip(), 'opnieuw versturen', 'melding', melding);

    expect(eigen((await lijst().voor(tara)).zaken, melding)).toEqual([]);
    await expect(oordelen().geefAkkoord(tara, melding)).rejects.toMatchObject({ reden: 'niet op de lijst' });
  });

  it('uitzonderen vraagt een reden en een einddatum in de toekomst; daarna staat de zaak er niet op (GC-182 en GC-183)', async () => {
    const melding = await maakZaak();
    const vandaag = vandaagInNederland();
    const einddatum = plusDagen(vandaag, 30);

    await expect(oordelen().zonderUit(tara, melding, { einddatum })).rejects.toMatchObject({
      reden: 'reden ontbreekt',
    });
    await expect(oordelen().zonderUit(tara, melding, { reden: 'Synthetische reden' })).rejects.toMatchObject({
      reden: 'einddatum ontbreekt',
    });
    await expect(
      oordelen().zonderUit(tara, melding, { reden: 'Synthetische reden', einddatum: vandaag }),
    ).rejects.toMatchObject({ reden: 'einddatum niet in de toekomst' });
    expect(eigen((await lijst().voor(tara)).zaken, melding)).toHaveLength(1);

    await oordelen().zonderUit(tara, melding, { reden: 'Synthetische reden', einddatum });

    expect(eigen((await lijst().voor(tara)).zaken, melding)).toEqual([]);
    expect(eigen((await lijst().voor(tara, einddatum)).zaken, melding)).toEqual([]);
    expect(eigen((await lijst().voor(tara, plusDagen(einddatum, 1))).zaken, melding)).toMatchObject([
      { stand: 'wacht op controle', laatsteWijziging: '2011-02-15' },
    ]);
    expect((await auditVan(melding)).filter((r) => !r.includes('raadplegen'))).toEqual([
      'tara medewerker uitzonderen van vernietigen geweigerd (bewaartermijn bewaken)',
      'tara medewerker uitzonderen van vernietigen geweigerd (bewaartermijn bewaken)',
      'tara medewerker uitzonderen van vernietigen geweigerd (bewaartermijn bewaken)',
      'tara medewerker uitzonderen van vernietigen (bewaartermijn bewaken)',
    ]);
  });

  it('GC-267 en GC-268: uitgezonderd met naam en reden; wijzigen vijf tegelijk, dan lukt er één', async () => {
    const melding = await maakZaak();
    const vandaag = vandaagInNederland();
    const eerst = { reden: 'Er loopt een klacht', einddatum: plusDagen(vandaag, 90) };
    await vd
      .insertInto('medewerker')
      .values({ id: tara.id, weergavenaam: 'Tara Synthetisch' })
      .onConflict((c) => c.doNothing())
      .execute();
    const overzicht = async (dag = vandaag) => eigen((await lijst().uitgezonderd(tara, dag)).zaken, melding);
    expect(await overzicht()).toEqual([]);

    await oordelen().zonderUit(tara, melding, eerst);

    const [zaak] = (await lijst().uitgezonderd(tara)).zaken.filter((z) => z.zaak === melding);
    expect(zaak).toEqual({
      zaak: melding,
      zaaknummer: expect.stringMatching(/^\d{4}-\d{6}$/),
      laatsteWijziging: '2011-02-15',
      uitgezonderdTotEnMet: eerst.einddatum,
      reden: 'Er loopt een klacht',
      door: 'Tara Synthetisch',
      vastgelegdOp: vandaag,
      uitzondering: expect.any(Number),
    });
    expect((await lijst().uitgezonderd(andereTeamleider)).zaken).toEqual([]);
    expect((await lijst().uitgezonderd(taraInHeuvelstad)).zaken).toEqual([]);
    expect(await overzicht(plusDagen(eerst.einddatum, 1))).toEqual([]);

    const wijziging = {
      reden: 'De klacht is bijna klaar',
      einddatum: plusDagen(vandaag, 30),
      vervangt: zaak?.uitzondering,
    };
    const samen = await Promise.allSettled(
      Array.from({ length: 5 }, () => oordelen().zonderUit(tara, melding, wijziging)),
    );
    expect(samen.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
    expect(samen.find((u) => u.status === 'rejected')?.reason).toMatchObject({ reden: 'uitzondering geldt niet meer' });
    expect(await overzicht()).toMatchObject([
      { uitgezonderdTotEnMet: wijziging.einddatum, reden: 'De klacht is bijna klaar' },
    ]);
    const oordeel = vd.selectFrom('vernietigingsoordeel').select('reden').where('zaak', '=', melding);
    expect((await oordeel.orderBy('volgnummer').execute()).map((r) => r.reden)).toEqual([
      'Er loopt een klacht',
      'De klacht is bijna klaar',
    ]);
  });

  it('wie geen teamleider van het team is: 404 met een auditregel en zonder oordeel', async () => {
    const melding = await maakZaak();

    await expect(oordelen().geefAkkoord(andereTeamleider, melding)).rejects.toBeInstanceOf(MeldingNietGevonden);
    await expect(oordelen().geefAkkoord(taraInHeuvelstad, melding)).rejects.toBeInstanceOf(MeldingNietGevonden);

    expect(await vd.selectFrom('vernietigingsoordeel').select('zaak').where('zaak', '=', melding).execute()).toEqual(
      [],
    );
    // De weigering in Heuvelstad staat in de audit van Heuvelstad, niet hier.
    expect(await auditVan(melding)).toEqual([
      'ander medewerker akkoord op vernietigen geweigerd (bewaartermijn bewaken)',
    ]);
  });

  it('de app-rol kan een oordeel niet veranderen of verwijderen', async () => {
    const melding = await maakZaak();
    await oordelen().geefAkkoord(tara, melding);
    const app = databases.voor(vlietdorp);

    await expect(
      app.updateTable('vernietigingsoordeel').set({ oordeel: 'uitzondering' }).where('zaak', '=', melding).execute(),
    ).rejects.toThrow(/permission denied/);
    await expect(app.deleteFrom('vernietigingsoordeel').where('zaak', '=', melding).execute()).rejects.toThrow(
      /permission denied/,
    );
  });

  it('een oordeel wacht op de lock van de melding: bezet met een auditregel, zonder oordeel (ADR-0033)', async () => {
    const melding = await maakZaak();

    await vd.transaction().execute(async (trx) => {
      await trx.selectFrom('melding').select('id').where('id', '=', melding).forUpdate().execute();
      await expect(oordelen().geefAkkoord(tara, melding)).rejects.toBeInstanceOf(MeldingBezet);
    });

    expect(await vd.selectFrom('vernietigingsoordeel').select('zaak').where('zaak', '=', melding).execute()).toEqual(
      [],
    );
    expect(await auditVan(melding)).toEqual(['tara medewerker akkoord op vernietigen bezet (bewaartermijn bewaken)']);
  }, 20_000);
});
