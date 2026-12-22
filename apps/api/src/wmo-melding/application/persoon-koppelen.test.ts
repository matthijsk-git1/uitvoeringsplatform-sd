import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { GesimuleerdeBrp } from '../../personen/adapters/gesimuleerde-brp.js';
import type { BrpPersoon } from '../../personen/application/brp.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { GeheugenZaakopslag, volgnummers } from './geheugen-zaakopslag.testhulp.js';
import { DoelNietToegestaan, type eisDoel } from '../../autorisatie/domain/rol-doel.js';
import { PersoonKoppelen, type Ontvangen } from './persoon-koppelen.js';
import { BsnNietBevestigd, SYSTEEMACTOR } from '../../personen/application/koppel-op-bsn.js';
import type { NieuwePersoon } from '../../personen/application/personenopslag.js';
import {
  KEES_GEGEVENS,
  MARIEKE_GEGEVENS,
  NAAMGENOOT_GEGEVENS,
  PAULA_GEGEVENS,
  TESTBSN_A,
  TESTBSN_B,
  TESTBSN_NAAMGENOOT,
  TESTBSN_PAULA,
} from '../../testhulp/bsn.testhulp.js';

// Golden cases GC-019 t/m GC-022: koppelen door de systeemactor (R-006). De personen komen uit de testset van RvIG
// (`personen/adapters/testinwoners.ts`): Kees de Hoop met `BSN-A` en Marieke Zaal met `BSN-B`, en voor GC-021 en
// GC-022 Paula Prins met haar naamgenoot.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const BSN = { 'BSN-A': parseBsn(TESTBSN_A), 'BSN-B': parseBsn(TESTBSN_B) } as const;
// GC-021 en GC-022: P-1 is Paula Prins (`BSN-A` in die cases), `BSN-B` is het BSN van haar naamgenoot.
const PAULA = { 'BSN-A': parseBsn(TESTBSN_PAULA), 'BSN-B': parseBsn(TESTBSN_NAAMGENOOT) } as const;

/** Wat van de BRP bij een persoon wordt bewaard: de naam, de geboortedatum en het adres zoals getoond (R-006). */
const bewaard = (p: BrpPersoon) => ({
  voornamen: p.voornamen,
  achternaam: p.achternaam,
  geboortedatum: p.geboortedatum,
  straat: p.straat,
  huisnummer: p.huisnummer,
  postcode: p.postcode,
  woonplaats: p.woonplaats,
});

const keesDeHoop = (bsn: (typeof BSN)[keyof typeof BSN] | null, adres: Partial<NieuwePersoon> = {}): NieuwePersoon => ({
  id: 'P-1',
  bsn,
  bsnHerkomst: bsn === null ? null : 'BRP-0',
  ...bewaard(KEES_GEGEVENS),
  gegevensHerkomst: 'BRP-0',
  ...adres,
});

const paulaPrins = (adres: Partial<NieuwePersoon> = {}): NieuwePersoon => ({
  id: 'P-1',
  bsn: PAULA['BSN-A'],
  bsnHerkomst: 'BRP-0',
  ...bewaard(PAULA_GEGEVENS),
  gegevensHerkomst: 'BRP-0',
  ...adres,
});

function opzet(brp: Record<string, BrpPersoon>, ids: string[], personen: NieuwePersoon[]) {
  const opslag = new GeheugenZaakopslag();
  opslag.personen = [...personen];
  const koppelen = new PersoonKoppelen(new GesimuleerdeBrp({ vlietdorp: brp }), volgnummers(...ids));
  const koppel = (ontvangen: Ontvangen) =>
    opslag.binnen(vlietdorp, (o) => koppelen.koppel(vlietdorp, o, 'M-1', 'cliënt', ontvangen));
  return { opslag, koppel };
}

// Het BSN mag niet in een applicatielog: alle uitvoer naar de console wordt opgevangen en nagekeken.
let log: string[] = [];
beforeEach(() => {
  log = [];
  for (const methode of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, methode).mockImplementation((...args: unknown[]) => void log.push(args.map(String).join(' ')));
  }
});
afterEach(() => vi.restoreAllMocks());

function zonderBsn(opslag: GeheugenZaakopslag, ...nummers: string[]) {
  for (const nummer of nummers) {
    expect(opslag.auditAlsTekst()).not.toContain(nummer);
    expect(log.join('\n')).not.toContain(nummer);
  }
}

const handelingen = (opslag: GeheugenZaakopslag) => opslag.audit.map((a) => a.regel.handeling);

describe('koppelen door de systeemactor (golden cases GC-019 t/m GC-022)', () => {
  it('GC-019: bekend BSN: gekoppeld aan de bestaande persoon, zonder nieuwe persoon', async () => {
    const p1 = keesDeHoop(BSN['BSN-A']);
    const { opslag, koppel } = opzet({}, ['DIGID-1'], [p1]);

    expect(await koppel({ soort: 'bsn', bsn: BSN['BSN-A'], herkomst: 'digid' })).toEqual({
      persoon: 'P-1',
      nieuw: false,
    });

    expect(opslag.betrokkenheden).toEqual([
      { melding: 'M-1', persoon: 'P-1', rol: 'cliënt', koppelgrond: 'gelijk BSN', koppelherkomst: 'DIGID-1' },
    ]);
    expect(opslag.herkomsten.get('DIGID-1')).toBe('digid');
    expect(opslag.personen).toEqual([p1]);
    expect(opslag.audit).toEqual([
      {
        gemeente: 'vlietdorp',
        regel: {
          actor: 'koppelen',
          actortype: 'systeem',
          handeling: 'koppelen',
          objecttype: 'persoon',
          objectId: 'P-1',
          doel: 'persoon koppelen',
        },
      },
    ]);
    expect(handelingen(opslag)).not.toContain('persoon aanmaken');
    zonderBsn(opslag, BSN['BSN-A']);
  });

  it('GC-020: onbekend BSN: een nieuwe persoon met gegevens uit de BRP, drie auditregels', async () => {
    const marieke: BrpPersoon = MARIEKE_GEGEVENS;
    expect(marieke.geboortedatum).toBe('1962-05-20');
    const { opslag, koppel } = opzet(
      { [BSN['BSN-B']]: marieke },
      ['P-2', 'DIGID-1', 'BRP-1'],
      [keesDeHoop(BSN['BSN-A'])],
    );

    expect(await koppel({ soort: 'bsn', bsn: BSN['BSN-B'], herkomst: 'digid' })).toEqual({
      persoon: 'P-2',
      nieuw: true,
    });

    expect(opslag.personen).toHaveLength(2);
    expect(opslag.personen[1]).toEqual({
      id: 'P-2',
      bsn: BSN['BSN-B'],
      bsnHerkomst: 'DIGID-1',
      ...bewaard(marieke),
      gegevensHerkomst: 'BRP-1',
    });
    expect(opslag.herkomsten).toEqual(
      new Map([
        ['DIGID-1', 'digid'],
        ['BRP-1', 'brp'],
      ]),
    );
    expect(opslag.betrokkenheden).toEqual([
      {
        melding: 'M-1',
        persoon: 'P-2',
        rol: 'cliënt',
        koppelgrond: 'geen bestaande persoon met dit BSN',
        koppelherkomst: 'DIGID-1',
      },
    ]);
    expect(opslag.personen[0]).toEqual(keesDeHoop(BSN['BSN-A']));
    for (const { regel } of opslag.audit) {
      expect(regel).toMatchObject({
        actortype: 'systeem',
        objecttype: 'persoon',
        objectId: 'P-2',
        doel: 'persoon koppelen',
      });
    }
    expect(handelingen(opslag).sort()).toEqual(['koppelen', 'persoon aanmaken', 'raadplegen'].sort());
    zonderBsn(opslag, BSN['BSN-A'], BSN['BSN-B']);
  });

  it('GC-021: zonder BSN: een nieuwe persoon uit de invoer en een taak voor een mogelijke dubbel', async () => {
    // De invoer: de naam en geboortedatum van Paula Prins, met de postcode en het huisnummer van haar naamgenoot.
    const p1 = paulaPrins({ straat: null, woonplaats: null });
    expect(p1.geboortedatum).toBe('1962-05-28');
    const invoer = {
      achternaam: PAULA_GEGEVENS.achternaam,
      voornamen: PAULA_GEGEVENS.voornamen,
      geboortedatum: PAULA_GEGEVENS.geboortedatum,
      postcode: NAAMGENOOT_GEGEVENS.postcode,
      huisnummer: NAAMGENOOT_GEGEVENS.huisnummer,
    };
    const { opslag, koppel } = opzet({}, ['P-2', 'INVOER-1', 'TAAK-1'], [p1]);

    await koppel({ soort: 'zonder bsn', gegevens: invoer });

    expect(opslag.personen[1]).toEqual({
      id: 'P-2',
      bsn: null,
      bsnHerkomst: null,
      voornamen: invoer.voornamen,
      achternaam: invoer.achternaam,
      geboortedatum: invoer.geboortedatum,
      straat: null,
      huisnummer: invoer.huisnummer,
      postcode: invoer.postcode,
      woonplaats: null,
      gegevensHerkomst: 'INVOER-1',
    });
    expect(opslag.herkomsten).toEqual(new Map([['INVOER-1', 'invoer']]));
    expect(opslag.betrokkenheden).toEqual([
      { melding: 'M-1', persoon: 'P-2', rol: 'cliënt', koppelgrond: 'zonder BSN', koppelherkomst: 'INVOER-1' },
    ]);
    expect(opslag.betrokkenheden.map((b) => b.persoon)).not.toContain('P-1');
    expect(opslag.personen[0]).toEqual(p1);
    // Het andere adres houdt de taak niet tegen (Q5).
    expect(opslag.taken).toEqual([
      { id: 'TAAK-1', soort: 'mogelijke dubbele persoon', melding: 'M-1', persoon: 'P-2', kandidaat: 'P-1' },
    ]);
    for (const { regel } of opslag.audit) {
      expect(regel).toMatchObject({
        actortype: 'systeem',
        objecttype: 'persoon',
        objectId: 'P-2',
        doel: 'persoon koppelen',
      });
    }
    expect(handelingen(opslag).sort()).toEqual(['koppelen', 'persoon aanmaken']);
    zonderBsn(opslag, PAULA['BSN-A']);
  });

  it('GC-022: gelijke naam en geboortedatum met een ander BSN: twee personen, geen taak', async () => {
    const naamgenoot: BrpPersoon = NAAMGENOOT_GEGEVENS;
    const p1 = paulaPrins();
    expect(p1.geboortedatum).toBe('1962-05-28');
    // Dezelfde voornaam, geslachtsnaam en geboortedatum, een ander BSN en een ander adres.
    expect([naamgenoot.voornamen, naamgenoot.achternaam, naamgenoot.geboortedatum]).toEqual([
      p1.voornamen,
      p1.achternaam,
      p1.geboortedatum,
    ]);
    const { opslag, koppel } = opzet({ [PAULA['BSN-B']]: naamgenoot }, ['P-2', 'DIGID-1', 'BRP-1'], [p1]);

    await koppel({ soort: 'bsn', bsn: PAULA['BSN-B'], herkomst: 'digid' });

    expect(opslag.personen).toEqual([
      p1,
      { id: 'P-2', bsn: PAULA['BSN-B'], bsnHerkomst: 'DIGID-1', ...bewaard(naamgenoot), gegevensHerkomst: 'BRP-1' },
    ]);
    expect(opslag.betrokkenheden).toEqual([
      {
        melding: 'M-1',
        persoon: 'P-2',
        rol: 'cliënt',
        koppelgrond: 'geen bestaande persoon met dit BSN',
        koppelherkomst: 'DIGID-1',
      },
    ]);
    expect(opslag.taken).toEqual([]);
    for (const { regel } of opslag.audit) {
      expect(regel).toMatchObject({
        actortype: 'systeem',
        objecttype: 'persoon',
        objectId: 'P-2',
        doel: 'persoon koppelen',
      });
    }
    expect(handelingen(opslag).sort()).toEqual(['koppelen', 'persoon aanmaken', 'raadplegen'].sort());
    zonderBsn(opslag, PAULA['BSN-A'], PAULA['BSN-B']);
  });

  it('een opgegeven BSN dat de BRP niet kent: niet gekoppeld, niets geschreven (RG10)', async () => {
    const { opslag, koppel } = opzet({}, ['P-2', 'INVOER-1', 'BRP-1'], []);

    await expect(koppel({ soort: 'bsn', bsn: BSN['BSN-B'], herkomst: 'invoer' })).rejects.toBeInstanceOf(
      BsnNietBevestigd,
    );
    expect(opslag.personen).toEqual([]);
    expect(opslag.betrokkenheden).toEqual([]);
    expect(opslag.audit).toEqual([]);
  });

  it('een opgegeven BSN dat de BRP bevestigt: de BRP is de herkomst van het BSN', async () => {
    const { opslag, koppel } = opzet({ [BSN['BSN-B']]: MARIEKE_GEGEVENS }, ['P-2', 'INVOER-1', 'BRP-1'], []);

    await koppel({ soort: 'bsn', bsn: BSN['BSN-B'], herkomst: 'invoer' });

    expect(opslag.personen[0]).toMatchObject({ bsnHerkomst: 'BRP-1', gegevensHerkomst: 'BRP-1' });
    expect(opslag.betrokkenheden[0]).toMatchObject({ koppelherkomst: 'INVOER-1' });
  });
});

describe('de systeemactor koppelen eist zijn doel (R-005)', () => {
  it('bij het opstarten: persoon koppelen, voor de vaste actor; gooit de eis, dan start hij niet', () => {
    const gevraagd: Parameters<typeof eisDoel>[] = [];
    new PersoonKoppelen(new GesimuleerdeBrp({}), volgnummers('P-9'), (actor, doel) => {
      gevraagd.push([actor, doel]);
      return 'systeem';
    });
    expect(gevraagd).toEqual([[SYSTEEMACTOR, 'persoon koppelen']]);

    const weiger = () => {
      throw new DoelNietToegestaan(SYSTEEMACTOR, 'persoon koppelen');
    };
    expect(() => new PersoonKoppelen(new GesimuleerdeBrp({}), volgnummers('P-9'), weiger)).toThrow(DoelNietToegestaan);
  });
});
