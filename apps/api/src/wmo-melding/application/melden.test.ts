import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { GesimuleerdeBrp } from '../../personen/adapters/gesimuleerde-brp.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { kalenderdatum } from '../domain/kalenderdatum.js';
import { EIGEN_ZAAK_VELDEN, type EigenZaak, EigenZaakInzien, type PortaalLezer } from './eigen-zaak-inzien.js';
import { GeheugenZaakopslag, volgnummers } from './geheugen-zaakopslag.testhulp.js';
import { GeenInwoner, type Inwoner, MeldingIndienen, NamensZichzelf } from './melding-indienen.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import { PersoonKoppelen } from './persoon-koppelen.js';
import type { Betrokkenheidsrol, NieuwePersoon } from './zaakopslag.js';

// Golden cases GC-023, GC-024 en GC-026: melden in het portaal (R-007). [Q] V11: `BSN-A` en `BSN-B`
// zijn synthetische nummers die de elfproef niet halen [A].
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const BSN = { 'BSN-A': parseBsn('111111111'), 'BSN-B': parseBsn('222222222') } as const;
const testklok = kalenderdatum('2026-10-20');

const persoon = (
  id: string,
  bsn: (typeof BSN)[keyof typeof BSN],
  herkomst: string,
  naam: [string, string],
): NieuwePersoon => ({
  id,
  bsn,
  bsnHerkomst: herkomst,
  voornamen: naam[0],
  achternaam: naam[1],
  geboortedatum: '1985-02-14',
  straat: 'Voorbeeldstraat',
  huisnummer: '7',
  postcode: '0000 ZZ',
  woonplaats: 'Vlietdorp',
  gegevensHerkomst: 'BRP-0',
});

const inwoner = (bsn: (typeof BSN)[keyof typeof BSN], rollen = ['inwoner']): Inwoner => ({
  id: 'u-inwoner',
  gemeente: vlietdorp,
  rollen,
  bsn,
});

function opzet(personen: NieuwePersoon[], ids: string[]) {
  const opslag = new GeheugenZaakopslag();
  opslag.personen = [...personen];
  const volgende = volgnummers(...ids);
  const melden = new MeldingIndienen(
    opslag,
    new PersoonKoppelen(new GesimuleerdeBrp({}), volgende),
    volgende,
    () => testklok,
    'standaard',
  );
  return { opslag, melden };
}

let log: string[] = [];
beforeEach(() => {
  log = [];
  for (const methode of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, methode).mockImplementation((...args: unknown[]) => void log.push(args.map(String).join(' ')));
  }
});
afterEach(() => vi.restoreAllMocks());

const meldingIndienen = (opslag: GeheugenZaakopslag) =>
  opslag.audit.filter((a) => a.regel.handeling === 'melding indienen');

describe('melden in het portaal (golden cases GC-023, GC-024 en GC-026)', () => {
  it('GC-023: een inwoner meldt voor zichzelf: M-1 met één betrokkenheid als cliënt', async () => {
    const p1 = persoon('P-1', BSN['BSN-A'], 'DIGID-1', ['Sam', 'Jansen']);
    const { opslag, melden } = opzet([p1], ['M-1', 'DIGID-2']);

    const ingediend = await melden.indienen(inwoner(BSN['BSN-A']), {
      melding: { voor: 'zichzelf' },
      hulpvraag: 'Synthetische hulpvraag: hulp bij het huishouden',
    });

    expect(ingediend).toEqual({ id: 'M-1', domein: 'wmo', status: 'nieuw', meldingsdatum: '2026-10-20' });
    expect(opslag.meldingen).toEqual([
      {
        id: 'M-1',
        meldingsdatum: '2026-10-20',
        team: 'standaard',
        hulpvraag: 'Synthetische hulpvraag: hulp bij het huishouden',
        status: 'nieuw',
      },
    ]);
    expect(opslag.betrokkenheden.map((b) => [b.melding, b.persoon, b.rol])).toEqual([['M-1', 'P-1', 'cliënt']]);
    expect(opslag.betrokkenheden.map((b) => b.rol)).not.toContain('melder namens');
    expect(opslag.personen).toEqual([p1]);
    expect(meldingIndienen(opslag)).toEqual([
      {
        gemeente: 'vlietdorp',
        regel: {
          actor: 'P-1',
          actortype: 'persoon',
          handeling: 'melding indienen',
          objecttype: 'melding',
          objectId: 'M-1',
          doel: 'melden',
        },
      },
    ]);
    expect(opslag.auditAlsTekst() + log.join('\n')).not.toContain(BSN['BSN-A']);
  });

  it('GC-024: een inwoner meldt namens een ander: melder namens en cliënt, niemand erbij', async () => {
    const noor = persoon('P-1', BSN['BSN-A'], 'DIGID-1', ['Noor', 'Meijer']);
    const sam = persoon('P-2', BSN['BSN-B'], 'BRP-1', ['Sam', 'Jansen']);
    const { opslag, melden } = opzet([noor, sam], ['M-1', 'DIGID-2', 'INVOER-1']);

    const ingediend = await melden.indienen(inwoner(BSN['BSN-A']), {
      melding: { voor: 'ander', cliënt: { bsn: BSN['BSN-B'] } },
      hulpvraag: 'Synthetische hulpvraag over Sam',
    });

    expect(ingediend).toEqual({ id: 'M-1', domein: 'wmo', status: 'nieuw', meldingsdatum: '2026-10-20' });
    expect(opslag.betrokkenheden.map((b) => [b.persoon, b.rol])).toEqual([
      ['P-1', 'melder namens'],
      ['P-2', 'cliënt'],
    ]);
    expect(opslag.betrokkenheden.filter((b) => b.persoon === 'P-1').map((b) => b.rol)).not.toContain('cliënt');
    expect(opslag.personen).toEqual([noor, sam]);
    expect(opslag.meldingen[0]?.hulpvraag).toBe('Synthetische hulpvraag over Sam');
    expect(meldingIndienen(opslag)).toEqual([
      {
        gemeente: 'vlietdorp',
        regel: {
          actor: 'P-1',
          actortype: 'persoon',
          handeling: 'melding indienen',
          objecttype: 'melding',
          objectId: 'M-1',
          doel: 'melden',
        },
      },
    ]);
    const tekst = opslag.auditAlsTekst() + log.join('\n');
    expect(tekst).not.toContain(BSN['BSN-A']);
    expect(tekst).not.toContain(BSN['BSN-B']);
  });

  it('namens een ander zonder BSN: de cliënt komt uit de invoer, met een taak bij een mogelijke dubbel', async () => {
    const noor = persoon('P-1', BSN['BSN-A'], 'DIGID-1', ['Noor', 'Meijer']);
    const sam = persoon('P-2', BSN['BSN-B'], 'BRP-1', ['Sam', 'Jansen']);
    const { opslag, melden } = opzet([noor, sam], ['M-1', 'DIGID-2', 'P-3', 'INVOER-1', 'TAAK-1']);

    await melden.indienen(inwoner(BSN['BSN-A']), {
      melding: {
        voor: 'ander',
        cliënt: {
          gegevens: {
            achternaam: 'Jansen',
            voornamen: 'Sam',
            geboortedatum: '1985-02-14',
            postcode: '0000 YY',
            huisnummer: '19',
          },
        },
      },
      hulpvraag: 'Synthetisch',
    });

    expect(opslag.betrokkenheden.map((b) => [b.persoon, b.rol, b.koppelgrond])).toEqual([
      ['P-1', 'melder namens', 'gelijk BSN'],
      ['P-3', 'cliënt', 'zonder BSN'],
    ]);
    expect(opslag.taken.map((t) => [t.persoon, t.kandidaat])).toEqual([['P-3', 'P-2']]);
  });

  it('namens een ander met het eigen BSN: geweigerd, niets geschreven (RG12)', async () => {
    const { opslag, melden } = opzet([persoon('P-1', BSN['BSN-A'], 'DIGID-1', ['Noor', 'Meijer'])], ['M-1']);

    await expect(
      melden.indienen(inwoner(BSN['BSN-A']), {
        melding: { voor: 'ander', cliënt: { bsn: BSN['BSN-A'] } },
        hulpvraag: 'x',
      }),
    ).rejects.toBeInstanceOf(NamensZichzelf);
    expect(opslag.meldingen).toEqual([]);
    expect(opslag.audit).toEqual([]);
  });

  it('zonder de rol inwoner: geweigerd, niets geschreven', async () => {
    const { opslag, melden } = opzet([], ['M-1']);

    await expect(
      melden.indienen(inwoner(BSN['BSN-A'], ['consulent']), { melding: { voor: 'zichzelf' }, hulpvraag: 'x' }),
    ).rejects.toBeInstanceOf(GeenInwoner);
    expect(opslag.meldingen).toEqual([]);
  });

  it('mislukt het koppelen, dan blijft er geen melding zonder cliënt staan (één transactie)', async () => {
    const { opslag, melden } = opzet([], ['M-1', 'P-1', 'DIGID-1', 'BRP-1']);

    // De BRP kent het BSN uit DigiD niet: een fout, en alles wordt teruggedraaid.
    await expect(
      melden.indienen(inwoner(BSN['BSN-A']), { melding: { voor: 'zichzelf' }, hulpvraag: 'x' }),
    ).rejects.toThrow();
    expect(opslag.meldingen).toEqual([]);
    expect(opslag.audit).toEqual([]);
  });
});

function portaal(rollen: Record<string, Betrokkenheidsrol[]>, personen: Record<string, string>) {
  const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  const m1: EigenZaak = {
    id: 'M-1',
    meldingsdatum: '2026-10-20',
    status: 'in behandeling',
    hulpvraag: 'Synthetische hulpvraag over Sam',
    verslagen: ['VERSLAG-1: synthetisch verslag'],
  };
  const lezer: PortaalLezer = {
    persoonMetBsn: async (_g, bsn) => personen[bsn],
    rollenBij: async (_g, melding, persoon) => (melding === 'M-1' ? (rollen[persoon] ?? []) : []),
    zaak: async (_g, melding) => (melding === 'M-1' ? m1 : undefined),
  };
  const schrijver = {
    schrijf: async (gemeente: GemeenteId, regel: AuditRegel) => void audit.push({ gemeente, regel }),
  };
  return { audit, inzien: new EigenZaakInzien(lezer, schrijver) };
}

describe('de eigen zaak in het portaal (golden case GC-026)', () => {
  const betrokken = { 'P-1': ['melder namens'], 'P-2': ['cliënt'] } satisfies Record<string, Betrokkenheidsrol[]>;
  const bsns = { [BSN['BSN-A']]: 'P-1', [BSN['BSN-B']]: 'P-2' };

  it('GC-026: de melder namens mag de inhoud en het verslag niet inzien: 404 en een auditregel', async () => {
    const { inzien, audit } = portaal(betrokken, bsns);

    const fout = await inzien.inzien(inwoner(BSN['BSN-A']), 'M-1').catch((e: unknown) => e);

    expect(fout).toBeInstanceOf(MeldingNietGevonden);
    const tekst = JSON.stringify(fout) + String(fout);
    for (const gegeven of ['hulpvraag', 'VERSLAG-1', 'Sam', 'P-2']) expect(tekst).not.toContain(gegeven);
    expect(audit).toEqual([
      {
        gemeente: 'vlietdorp',
        regel: {
          actor: 'P-1',
          actortype: 'persoon',
          handeling: 'raadplegen geweigerd',
          objecttype: 'melding',
          objectId: 'M-1',
          doel: 'eigen zaak volgen',
        },
      },
    ]);
    expect(JSON.stringify(audit)).not.toContain(BSN['BSN-A']);
  });

  it('de cliënt ziet de eigen melding met het verslag, met alleen de vaste velden', async () => {
    const { inzien, audit } = portaal(betrokken, bsns);

    const zaak = await inzien.inzien(inwoner(BSN['BSN-B']), 'M-1');

    expect(Object.keys(zaak).sort()).toEqual([...EIGEN_ZAAK_VELDEN].sort());
    expect(zaak.verslagen).toEqual(['VERSLAG-1: synthetisch verslag']);
    expect(audit.map((a) => [a.regel.actor, a.regel.handeling, a.regel.doel])).toEqual([
      ['P-2', 'raadplegen', 'eigen zaak volgen'],
    ]);
  });

  it('een inwoner zonder persoon in de gemeente: 404 en een auditregel', async () => {
    const { inzien, audit } = portaal(betrokken, {});

    await expect(inzien.inzien(inwoner(BSN['BSN-A']), 'M-1')).rejects.toBeInstanceOf(MeldingNietGevonden);
    expect(audit.map((a) => [a.regel.actor, a.regel.handeling])).toEqual([['u-inwoner', 'raadplegen geweigerd']]);
  });

  it('een melding die niet bestaat: hetzelfde antwoord', async () => {
    const { inzien } = portaal(betrokken, bsns);

    await expect(inzien.inzien(inwoner(BSN['BSN-B']), 'M-9')).rejects.toBeInstanceOf(MeldingNietGevonden);
  });
});
