import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Audittrail } from '../audit/audittrail.js';
import { leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { GesimuleerdeBrp } from '../personen/adapters/gesimuleerde-brp.js';
import { parseBsn } from '../personen/domain/koppelen.js';
import { TESTBSN_ZONDER_PERSOON } from '../testhulp/bsn.testhulp.js';
import { PortaalOpslag } from './adapters/database/portaal-opslag.js';
import { EigenGegevensInzien } from './application/eigen-gegevens-inzien.js';
import { EigenZaakInzien } from './application/eigen-zaak-inzien.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';

// Een inwoner die nog geen persoon is in de gemeente, tegen de echte database als app-rol (ADR-0025, aanvulling
// 2026-11-12; migratie 0019). De auditregel noemt de inlog, met actortype `inlog`, en de check in de database neemt
// hem aan. Zonder Keycloak: geen gedeelde testinwoner is zeker nog geen persoon, want elke test die met Kees, Marieke of
// Anita meldt, maakt er een (LES-0011). Daarom het testnummer van een verzonnen inwoner die nooit meldt
// (`TESTBSN_ZONDER_PERSOON`: geen test maakt daar een persoon mee), en een eigen inlog-ID.
const configuratie = leesConfiguratie(process.env);
const vlietdorp: GemeenteId = parseGemeente(
  'vlietdorp',
  configuratie.gemeenten.map((g) => g.gemeente),
);

let databases: GemeenteDatabases;
beforeAll(() => {
  databases = new GemeenteDatabases(configuratie);
});
afterAll(async () => {
  await databases.onModuleDestroy();
});

const brpPersoon = {
  voornamen: 'Lotte',
  achternaam: 'de Vries',
  voorvoegsel: 'de',
  geslachtsnaam: 'Vries',
  geslacht: 'vrouw' as const,
  geboortedatum: '1990-06-01',
  straat: 'Voorbeeldstraat',
  huisnummer: '3',
  huisnummerGetal: 3,
  postcode: '0000 ZZ',
  woonplaats: 'Vlietdorp',
};

const auditVan = (actor: string) =>
  databases
    .voor(vlietdorp)
    .selectFrom('audit')
    .select(['actor', 'actortype', 'handeling', 'objecttype', 'object_id', 'doel'])
    .where('actor', '=', actor)
    .orderBy('id')
    .execute();

describe('actortype inlog in de database (ADR-0025, migratie 0019)', () => {
  it('eigen gegevens en een eigen zaak zonder persoon: auditregels met de inlog als actor en actortype inlog', async () => {
    const bsn = parseBsn(TESTBSN_ZONDER_PERSOON);
    const inwoner = { id: `u-test-${randomUUID()}`, gemeente: vlietdorp, rollen: ['inwoner'], bsn };
    const portaal = new PortaalOpslag(databases);
    const audit = new Audittrail(databases);
    const melding = `M-test-${randomUUID()}`;

    await new EigenGegevensInzien(new GesimuleerdeBrp({ vlietdorp: { [bsn]: brpPersoon } }), portaal, audit).inzien(
      inwoner,
    );
    await expect(
      new EigenZaakInzien(portaal, audit, () => kalenderdatum('2026-11-12')).inzien(inwoner, melding),
    ).rejects.toThrow();

    const regels = await auditVan(inwoner.id);
    expect(regels).toEqual([
      {
        actor: inwoner.id,
        actortype: 'inlog',
        handeling: 'raadplegen',
        // Het object is de inlog, niet een persoon (besluit van de eigenaar, 2026-11-13; ADR-0025).
        objecttype: 'inlog',
        object_id: inwoner.id,
        doel: 'melden',
      },
      {
        actor: inwoner.id,
        actortype: 'inlog',
        handeling: 'raadplegen geweigerd',
        objecttype: 'melding',
        object_id: melding,
        doel: 'eigen zaak volgen',
      },
    ]);
    expect(JSON.stringify(regels)).not.toContain(bsn);
  });
});
