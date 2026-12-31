import { randomUUID } from 'node:crypto';
import { type Kysely, sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import { BewaringOpslag, GEEN_ZAAK, OBJECTTYPES_VAN_DE_ZAAK } from './adapters/database/bewaring-opslag.js';
import { BewaringAfleiden } from './application/bewaring-afleiden.js';

// De bewaring van een zaak (R-034; ADR-0040) tegen de echte database, met de app-rol: de categorie uit de tabel van
// de gemeente (migratie 0037), de laatste wijziging uit de audit per objecttype, het resultaat uit de melding en de
// beschikking. De beheerrol zet de zaak en de auditregels met een vast tijdstip neer; de afleiding leest als app-rol.
// Elke test maakt een eigen zaak; een achtervoegsel per run houdt de test herhaalbaar (LES-0011). Alle gegevens
// synthetisch, zonder persoon.
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-BW-${run}`;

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

let databases: GemeenteDatabases;
let vd: Kysely<Schema>;
let teller = 0;

beforeAll(() => {
  databases = new GemeenteDatabases(configuratie);
  vd = alsBeheerder(vlietdorp);
});

afterAll(async () => {
  await vd?.destroy();
  await databases?.onModuleDestroy();
});

const afleiden = () => new BewaringAfleiden(new BewaringOpslag(databases));

/** Een auditregel met een vast tijdstip, zoals de API hem schrijft, maar door de beheerrol neergezet. */
async function audit(
  tijdstip: string,
  handeling: string,
  objecttype: string,
  objectId: string,
  actortype = 'medewerker',
): Promise<void> {
  await sql`
    insert into audit (tijdstip, gemeente, actor, actortype, handeling, objecttype, object_id, doel)
    values (${tijdstip}, ${vlietdorp}, ${id('actor')}, ${actortype}, ${handeling}, ${objecttype}, ${objectId},
      'onderzoek')`.execute(vd);
}

/** Een melding met een verslag en een aanvraag, en de auditregels van 11 januari tot en met 8 februari 2027. */
async function maakZaak(): Promise<{ melding: string; verslag: string; aanvraag: string }> {
  teller += 1;
  const melding = id(`M-${teller}`);
  const verslag = id(`V-${teller}`);
  const aanvraag = id(`A-${teller}`);
  await vd
    .insertInto('melding')
    .values({
      id: melding,
      meldingsdatum: '2027-01-11',
      toegewezen_aan: id('C-15'),
      status: 'in behandeling',
      team: 'standaard',
    })
    .execute();
  await vd.insertInto('verslag').values({ id: verslag, melding }).execute();
  await vd
    .insertInto('aanvraag')
    .values({
      id: aanvraag,
      melding,
      voorziening: 'begeleiding',
      aanvraagdatum: '2027-02-08',
      weg: 'portaal',
      ontvangen_op: '2027-02-08T09:15:00.000Z',
      geregistreerd_op: null,
      geregistreerd_door: null,
    })
    .execute();
  await audit('2027-01-11T08:00:00.000Z', 'melding indienen', 'melding', melding, 'persoon');
  await audit('2027-02-01T09:00:00.000Z', 'verstrekken', 'verslag', verslag);
  await audit('2027-02-08T09:15:00.000Z', 'aanvragen', 'aanvraag', aanvraag, 'persoon');
  return { melding, verslag, aanvraag };
}

/** De beschikking bekendgemaakt op 2027-02-15 om 11:00 Nederlandse tijd, en de melding afgerond (R-030). */
async function maakBekend(zaak: { melding: string; aanvraag: string }, uitkomst = 'toekenning'): Promise<void> {
  const op = '2027-02-15T10:00:00.000Z';
  await vd
    .insertInto('conceptbeschikking')
    .values({
      aanvraag: zaak.aanvraag,
      volgnummer: 1,
      opgeslagen_door: id('C-15'),
      opgeslagen_op: op,
      ...(uitkomst === 'afwijzing'
        ? { uitkomst, afwijzingsgronden: ['eigen mogelijkheden'], gevraagd_op: [], opvang: false }
        : {}),
    })
    .execute();
  await vd
    .insertInto('aanbieding')
    .values({ aanvraag: zaak.aanvraag, volgnummer: 1, aangeboden_door: id('C-15'), aangeboden_op: op })
    .execute();
  await vd
    .insertInto('beschikking')
    .values({
      aanvraag: zaak.aanvraag,
      volgnummer: 1,
      uitkomst,
      inhoud: JSON.stringify({ synthetisch: true, uitkomst }),
      sjabloonversie: 'test',
      toets: 'nooit',
      dagtekening: '2027-02-15',
      bekendgemaakt_op: op,
      vastgesteld_door: id('T-1'),
    })
    .execute();
  await vd.updateTable('melding').set({ status: 'afgerond' }).where('id', '=', zaak.melding).execute();
  // Het objecttype `beschikking` draagt het ID van de aanvraag (ADR-0037, aanvulling 2026-12-10).
  await audit(op, 'vaststellen', 'beschikking', zaak.aanvraag);
}

describe('de bewaring van een zaak tegen de database (R-034, ADR-0040)', () => {
  it('een bekendgemaakte toekenning: 8.1.1, de laatste wijziging uit de audit en vijftien jaar later (GC-172)', async () => {
    const zaak = await maakZaak();
    await maakBekend(zaak);

    expect(await afleiden().vanMelding(vlietdorp, zaak.melding, kalenderdatum('2027-03-01'))).toEqual({
      categorie: { nummer: '8.1.1', omschrijving: 'Wmo-voorziening verstrekt' },
      grondslag: 'Wmo 2015 art. 5.3.4',
      bewaartermijnJaren: 15,
      laatsteWijziging: '2027-02-15',
      vroegsteDagVanVernietigen: '2042-02-15',
    });
  });

  it('een latere vastlegging schuift de dag op; raadplegen, een weigering en beheer niet (GC-173 en GC-174)', async () => {
    const zaak = await maakZaak();
    await maakBekend(zaak);
    await audit('2027-02-22T13:00:00.000Z', 'opnieuw versturen', 'aanvraag', zaak.aanvraag);
    await audit('2030-03-04T08:00:00.000Z', 'raadplegen', 'melding', zaak.melding);
    await audit('2030-03-05T08:00:00.000Z', 'herverdelen geweigerd', 'melding', zaak.melding);
    await audit('2030-03-06T08:00:00.000Z', 'verslag bijwerken bezet', 'verslag', zaak.verslag);
    await audit('2031-06-10T08:00:00.000Z', 'wijzigen', 'melding', zaak.melding, 'beheer');

    expect(await afleiden().vanMelding(vlietdorp, zaak.melding, kalenderdatum('2035-09-03'))).toMatchObject({
      laatsteWijziging: '2027-02-22',
      vroegsteDagVanVernietigen: '2042-02-22',
    });
    // Met een peildatum van vóór de latere vastlegging telt ze nog niet mee (ADR-0015).
    expect(await afleiden().vanMelding(vlietdorp, zaak.melding, kalenderdatum('2027-02-21'))).toMatchObject({
      laatsteWijziging: '2027-02-15',
    });
  });

  it('een peildatum van vóór het bekendmaken: geen categorie, ook vóór de eerste vastlegging', async () => {
    const zaak = await maakZaak();
    await maakBekend(zaak);

    expect(await afleiden().vanMelding(vlietdorp, zaak.melding, kalenderdatum('2027-02-14'))).toBe('geen categorie');
    expect(await afleiden().vanMelding(vlietdorp, zaak.melding, kalenderdatum('2020-01-01'))).toBe('geen categorie');
    expect(await afleiden().vanMelding(vlietdorp, zaak.melding, kalenderdatum('2027-02-15'))).toMatchObject({
      laatsteWijziging: '2027-02-15',
    });
  });

  it('een afwijzing heeft geen categorie: het selectiebesluit noemt alleen een verstrekte voorziening (GC-305, R-088)', async () => {
    const zaak = await maakZaak();
    await maakBekend(zaak, 'afwijzing');

    expect(await afleiden().vanMelding(vlietdorp, zaak.melding, kalenderdatum('2042-06-02'))).toBe('geen categorie');
  });

  it('een melding die nog loopt, heeft geen categorie, ook met een aanvraag (GC-176)', async () => {
    const zaak = await maakZaak();

    expect(await afleiden().vanMelding(vlietdorp, zaak.melding, kalenderdatum('2042-06-02'))).toBe('geen categorie');
  });

  it('de sporen van een zaak: de regels van de eigen melding, het verslag, de aanvraag en de beschikking', async () => {
    const zaak = await maakZaak();
    await maakBekend(zaak);
    const andere = await maakZaak();
    await audit('2029-01-01T08:00:00.000Z', 'verslag bijwerken', 'verslag', andere.verslag);

    const gelezen = await new BewaringOpslag(databases).zaak(vlietdorp, zaak.melding);

    expect(gelezen?.afhandeling).toEqual({ status: 'afgerond', bekendgemaaktOp: '2027-02-15' });
    expect(gelezen?.sporen.map((s) => `${s.tijdstip.slice(0, 10)} ${s.objecttype} ${s.handeling}`).sort()).toEqual([
      '2027-01-11 melding melding indienen',
      '2027-02-01 verslag verstrekken',
      '2027-02-08 aanvraag aanvragen',
      '2027-02-15 beschikking vaststellen',
    ]);
  });

  it('een andere gemeente kent de melding niet: geen zaak en geen bewaring', async () => {
    const zaak = await maakZaak();
    await maakBekend(zaak);

    expect(await new BewaringOpslag(databases).zaak(heuvelstad, zaak.melding)).toBeUndefined();
    expect(await afleiden().vanMelding(heuvelstad, zaak.melding, kalenderdatum('2027-03-01'))).toBeUndefined();
  });

  it('elk objecttype in de audit hoort bij de zaak of is uitgezonderd met reden (ADR-0040, optie 2A)', async () => {
    // De audit van deze database bevat wat de integratietests en de specificaties tot nu toe schreven. Een nieuw
    // objecttype dat in geen van de twee lijsten staat, telt stil niet mee: dan is de vroegste dag te vroeg.
    const { rows } = await sql<{ objecttype: string }>`select distinct objecttype from audit`.execute(vd);
    const bekend: readonly string[] = [...OBJECTTYPES_VAN_DE_ZAAK, ...GEEN_ZAAK];

    expect(rows.map((r) => r.objecttype).filter((o) => !bekend.includes(o))).toEqual([]);
  });
});
