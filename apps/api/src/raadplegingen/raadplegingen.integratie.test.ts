import { randomUUID } from 'node:crypto';
import type { Kysely } from 'kysely';
import { sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { leesConfiguratie, leesInkomenConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { alsBrpPersoon } from '../personen/adapters/gesimuleerde-brp.js';
import { TESTINWONERS } from '../personen/adapters/testinwoners.js';
import type { Inwoner } from '../personen/application/inwoner.js';
import { parseBsn } from '../personen/domain/koppelen.js';
import { RaadplegingenBekijken } from './application/raadplegingen-bekijken.js';
import { vrijeTestnummers } from '../testhulp/bsn.testhulp.js';
import { zetInkomensteam, zetVermogensgrens } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import { PortaalOpslag } from '../wmo-melding/adapters/database/portaal-opslag.js';
import { RaadplegingenOpslag } from '../wmo-melding/adapters/database/raadplegingen-opslag.js';
import { WmoRaadplegingen } from '../wmo-melding/application/wmo-raadplegingen.js';
import { InkomensOpslag } from '../inkomen/adapters/database/inkomens-opslag.js';
import { BijstandAanvragen } from '../inkomen/application/bijstand-aanvragen.js';
import { EigenBijstandsaanvragen } from '../inkomen/application/eigen-bijstandsaanvragen.js';
import { Inkomensraadplegingen } from '../inkomen/application/inkomensraadplegingen.js';
import { centen } from '../inkomen/domain/centen.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';

// V-I36: "Wie zag mijn gegevens" met de regels van bijzondere bijstand op een echte database (R-024 van wmo-melding en R-072 van inkomen; ADR-0036 en
// ADR-0050), met de app-rol voor de Wmo en inkomen_<gemeente> voor Inkomen. Dat elke soort auditregel van Inkomen wordt gevonden, controleren
// inkomenswerk.integratie.test.ts en betaler.integratie.test.ts na elke test. Een eigen inwoner per test (LES-0011).
const NU = '2027-02-08T09:15:00.000Z';
let app: GemeenteDatabases;
let inkomen: GemeenteDatabases;
let beheer: Kysely<Schema>;
let bekijken: RaadplegingenBekijken;
let aanvragen: BijstandAanvragen;
let eigen: EigenBijstandsaanvragen;
let vrij: string[];
let nora: Inwoner;
let persoon: string;
let aanvraag: string;

const gemeente = (naam: string): GemeenteId => parseGemeente(naam, ['vlietdorp', 'heuvelstad']);

beforeAll(async () => {
  beheer = beheerdatabase('vlietdorp');
  await zetInkomensteam(beheer);
  await zetVermogensgrens(beheer);
  app = new GemeenteDatabases(leesConfiguratie(process.env));
  inkomen = new GemeenteDatabases(leesInkomenConfiguratie(process.env));
  const opslag = new InkomensOpslag(inkomen);
  bekijken = new RaadplegingenBekijken(
    new WmoRaadplegingen(new PortaalOpslag(app), new RaadplegingenOpslag(app)),
    new Inkomensraadplegingen(opslag),
  );
  aanvragen = new BijstandAanvragen(
    opslag,
    { bevraag: async () => alsBrpPersoon(TESTINWONERS.karolien) },
    () => NU,
    randomUUID,
  );
  eigen = new EigenBijstandsaanvragen(opslag, () => NU);
  const gebruikt = new Set((await beheer.selectFrom('persoon').select('bsn').execute()).map((p) => p.bsn));
  vrij = vrijeTestnummers().filter((n) => !gebruikt.has(n));
});
afterAll(async () => {
  await Promise.all([app?.onModuleDestroy(), inkomen?.onModuleDestroy(), beheer?.destroy()]);
});

const nieuweInwoner = (): Inwoner => {
  const nummer = vrij.pop();
  if (nummer === undefined) throw new Error('Geen vrij testnummer meer');
  return { id: `sub-${randomUUID()}`, gemeente: gemeente('vlietdorp'), rollen: ['inwoner'], bsn: parseBsn(nummer) };
};
const vraagAan = async (inwoner: Inwoner) =>
  aanvragen.vraagAan(inwoner, {
    leefvorm: 'alleen',
    inkomensmaand: kalenderdatum('2027-01-01'),
    maandinkomen: centen(144_805),
    getoondeGrens: centen(826_500),
    vermogen: null,
    rekeningnummer: 'NL91ABNA0417164300',
    instemmingPortaal: true,
  });
const schrijf = (
  tijdstip: string,
  regel: Partial<Record<'actor' | 'actortype' | 'handeling' | 'objecttype' | 'object_id' | 'doel', string>>,
) =>
  beheer
    .insertInto('audit')
    .values({
      gemeente: 'vlietdorp',
      tijdstip: new Date(tijdstip),
      actor: 'u-ivo',
      actortype: 'medewerker',
      handeling: 'raadplegen',
      objecttype: 'inkomensaanvraag',
      object_id: aanvraag,
      doel: 'bijstand beoordelen',
      ...regel,
    })
    .execute();

beforeEach(async () => {
  nora = nieuweInwoner();
  ({ id: aanvraag } = await vraagAan(nora));
  ({ persoon } = await beheer
    .selectFrom('inkomensaanvraag')
    .select('persoon')
    .where('id', '=', aanvraag)
    .executeTakeFirstOrThrow());
});

describe('wie zag mijn gegevens, met bijzondere bijstand', () => {
  it('V-I36: per dag de rol, wat, het doel en de aanvraag; geen weigering, geen naam of nummer, en niets van wat Nora zelf deed', async () => {
    await eigen.inzien(nora, aanvraag);
    await schrijf('2027-02-09T09:00:00Z', { actor: 'u-tessa', handeling: 'toewijzen', doel: 'inkomen werk verdelen' });
    await schrijf('2027-02-10T09:00:00Z', {});
    await schrijf('2027-02-10T09:10:00Z', {});
    await schrijf('2027-02-10T09:20:00Z', { handeling: 'proefberekenen', objecttype: 'inkomensberekening' });
    await schrijf('2027-02-10T09:40:00Z', { actor: 'u-iris', handeling: 'raadplegen geweigerd' });
    // Rij 1 van de rekeningen: het nummer dat Nora zelf opgaf.
    await schrijf('2027-02-10T09:30:00Z', {
      objecttype: 'inkomensrekening',
      object_id: `${aanvraag}/1`,
      handeling: 'vastleggen',
    });

    const regels = (await bekijken.bekijk(nora)).filter((r) => r.bijstandsaanvraagdatum !== undefined);
    const vast = { meldingsdatum: null, bijstandsaanvraagdatum: '2027-02-08' };
    const beoordelen = 'een aanvraag voor bijzondere bijstand beoordelen';
    expect(regels).toEqual([
      { ...vast, datum: '2027-02-10', rol: 'inkomensconsulent', wat: 'vastgelegd', doel: beoordelen, aantal: 1 },
      { ...vast, datum: '2027-02-10', rol: 'inkomensconsulent', wat: 'bekeken', doel: beoordelen, aantal: 3 },
      {
        ...vast,
        datum: '2027-02-09',
        rol: 'inkomensteamleider',
        wat: 'vastgelegd',
        doel: 'een aanvraag voor bijzondere bijstand aan een consulent toewijzen, zonder de inhoud',
        aantal: 1,
      },
    ]);
    expect(JSON.stringify(regels)).not.toMatch(/u-ivo|u-tessa|u-iris|NL91|T09/);
    expect(JSON.stringify(regels)).not.toContain(aanvraag);
  });

  it('V-I36: één auditregel van de Wmo en één van Inkomen; alleen Inkomen ziet de tweede', async () => {
    await bekijken.bekijk(nora);
    const regels = await beheer
      .selectFrom('audit')
      .select(['objecttype', 'doel', 'actor'])
      .where('object_id', '=', persoon)
      .where('objecttype', 'in', ['raadplegingen', 'inkomensraadplegingen'])
      .orderBy('id')
      .execute();
    expect(regels).toEqual([
      { objecttype: 'raadplegingen', doel: 'eigen zaak volgen', actor: persoon },
      { objecttype: 'inkomensraadplegingen', doel: 'bijstand zaak volgen', actor: persoon },
    ]);
    // De andere rollen lezen de audit niet of maar deels: migratie-0086.integratie.test.ts.
    for (const rol of ['app', 'inkomen'] as const) {
      const ziet = await beheer.transaction().execute(async (trx) => {
        await sql`set local role ${sql.id(`${rol}_vlietdorp`)}`.execute(trx); // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste rolnaam uit deze test
        return trx
          .selectFrom('audit')
          .select('objecttype')
          .where('object_id', '=', persoon)
          .where('objecttype', '=', 'inkomensraadplegingen')
          .execute();
      });
      expect(ziet, rol).toHaveLength(rol === 'inkomen' ? 1 : 0);
    }
  });

  it('V-I36: wie geen bijstand aanvroeg, krijgt geen auditregel van Inkomen', async () => {
    const wim = nieuweInwoner();
    const id = `wim-${randomUUID()}`;
    // Dezelfde herkomst als Nora; die zegt hier niets.
    /* eslint-disable no-restricted-syntax -- testgegevens als beheerrol; de poort Personenopslag is voor de API zelf */
    await sql`insert into persoon (id, bsn, bsn_herkomst, voornamen, achternaam, geboortedatum, gegevens_herkomst)
      select ${id}, ${wim.bsn}, bsn_herkomst, 'Wim', 'Synthetisch', '1980-01-01', gegevens_herkomst
      from persoon where id = ${persoon}`.execute(beheer);
    /* eslint-enable no-restricted-syntax */
    expect(await bekijken.bekijk(wim)).toEqual([]);
    const regels = await beheer.selectFrom('audit').select('objecttype').where('object_id', '=', id).execute();
    expect(regels.map((r) => r.objecttype)).toEqual(['raadplegingen']);
  });

  it('een ander, en dezelfde persoon in een andere gemeente, zien niets van deze aanvraag (security.md)', async () => {
    await schrijf('2027-02-10T09:00:00Z', {});
    const ander = nieuweInwoner();
    await vraagAan(ander);
    expect((await bekijken.bekijk(ander)).filter((r) => r.rol === 'inkomensconsulent')).toEqual([]);
    expect(await bekijken.bekijk({ ...nora, gemeente: gemeente('heuvelstad') })).toEqual([]);
  });
});
