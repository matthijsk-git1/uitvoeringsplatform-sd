import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { GesimuleerdeBrp } from '../../personen/adapters/gesimuleerde-brp.js';
import type { BrpPersoon } from '../../personen/application/brp.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { GeheugenZaakopslag, volgnummers } from './geheugen-zaakopslag.testhulp.js';
import { DoelNietToegestaan, type eisDoel } from '../domain/rol-doel.js';
import { BsnNietBevestigd, PersoonKoppelen, SYSTEEMACTOR, type Ontvangen } from './persoon-koppelen.js';
import type { NieuwePersoon } from '../../personen/application/personenopslag.js';
import { TESTBSN_A, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';

// Golden cases GC-019 t/m GC-022: koppelen door de systeemactor (R-006). [Q] V11: `BSN-A` en
// `BSN-B` zijn synthetische nummers die de elfproef niet halen [A], tot stap B2 van
// docs/ontwerp/plan-testgegevens-brp-v.md.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const BSN = { 'BSN-A': parseBsn(TESTBSN_A), 'BSN-B': parseBsn(TESTBSN_B) } as const;

const samJansen = (bsn: (typeof BSN)[keyof typeof BSN] | null, adres: Partial<NieuwePersoon> = {}): NieuwePersoon => ({
  id: 'P-1',
  bsn,
  bsnHerkomst: bsn === null ? null : 'BRP-0',
  voornamen: 'Sam',
  achternaam: 'Jansen',
  geboortedatum: '1985-02-14',
  straat: 'Voorbeeldstraat',
  huisnummer: '7',
  postcode: '0000 ZZ',
  woonplaats: 'Vlietdorp',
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

function zonderBsn(opslag: GeheugenZaakopslag, ...namen: (keyof typeof BSN)[]) {
  for (const naam of namen) {
    expect(opslag.auditAlsTekst()).not.toContain(BSN[naam]);
    expect(log.join('\n')).not.toContain(BSN[naam]);
  }
}

const handelingen = (opslag: GeheugenZaakopslag) => opslag.audit.map((a) => a.regel.handeling);

describe('koppelen door de systeemactor (golden cases GC-019 t/m GC-022)', () => {
  it('GC-019: bekend BSN: gekoppeld aan de bestaande persoon, zonder nieuwe persoon', async () => {
    const p1 = samJansen(BSN['BSN-A']);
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
    zonderBsn(opslag, 'BSN-A');
  });

  it('GC-020: onbekend BSN: een nieuwe persoon met gegevens uit de BRP, drie auditregels', async () => {
    const noor: BrpPersoon = {
      voornamen: 'Noor',
      achternaam: 'Meijer',
      geboortedatum: '1988-04-12',
      straat: 'Voorbeeldstraat',
      huisnummer: '12',
      postcode: '0000 ZZ',
      woonplaats: 'Vlietdorp',
    };
    const { opslag, koppel } = opzet({ [BSN['BSN-B']]: noor }, ['P-2', 'DIGID-1', 'BRP-1'], [samJansen(BSN['BSN-A'])]);

    expect(await koppel({ soort: 'bsn', bsn: BSN['BSN-B'], herkomst: 'digid' })).toEqual({
      persoon: 'P-2',
      nieuw: true,
    });

    expect(opslag.personen).toHaveLength(2);
    expect(opslag.personen[1]).toEqual({
      id: 'P-2',
      bsn: BSN['BSN-B'],
      bsnHerkomst: 'DIGID-1',
      ...noor,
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
    expect(opslag.personen[0]).toEqual(samJansen(BSN['BSN-A']));
    for (const { regel } of opslag.audit) {
      expect(regel).toMatchObject({
        actortype: 'systeem',
        objecttype: 'persoon',
        objectId: 'P-2',
        doel: 'persoon koppelen',
      });
    }
    expect(handelingen(opslag).sort()).toEqual(['koppelen', 'persoon aanmaken', 'raadplegen'].sort());
    zonderBsn(opslag, 'BSN-A', 'BSN-B');
  });

  it('GC-021: zonder BSN: een nieuwe persoon uit de invoer en een taak voor een mogelijke dubbel', async () => {
    const p1 = samJansen(BSN['BSN-A'], { straat: null, woonplaats: null });
    const { opslag, koppel } = opzet({}, ['P-2', 'INVOER-1', 'TAAK-1'], [p1]);

    await koppel({
      soort: 'zonder bsn',
      gegevens: {
        achternaam: 'Jansen',
        voornamen: 'Sam',
        geboortedatum: '1985-02-14',
        postcode: '0000 YY',
        huisnummer: '19',
      },
    });

    expect(opslag.personen[1]).toEqual({
      id: 'P-2',
      bsn: null,
      bsnHerkomst: null,
      voornamen: 'Sam',
      achternaam: 'Jansen',
      geboortedatum: '1985-02-14',
      straat: null,
      huisnummer: '19',
      postcode: '0000 YY',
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
    zonderBsn(opslag, 'BSN-A');
  });

  it('GC-022: gelijke naam en geboortedatum met een ander BSN: twee personen, geen taak', async () => {
    const sam2: BrpPersoon = {
      voornamen: 'Sam',
      achternaam: 'Jansen',
      geboortedatum: '1985-02-14',
      straat: 'Voorbeeldstraat',
      huisnummer: '19',
      postcode: '0000 YY',
      woonplaats: 'Vlietdorp',
    };
    const p1 = samJansen(BSN['BSN-A']);
    const { opslag, koppel } = opzet({ [BSN['BSN-B']]: sam2 }, ['P-2', 'DIGID-1', 'BRP-1'], [p1]);

    await koppel({ soort: 'bsn', bsn: BSN['BSN-B'], herkomst: 'digid' });

    expect(opslag.personen).toEqual([
      p1,
      { id: 'P-2', bsn: BSN['BSN-B'], bsnHerkomst: 'DIGID-1', ...sam2, gegevensHerkomst: 'BRP-1' },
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
    zonderBsn(opslag, 'BSN-A', 'BSN-B');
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
    const sam = samJansen(null);
    const { opslag, koppel } = opzet(
      { [BSN['BSN-B']]: { ...sam, straat: 'Voorbeeldstraat', woonplaats: 'Vlietdorp' } },
      ['P-2', 'INVOER-1', 'BRP-1'],
      [],
    );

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
