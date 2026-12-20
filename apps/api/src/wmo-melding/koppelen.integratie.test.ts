import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { STANDAARDTEAM } from '../database/migraties/0004-team.js';
import { leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { GesimuleerdeBrp } from '../personen/adapters/gesimuleerde-brp.js';
import { type Bsn, parseBsn } from '../personen/domain/koppelen.js';
import { willekeurigTestnummer } from '../testhulp/bsn.testhulp.js';
import { MeldingOpslag } from './adapters/database/melding-opslag.js';
import { ZaakOpslag } from './adapters/database/zaak-opslag.js';
import { PersoonKoppelen } from './application/persoon-koppelen.js';
import { metNieuwePoging } from './application/zaakopslag.js';

// Koppelen tegen de echte database (R-006): één transactie, één persoon per BSN, ook bij gelijktijdige
// meldingen (RG2), en geen BSN in een foutmelding. Gereserveerde testnummers zonder persoon (B-031), want het BSN
// gaat door `parseBsn` en haalt dus de elfproef.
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
  voornamen: 'Noor',
  achternaam: 'Meijer',
  geslachtsnaam: 'Meijer',
  geslacht: 'vrouw' as const,
  geboortedatum: '1988-04-12',
  straat: 'Voorbeeldstraat',
  huisnummer: '12',
  huisnummerGetal: 12,
  postcode: '0000 ZZ',
  woonplaats: 'Vlietdorp',
};

/**
 * Een gereserveerd testnummer dat Vlietdorp nog niet als persoon kent. De reeks is klein (363 nummers), dus de test
 * vraagt het na en kiest zo nodig opnieuw: zo blijft hij herhaalbaar op een database die blijft staan (LES-0011).
 */
async function nieuwBsn(): Promise<Bsn> {
  for (let poging = 0; poging < 200; poging += 1) {
    const bsn = willekeurigTestnummer();
    const bekend = await databases
      .voor(vlietdorp)
      .selectFrom('persoon')
      .select('id')
      .where('bsn', '=', bsn)
      .executeTakeFirst();
    if (!bekend) return parseBsn(bsn);
  }
  throw new Error('Geen vrij testnummer meer in deze database; gooi het volume weg met pnpm infra:down');
}

async function nieuweMelding(): Promise<string> {
  const id = `M-test-${randomUUID()}`;
  await new MeldingOpslag(databases).opslaan(vlietdorp, {
    id,
    meldingsdatum: '2026-10-20',
    toegewezenAan: null,
    team: STANDAARDTEAM,
  });
  return id;
}

describe('koppelen in de database (R-006)', () => {
  it('een nieuw BSN: persoon, betrokkenheid en drie auditregels in één transactie, zonder BSN in de audit', async () => {
    const bsn = await nieuwBsn();
    const koppelen = new PersoonKoppelen(new GesimuleerdeBrp({ vlietdorp: { [bsn]: brpPersoon } }), randomUUID);
    const melding = await nieuweMelding();

    const { persoon } = await new ZaakOpslag(databases).binnen(vlietdorp, (o) =>
      koppelen.koppel(vlietdorp, o, melding, 'cliënt', { soort: 'bsn', bsn, herkomst: 'digid' }),
    );

    const db = databases.voor(vlietdorp);
    expect(await db.selectFrom('persoon').select(['bsn', 'achternaam']).where('id', '=', persoon).execute()).toEqual([
      { bsn, achternaam: 'Meijer' },
    ]);
    expect(
      await db
        .selectFrom('betrokkenheid')
        .select(['persoon', 'rol', 'koppelgrond'])
        .where('melding', '=', melding)
        .execute(),
    ).toEqual([{ persoon, rol: 'cliënt', koppelgrond: 'geen bestaande persoon met dit BSN' }]);
    const audit = await db.selectFrom('audit').selectAll().where('object_id', '=', persoon).execute();
    expect(audit.map((r) => r.handeling).sort()).toEqual(['koppelen', 'persoon aanmaken', 'raadplegen']);
    expect(audit.every((r) => r.actortype === 'systeem' && r.doel === 'persoon koppelen')).toBe(true);
    expect(JSON.stringify(audit)).not.toContain(bsn);
  });

  it('twee meldingen tegelijk met hetzelfde nieuwe BSN: daarna precies één persoon (RG2)', async () => {
    const bsn = await nieuwBsn();
    const koppelen = new PersoonKoppelen(new GesimuleerdeBrp({ vlietdorp: { [bsn]: brpPersoon } }), randomUUID);
    const opslag = new ZaakOpslag(databases);
    const meldingen = [await nieuweMelding(), await nieuweMelding()];

    const koppelingen = await Promise.all(
      meldingen.map((melding) =>
        metNieuwePoging(opslag, vlietdorp, (o) =>
          koppelen.koppel(vlietdorp, o, melding, 'cliënt', { soort: 'bsn', bsn, herkomst: 'digid' }),
        ),
      ),
    );

    const personen = await databases
      .voor(vlietdorp)
      .selectFrom('persoon')
      .select('id')
      .where('bsn', '=', bsn)
      .execute();
    expect(personen).toHaveLength(1);
    expect(koppelingen.map((k) => k.persoon)).toEqual([personen[0]?.id, personen[0]?.id]);
  });

  it('een mogelijke dubbele persoon is een taak bij de zaak, zonder iets van persoon of kandidaat (besluit 4)', async () => {
    const koppelen = new PersoonKoppelen(new GesimuleerdeBrp({ vlietdorp: {} }), randomUUID);
    const opslag = new ZaakOpslag(databases);
    // Een eigen achternaam, zodat personen uit andere tests niet meetellen (LES-0011).
    const gegevens = {
      achternaam: `Dubbel-${randomUUID()}`,
      voornamen: 'Sam',
      geboortedatum: '1985-02-14',
      postcode: '0000 ZZ',
      huisnummer: '7',
    };
    const eerste = await nieuweMelding();
    const tweede = await nieuweMelding();
    const { persoon: kandidaat } = await opslag.binnen(vlietdorp, (o) =>
      koppelen.koppel(vlietdorp, o, eerste, 'cliënt', { soort: 'zonder bsn', gegevens }),
    );
    const { persoon } = await opslag.binnen(vlietdorp, (o) =>
      koppelen.koppel(vlietdorp, o, tweede, 'cliënt', { soort: 'zonder bsn', gegevens }),
    );

    const { taken } = await new MeldingOpslag(databases).inhoud(vlietdorp, tweede);
    expect(taken).toEqual([
      {
        id: expect.any(String) as string,
        soort: 'mogelijke dubbele persoon',
        correctieverzoek: null,
        retourbericht: null,
        afgehandeld: null,
      },
    ]);
    const tekst = JSON.stringify(taken);
    expect(tekst).not.toContain(persoon);
    expect(tekst).not.toContain(kandidaat);
    expect(tekst).not.toContain(gegevens.achternaam);
    expect((await new MeldingOpslag(databases).inhoud(vlietdorp, eerste)).taken).toEqual([]);
  });

  it('een databasefout noemt het BSN niet', async () => {
    const bsn = willekeurigTestnummer();
    const fout = await new ZaakOpslag(databases)
      .binnen(vlietdorp, async (o) => {
        await o.personen.voegHerkomstToe('H-' + randomUUID(), 'brp');
        // Geen bestaande herkomst: de database weigert, met de rij in het detail.
        await o.personen.voegToe({
          id: randomUUID(),
          bsn: parseBsn(bsn),
          bsnHerkomst: 'bestaat-niet',
          voornamen: 'Sam',
          achternaam: 'Jansen',
          geboortedatum: '1985-02-14',
          straat: null,
          huisnummer: '7',
          postcode: '0000 ZZ',
          woonplaats: null,
          gegevensHerkomst: 'bestaat-niet',
        });
      })
      .catch((e: unknown) => e);

    expect(fout).toBeInstanceOf(Error);
    expect(JSON.stringify(fout) + String(fout) + ((fout as Error).stack ?? '')).not.toContain(bsn);
  });
});
