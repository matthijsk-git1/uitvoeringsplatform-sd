import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { GesimuleerdeBrp } from '../../personen/adapters/gesimuleerde-brp.js';
import type { BrpPersoon } from '../../personen/application/brp.js';
import { type Bsn, parseBsn } from '../../personen/domain/koppelen.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bevestigOntvangst } from '../domain/ontvangstbevestiging.js';
import { EigenGegevensInzien, GeenGegevensInDeBrp } from './eigen-gegevens-inzien.js';
import {
  EIGEN_MELDING_VELDEN,
  EIGEN_ZAAK_VELDEN,
  EigenMeldingenBekijken,
  EigenZaakInzien,
  type OpgeslagenZaak,
  type PortaalLezer,
} from './eigen-zaak-inzien.js';
import { GeheugenZaakopslag, volgnummers } from './geheugen-zaakopslag.testhulp.js';
import { MeldingIndienen, NamensEenAnderUit, NamensZichzelf } from './melding-indienen.js';
import { GeenInwoner, type Inwoner } from '../../personen/application/inwoner.js';
import { InzendingAlOntvangen } from '../../inzending/inzending.js';
import { OngeldigEmailadres } from '../../kennisgeving/application/eerste-voorkeur.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import { PersoonKoppelen } from './persoon-koppelen.js';
import { BsnNietBevestigd } from '../../personen/application/koppel-op-bsn.js';
import type { NieuwePersoon } from '../../personen/application/personenopslag.js';
import type { Betrokkenheidsrol } from './zaakopslag.js';
import { KEES_GEGEVENS, MARIEKE_GEGEVENS, TESTBSN_A, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';

// Golden cases GC-023, GC-024 en GC-026: melden in het portaal (R-007). Hele personen uit de testset van RvIG: Kees de
// Hoop en Marieke Zaal, elk met het eigen BSN. Wie in een golden case `BSN-A` heeft, verschilt per case.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
/** GC-023 en de eigen gegevens: `BSN-A` is van Kees. */
const BSN = { 'BSN-A': parseBsn(TESTBSN_A), 'BSN-B': parseBsn(TESTBSN_B) } as const;
/** GC-024 en GC-026: Marieke meldt namens Kees; `BSN-A` is van Marieke, `BSN-B` van Kees. */
const NAMENS = { 'BSN-A': BSN['BSN-B'], 'BSN-B': BSN['BSN-A'] } as const;
const testklok = kalenderdatum('2026-10-20');
const testtijdstip = '2026-10-20T10:00:00.000Z';

const persoon = (id: string, bsn: Bsn, herkomst: string, gegevens: BrpPersoon): NieuwePersoon => ({
  id,
  bsn,
  bsnHerkomst: herkomst,
  ...gegevens,
  gegevensHerkomst: 'BRP-0',
});

const inwoner = (bsn: Bsn, rollen = ['inwoner']): Inwoner => ({
  id: 'u-inwoner',
  gemeente: vlietdorp,
  rollen,
  bsn,
});

function opzet(personen: NieuwePersoon[], ids: string[]) {
  const opslag = new GeheugenZaakopslag();
  opslag.personen = [...personen];
  const volgende = volgnummers(...ids);
  /** Wat na de transactie werd aangeroepen (verdelen, ADR-0027), met wat er toen al vastlag. */
  const naOntvangst: { gemeente: GemeenteId; melding: string; vastgelegd: boolean }[] = [];
  const melden = new MeldingIndienen(
    opslag,
    new PersoonKoppelen(new GesimuleerdeBrp({}), volgende),
    volgende,
    () => testtijdstip,
    async (gemeente, melding) =>
      void naOntvangst.push({ gemeente, melding, vastgelegd: opslag.meldingen.some((m) => m.id === melding) }),
  );
  return { opslag, melden, naOntvangst };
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
    const p1 = persoon('P-1', BSN['BSN-A'], 'DIGID-1', KEES_GEGEVENS);
    const { opslag, melden } = opzet([p1], ['M-1', 'DIGID-2']);

    const ingediend = await melden.indienen(inwoner(BSN['BSN-A']), {
      melding: { voor: 'zichzelf' },
      hulpvraag: 'Synthetische hulpvraag: hulp bij het huishouden',
    });

    expect(ingediend).toEqual({
      id: 'M-1',
      zaaknummer: '2027-000001',
      domein: 'wmo',
      status: 'nieuw',
      meldingsdatum: '2026-10-20',
      bevestiging: bevestigOntvangst(testklok),
    });
    expect(opslag.meldingen).toEqual([
      {
        id: 'M-1',
        meldingsdatum: '2026-10-20',
        ontvangenOp: testtijdstip,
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
    const marieke = persoon('P-1', NAMENS['BSN-A'], 'DIGID-1', MARIEKE_GEGEVENS);
    const kees = persoon('P-2', NAMENS['BSN-B'], 'BRP-1', KEES_GEGEVENS);
    const { opslag, melden } = opzet([marieke, kees], ['M-1', 'DIGID-2', 'INVOER-1']);

    const ingediend = await melden.indienen(inwoner(NAMENS['BSN-A']), {
      melding: { voor: 'ander', cliënt: { bsn: NAMENS['BSN-B'] } },
      hulpvraag: 'Synthetische hulpvraag over Kees',
    });

    expect(ingediend).toEqual({
      id: 'M-1',
      zaaknummer: '2027-000001',
      domein: 'wmo',
      status: 'nieuw',
      meldingsdatum: '2026-10-20',
      bevestiging: bevestigOntvangst(testklok),
    });
    expect(opslag.betrokkenheden.map((b) => [b.persoon, b.rol])).toEqual([
      ['P-1', 'melder namens'],
      ['P-2', 'cliënt'],
    ]);
    expect(opslag.betrokkenheden.filter((b) => b.persoon === 'P-1').map((b) => b.rol)).not.toContain('cliënt');
    expect(opslag.personen).toEqual([marieke, kees]);
    expect(opslag.meldingen[0]?.hulpvraag).toBe('Synthetische hulpvraag over Kees');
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
    expect(tekst).not.toContain(NAMENS['BSN-A']);
    expect(tekst).not.toContain(NAMENS['BSN-B']);
  });

  it('namens een ander zonder BSN: de cliënt komt uit de invoer, met een taak bij een mogelijke dubbel', async () => {
    const marieke = persoon('P-1', NAMENS['BSN-A'], 'DIGID-1', MARIEKE_GEGEVENS);
    const kees = persoon('P-2', NAMENS['BSN-B'], 'BRP-1', KEES_GEGEVENS);
    const { opslag, melden } = opzet([marieke, kees], ['M-1', 'DIGID-2', 'P-3', 'INVOER-1', 'TAAK-1']);

    await melden.indienen(inwoner(NAMENS['BSN-A']), {
      melding: {
        voor: 'ander',
        cliënt: {
          gegevens: {
            achternaam: KEES_GEGEVENS.achternaam,
            voornamen: KEES_GEGEVENS.voornamen,
            geboortedatum: KEES_GEGEVENS.geboortedatum,
            // Een ander adres dan dat van Kees in de BRP: hier dat van de melder.
            postcode: MARIEKE_GEGEVENS.postcode,
            huisnummer: MARIEKE_GEGEVENS.huisnummer,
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
    const { opslag, melden } = opzet([persoon('P-1', NAMENS['BSN-A'], 'DIGID-1', MARIEKE_GEGEVENS)], ['M-1']);

    await expect(
      melden.indienen(inwoner(NAMENS['BSN-A']), {
        melding: { voor: 'ander', cliënt: { bsn: NAMENS['BSN-A'] } },
        hulpvraag: 'x',
      }),
    ).rejects.toBeInstanceOf(NamensZichzelf);
    expect(opslag.meldingen).toEqual([]);
    expect(opslag.audit).toEqual([]);
  });

  it('GC-222: in een gemeente die het niet aanzette, kan melden namens een ander niet; het BSN wordt niet opgezocht', async () => {
    const marieke = persoon('P-1', NAMENS['BSN-A'], 'DIGID-1', MARIEKE_GEGEVENS);
    const kees = persoon('P-2', NAMENS['BSN-B'], 'BRP-1', KEES_GEGEVENS);
    const { opslag, melden, naOntvangst } = opzet([marieke, kees], ['M-1', 'M-2', 'DIGID-2', 'INVOER-1']);
    opslag.namensEenAnder = false;
    const namens = (bsn: (typeof NAMENS)[keyof typeof NAMENS]) =>
      melden.indienen(inwoner(NAMENS['BSN-A']), { melding: { voor: 'ander', cliënt: { bsn } }, hulpvraag: 'x' });

    // 1. Geweigerd, en er is geen melding, geen betrokkenheid en geen verdeling.
    await expect(namens(NAMENS['BSN-B'])).rejects.toBeInstanceOf(NamensEenAnderUit);
    expect([opslag.meldingen, opslag.betrokkenheden, naOntvangst]).toEqual([[], [], []]);
    // 2. Precies één auditregel, met de inlog als actor en zonder het BSN.
    expect(opslag.audit).toEqual([
      {
        gemeente: 'vlietdorp',
        regel: {
          actor: 'u-inwoner',
          actortype: 'inlog',
          handeling: 'melding indienen geweigerd',
          objecttype: 'melding',
          objectId: 'M-1',
          doel: 'melden',
        },
      },
    ]);
    expect(opslag.auditAlsTekst() + log.join('\n')).not.toContain(NAMENS['BSN-B']);
    // 3. Een BSN dat de BRP niet kent, geeft hetzelfde antwoord: het verschil verraadt niets.
    opslag.personen = [marieke];
    await expect(namens(NAMENS['BSN-B'])).rejects.toBeInstanceOf(NamensEenAnderUit);
  });

  it('in die gemeente meldt een inwoner zich nog wel voor zichzelf', async () => {
    const { opslag, melden } = opzet([persoon('P-1', BSN['BSN-A'], 'DIGID-1', KEES_GEGEVENS)], ['M-1', 'DIGID-2']);
    opslag.namensEenAnder = false;

    await expect(
      melden.indienen(inwoner(BSN['BSN-A']), { melding: { voor: 'zichzelf' }, hulpvraag: 'x' }),
    ).resolves.toMatchObject({ id: 'M-1' });
  });

  it('zonder de rol inwoner: geweigerd, niets geschreven', async () => {
    const { opslag, melden } = opzet([], ['M-1']);

    await expect(
      melden.indienen(inwoner(NAMENS['BSN-A'], ['consulent']), { melding: { voor: 'zichzelf' }, hulpvraag: 'x' }),
    ).rejects.toBeInstanceOf(GeenInwoner);
    expect(opslag.meldingen).toEqual([]);
  });

  it('namens een ander met een BSN dat de BRP niet kent: geweigerd, en één auditregel in een nieuwe transactie (#290)', async () => {
    const marieke = persoon('P-1', NAMENS['BSN-A'], 'DIGID-1', MARIEKE_GEGEVENS);
    const { opslag, melden, naOntvangst } = opzet([marieke], ['M-1', 'DIGID-2', 'INVOER-1']);

    await expect(
      melden.indienen(inwoner(NAMENS['BSN-A']), {
        melding: { voor: 'ander', cliënt: { bsn: NAMENS['BSN-B'] } },
        hulpvraag: 'x',
      }),
    ).rejects.toBeInstanceOf(BsnNietBevestigd);

    // De melding en de koppeling van de melder zijn teruggedraaid; de weigering blijft staan, met de inlog als actor
    // (zonder persoon opzoeken) en het ID dat geen melding werd. Het BSN komt er niet in.
    expect(opslag.meldingen).toEqual([]);
    expect(opslag.betrokkenheden).toEqual([]);
    expect(opslag.audit).toEqual([
      {
        gemeente: 'vlietdorp',
        regel: {
          actor: 'u-inwoner',
          actortype: 'inlog',
          handeling: 'melding indienen geweigerd',
          objecttype: 'melding',
          objectId: 'M-1',
          doel: 'melden',
        },
      },
    ]);
    expect(JSON.stringify(opslag.audit)).not.toContain(NAMENS['BSN-B']);
    expect(naOntvangst).toEqual([]);
  });

  it('mislukt het koppelen, dan blijft er geen melding zonder cliënt staan (één transactie)', async () => {
    const { opslag, melden, naOntvangst } = opzet([], ['M-1', 'P-1', 'DIGID-1', 'BRP-1']);

    // De BRP kent het BSN uit DigiD niet: een fout, en alles wordt teruggedraaid.
    await expect(
      melden.indienen(inwoner(NAMENS['BSN-A']), { melding: { voor: 'zichzelf' }, hulpvraag: 'x' }),
    ).rejects.toThrow();
    expect(opslag.meldingen).toEqual([]);
    expect(opslag.audit).toEqual([]);
    expect(naOntvangst).toEqual([]);
  });

  it('instemming met het portaal: vastgelegd voor de melder zelf, alleen als die uitdrukkelijk is gegeven', async () => {
    const p1 = persoon('P-1', BSN['BSN-A'], 'DIGID-1', KEES_GEGEVENS);
    const { opslag, melden } = opzet([p1], ['M-1', 'DIGID-2', 'M-2', 'DIGID-3']);

    await melden.indienen(inwoner(BSN['BSN-A']), {
      melding: { voor: 'zichzelf' },
      hulpvraag: 'x',
      instemmingPortaal: true,
    });
    await melden.indienen(inwoner(BSN['BSN-A']), { melding: { voor: 'zichzelf' }, hulpvraag: 'y' });

    expect(opslag.instemmingen).toEqual([{ persoon: 'P-1', tijdstip: testtijdstip }]);
    expect(meldingIndienen(opslag)).toHaveLength(2);
  });

  it('na de transactie verdeelt het systeem de vastgelegde melding (R-009, ADR-0027)', async () => {
    const p1 = persoon('P-1', BSN['BSN-A'], 'DIGID-1', KEES_GEGEVENS);
    const { melden, naOntvangst } = opzet([p1], ['M-1', 'DIGID-2']);

    await melden.indienen(inwoner(BSN['BSN-A']), { melding: { voor: 'zichzelf' }, hulpvraag: 'x' });

    expect(naOntvangst).toEqual([{ gemeente: 'vlietdorp', melding: 'M-1', vastgelegd: true }]);
  });
});

function portaal(rollen: Record<string, Betrokkenheidsrol[]>, personen: Record<string, string>) {
  const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  const m1: OpgeslagenZaak = {
    id: 'M-1',
    zaaknummer: '2027-000001',
    meldingsdatum: '2026-10-20',
    status: 'in behandeling',
    hulpvraag: 'Synthetische hulpvraag over Kees',
    eersteVerstrekking: null,
    persoonlijkePlannen: [],
  };
  // Een tweede, nieuwere melding van P-2 voor zichzelf, voor de lijst (P3).
  const m2: OpgeslagenZaak = {
    id: 'M-2',
    zaaknummer: '2027-000002',
    meldingsdatum: '2026-11-07',
    status: 'nieuw',
    hulpvraag: 'Synthetische tweede hulpvraag',
    eersteVerstrekking: null,
    persoonlijkePlannen: [],
  };
  const rolBij = (melding: string, persoon: string): Betrokkenheidsrol[] => {
    if (melding === 'M-1') return rollen[persoon] ?? [];
    return melding === 'M-2' && persoon === 'P-2' ? ['cliënt'] : [];
  };
  const lezer: PortaalLezer = {
    persoonMetBsn: async (_g, bsn) => personen[bsn],
    rollenBij: async (_g, melding, persoon) => rolBij(melding, persoon),
    zaak: async (_g, melding) => [m1, m2].find((m) => m.id === melding),
    meldingenAlsCliënt: async (_g, persoon) =>
      [m2, m1]
        .filter((m) => rolBij(m.id, persoon).includes('cliënt'))
        .map(({ id, zaaknummer, meldingsdatum, status }) => ({ id, zaaknummer, meldingsdatum, status })),
  };
  const schrijver = {
    schrijf: async (gemeente: GemeenteId, regel: AuditRegel) => void audit.push({ gemeente, regel }),
  };
  return {
    audit,
    inzien: new EigenZaakInzien(lezer, schrijver, () => kalenderdatum('2026-10-20')),
    lijst: new EigenMeldingenBekijken(lezer, schrijver),
    lezer,
    schrijver,
  };
}

describe('dezelfde inzending nog een keer (GC-205; RG13, ADR-0046)', () => {
  const INZENDING = '3f2c1a90-7c55-4c1e-9a53-0d8f1f6f2b11';
  const HULPVRAAG = 'Synthetische hulpvraag: hulp bij het huishouden';
  const kees = persoon('P-1', BSN['BSN-A'], 'DIGID-1', KEES_GEGEVENS);
  const marieke = persoon('P-2', BSN['BSN-B'], 'DIGID-2', MARIEKE_GEGEVENS);
  const invoer = (inzending: string | undefined, hulpvraag = HULPVRAAG, instemmingPortaal = true) => ({
    melding: { voor: 'zichzelf', inzending } as const,
    hulpvraag,
    instemmingPortaal,
  });
  /** Kees meldde al één keer met `INZENDING`; dit staat er dan. */
  async function gemeld() {
    let i = 0;
    const o = opzet([kees, marieke], []);
    const volgende = () => `M-${(i += 1)}`;
    const melden = new MeldingIndienen(
      o.opslag,
      new PersoonKoppelen(new GesimuleerdeBrp({}), volgende),
      volgende,
      () => testtijdstip,
      async (gemeente, melding) => void o.naOntvangst.push({ gemeente, melding, vastgelegd: true }),
    );
    const eerste = await melden.indienen(inwoner(BSN['BSN-A']), invoer(INZENDING));
    const { opslag, naOntvangst } = o;
    const stand = () => ({
      meldingen: opslag.meldingen,
      betrokkenheden: opslag.betrokkenheden,
      berichten: opslag.berichten,
      instemmingen: opslag.instemmingen,
      taken: opslag.taken,
      personen: opslag.personen,
      verdeeld: [...naOntvangst],
    });
    const nadien = structuredClone(stand());
    const nieuweRegels = (sinds: number) => opslag.audit.slice(sinds).map(({ regel }) => regel);
    return { opslag, melden, eerste, stand, nadien, nieuweRegels, auditlengte: opslag.audit.length };
  }

  it('GC-205: hetzelfde antwoord, geen tweede melding, bericht of verdeling, en een eigen auditregel; anders geweigerd', async () => {
    const { melden, eerste, stand, nadien, nieuweRegels, auditlengte } = await gemeld();
    expect(eerste).toMatchObject({ id: 'M-1', zaaknummer: '2027-000001', meldingsdatum: '2026-10-20' });
    expect(nadien.meldingen).toHaveLength(1);
    expect(nadien.berichten).toHaveLength(1);

    expect(await melden.indienen(inwoner(BSN['BSN-A']), invoer(INZENDING))).toEqual(eerste);

    expect(stand()).toEqual(nadien);
    expect(nieuweRegels(auditlengte)).toEqual([
      {
        actor: 'P-1',
        actortype: 'persoon',
        handeling: 'melding indienen herhaald',
        objecttype: 'melding',
        objectId: 'M-1',
        doel: 'melden',
      },
    ]);

    // Wat Kees verandert, komt er niet in: hij krijgt een weigering, en M-1 blijft zoals ze was.
    await expect(melden.indienen(inwoner(BSN['BSN-A']), invoer(INZENDING, 'anders'))).rejects.toMatchObject({
      reden: 'al ontvangen',
    });
    expect(stand()).toEqual(nadien);
    expect(nieuweRegels(auditlengte + 1)).toMatchObject([
      { actor: 'P-1', handeling: 'melding indienen geweigerd', objectId: 'M-1', doel: 'melden' },
    ]);
  });

  it.each([
    ['een andere hulpvraag', invoer(INZENDING, 'Synthetisch: iets anders')],
    ['een andere keuze voor berichten', invoer(INZENDING, HULPVRAAG, false)],
  ])('%s: geweigerd, niets gewijzigd, en een auditregel op de bestaande melding', async (_naam, anders) => {
    const { melden, eerste, stand, nadien, nieuweRegels, auditlengte } = await gemeld();

    await expect(melden.indienen(inwoner(BSN['BSN-A']), anders)).rejects.toBeInstanceOf(InzendingAlOntvangen);

    expect(stand()).toEqual(nadien);
    expect(nieuweRegels(auditlengte)).toMatchObject([
      { actor: 'P-1', handeling: 'melding indienen geweigerd', objectId: eerste.id },
    ]);
  });

  it('de sleutel van een ander: dezelfde weigering, en de audit noemt de melding van die ander niet', async () => {
    const { melden, eerste, stand, nadien, nieuweRegels, auditlengte } = await gemeld();
    const eigen = await melden.indienen(inwoner(BSN['BSN-A']), invoer(INZENDING, 'x')).catch((f: unknown) => f);

    const vreemd = await melden.indienen(inwoner(BSN['BSN-B']), invoer(INZENDING)).catch((f: unknown) => f);

    expect(vreemd).toEqual(eigen);
    expect(stand()).toEqual(nadien);
    const regel = nieuweRegels(auditlengte + 1)[0];
    expect(regel).toMatchObject({ actor: 'P-2', actortype: 'persoon', handeling: 'melding indienen geweigerd' });
    expect(regel?.objectId).not.toBe(eerste.id);
  });

  it('een andere sleutel, of geen sleutel: een nieuwe melding, ook met dezelfde tekst', async () => {
    const { opslag, melden } = await gemeld();
    await melden.indienen(inwoner(BSN['BSN-A']), invoer('9b1d7c34-52aa-4f0e-8d0c-6f3f0f1d2c22'));
    await melden.indienen(inwoner(BSN['BSN-A']), invoer(undefined));
    await melden.indienen(inwoner(BSN['BSN-A']), invoer(undefined));
    expect(new Set(opslag.meldingen.map((m) => m.id)).size).toBe(4);
  });

  it('twee keer tegelijk: de verliezer vindt de melding van de winnaar', async () => {
    const { opslag, melden, eerste, stand, nadien } = await gemeld();
    opslag.zietInzendingenPasNaBotsing = true;
    expect(await melden.indienen(inwoner(BSN['BSN-A']), invoer(INZENDING))).toEqual(eerste);
    expect(stand()).toEqual(nadien);
  });
});

describe('het e-mailadres bij de eerste melding (GC-233; R-021, ADR-0031)', () => {
  const INZENDING = '3f2c1a90-7c55-4c1e-9a53-0d8f1f6f2b11';
  const ADRES = 'kees@voorbeeld.example';
  const kees = persoon('P-1', BSN['BSN-A'], 'DIGID-1', KEES_GEGEVENS);
  const invoer = (emailadres?: string, hulpvraag = 'Synthetische hulpvraag') => ({
    melding: { voor: 'zichzelf', inzending: INZENDING, emailadres } as const,
    hulpvraag,
    instemmingPortaal: true,
  });

  it('GC-233: het adres staat er samen met de melding, als eerste voorkeur; de audit noemt het adres niet', async () => {
    const { opslag, melden } = opzet([kees], ['M-1', 'B-1']);

    await melden.indienen(inwoner(BSN['BSN-A']), invoer(` ${ADRES} `));

    expect(opslag.voorkeuren).toEqual([
      { persoon: 'P-1', adres: 'kees@voorbeeld.example', wilKennisgeving: true, tijdstip: testtijdstip },
    ]);
    expect(opslag.berichten).toMatchObject([{ persoon: 'P-1', soort: 'ontvangstbevestiging' }]);
    expect(opslag.audit.map(({ regel }) => regel)).toEqual([
      expect.objectContaining({ handeling: 'koppelen' }),
      {
        actor: 'P-1',
        actortype: 'persoon',
        handeling: 'kennisgeving instellen',
        objecttype: 'kennisgeving',
        objectId: 'P-1',
        doel: 'eigen zaak volgen',
      },
      expect.objectContaining({ handeling: 'melding indienen', objectId: 'M-1' }),
    ]);
    expect(JSON.stringify(opslag.audit)).not.toContain(ADRES);
    expect(log.join()).not.toContain(ADRES);
  });

  it.each([
    ['met een ander adres', { adres: 'eerder@voorbeeld.example', wilKennisgeving: true }],
    ['zonder e-mail, bewust gekozen', { adres: null, wilKennisgeving: false }],
  ])('een eerdere keuze %s blijft gelden: niets erbij en geen auditregel', async (_naam, eerder) => {
    const { opslag, melden } = opzet([kees], ['M-1', 'B-1', 'M-2']);
    opslag.voorkeuren = [{ persoon: 'P-1', ...eerder, tijdstip: '2026-10-01T10:00:00.000Z' }];

    const eerste = await melden.indienen(inwoner(BSN['BSN-A']), invoer(ADRES));

    expect(opslag.voorkeuren).toHaveLength(1);
    expect(opslag.meldingen).toHaveLength(1);
    expect(opslag.audit.map(({ regel }) => regel.handeling)).toEqual(['koppelen', 'melding indienen']);

    // Het adres telde niet mee, dus ook niet bij een herhaling (ADR-0046).
    expect(await melden.indienen(inwoner(BSN['BSN-A']), invoer(ADRES))).toEqual(eerste);
    expect([opslag.voorkeuren, opslag.meldingen].map((l) => l.length)).toEqual([1, 1]);
  });

  it('zonder adres komt er geen voorkeur, en een herhaling met een adres is iets anders (ADR-0046)', async () => {
    const { opslag, melden } = opzet([kees], ['M-1', 'B-1', 'M-2']);
    await melden.indienen(inwoner(BSN['BSN-A']), invoer());
    await expect(melden.indienen(inwoner(BSN['BSN-A']), invoer(ADRES))).rejects.toBeInstanceOf(InzendingAlOntvangen);
    expect(opslag.voorkeuren).toEqual([]);
  });

  it('een ongeldig adres: er ontstaat niets, behalve de auditregel van de weigering', async () => {
    const { opslag, melden } = opzet([kees], ['M-1']);

    const fout = await melden.indienen(inwoner(BSN['BSN-A']), invoer('kees@voorbeeld')).catch((f: unknown) => f);

    expect(fout).toBeInstanceOf(OngeldigEmailadres);
    expect(fout).toMatchObject({ reden: 'geen geldig e-mailadres' });
    expect(String(fout)).not.toContain('kees@');
    expect([opslag.meldingen, opslag.voorkeuren, opslag.berichten, opslag.instemmingen]).toEqual([[], [], [], []]);
    expect(opslag.audit.map(({ regel }) => regel)).toMatchObject([
      { handeling: 'melding indienen geweigerd', objecttype: 'melding', objectId: 'M-1', doel: 'melden' },
    ]);
  });

  it('zonder instemming met berichten hoort er geen adres bij: er komt dan ook geen mail', async () => {
    const { opslag, melden } = opzet([kees], ['M-1']);
    await expect(
      melden.indienen(inwoner(BSN['BSN-A']), { ...invoer(ADRES), instemmingPortaal: false }),
    ).rejects.toThrow('instemming');
    expect([opslag.meldingen, opslag.voorkeuren]).toEqual([[], []]);
  });

  it('dezelfde inzending: hetzelfde adres is een herhaling, een ander adres is iets anders (ADR-0046)', async () => {
    const { opslag, melden } = opzet([kees], ['M-1', 'B-1', 'M-2', 'M-3', 'M-4']);
    const eerste = await melden.indienen(inwoner(BSN['BSN-A']), invoer(ADRES));

    expect(await melden.indienen(inwoner(BSN['BSN-A']), invoer(ADRES))).toEqual(eerste);
    for (const anders of ['ander@voorbeeld.example', undefined]) {
      await expect(melden.indienen(inwoner(BSN['BSN-A']), invoer(anders))).rejects.toBeInstanceOf(InzendingAlOntvangen);
    }
    expect(opslag.voorkeuren).toHaveLength(1);
  });

  it('wijzigt de inwoner de voorkeur daarna, dan blijft het een herhaling van dezelfde melding', async () => {
    const { opslag, melden } = opzet([kees], ['M-1', 'B-1', 'M-2']);
    const eerste = await melden.indienen(inwoner(BSN['BSN-A']), invoer(ADRES));
    opslag.voorkeuren.push({
      persoon: 'P-1',
      adres: null,
      wilKennisgeving: false,
      tijdstip: '2026-10-21T10:00:00.000Z',
    });

    expect(await melden.indienen(inwoner(BSN['BSN-A']), invoer(ADRES))).toEqual(eerste);
    expect(opslag.voorkeuren).toHaveLength(2);
  });
});

describe('de eigen zaak in het portaal (golden case GC-026)', () => {
  const betrokken = { 'P-1': ['melder namens'], 'P-2': ['cliënt'] } satisfies Record<string, Betrokkenheidsrol[]>;
  const bsns = { [NAMENS['BSN-A']]: 'P-1', [NAMENS['BSN-B']]: 'P-2' };

  it('GC-026: de melder namens mag de inhoud en het verslag niet inzien: 404 en een auditregel', async () => {
    const { inzien, audit } = portaal(betrokken, bsns);

    const fout = await inzien.inzien(inwoner(NAMENS['BSN-A']), 'M-1').catch((e: unknown) => e);

    expect(fout).toBeInstanceOf(MeldingNietGevonden);
    const tekst = JSON.stringify(fout) + String(fout);
    for (const gegeven of ['hulpvraag', 'VERSLAG-1', 'Kees', 'P-2']) expect(tekst).not.toContain(gegeven);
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
    expect(JSON.stringify(audit)).not.toContain(NAMENS['BSN-A']);
  });

  it('de cliënt ziet de eigen melding met alleen de vaste velden, zonder verslag (ADR-0028)', async () => {
    const { inzien, audit } = portaal(betrokken, bsns);

    const zaak = await inzien.inzien(inwoner(NAMENS['BSN-B']), 'M-1');

    expect(Object.keys(zaak).sort()).toEqual([...EIGEN_ZAAK_VELDEN].sort());
    expect(zaak).not.toHaveProperty('verslagen');
    expect(zaak.onderzoekstermijn.einddatum).toBe('2026-12-01');
    expect(audit.map((a) => [a.regel.actor, a.regel.handeling, a.regel.doel])).toEqual([
      ['P-2', 'raadplegen', 'eigen zaak volgen'],
    ]);
  });

  it('een inwoner zonder persoon in de gemeente: 404 en een auditregel met de inlog als actor (actortype inlog)', async () => {
    const { inzien, audit } = portaal(betrokken, {});

    await expect(inzien.inzien(inwoner(NAMENS['BSN-A']), 'M-1')).rejects.toBeInstanceOf(MeldingNietGevonden);
    expect(audit.map((a) => [a.regel.actor, a.regel.actortype, a.regel.handeling])).toEqual([
      ['u-inwoner', 'inlog', 'raadplegen geweigerd'],
    ]);
  });

  it('een melding die niet bestaat: hetzelfde antwoord', async () => {
    const { inzien } = portaal(betrokken, bsns);

    await expect(inzien.inzien(inwoner(NAMENS['BSN-B']), 'M-9')).rejects.toBeInstanceOf(MeldingNietGevonden);
  });
});

describe('de lijst van eigen meldingen in het portaal (P3, ADR-0026)', () => {
  const betrokken = { 'P-1': ['melder namens'], 'P-2': ['cliënt'] } satisfies Record<string, Betrokkenheidsrol[]>;
  const bsns = { [NAMENS['BSN-A']]: 'P-1', [NAMENS['BSN-B']]: 'P-2' };

  it('de cliënt ziet de eigen meldingen, nieuwste eerst, met de termijn en een auditregel per melding', async () => {
    const { lijst, audit } = portaal(betrokken, bsns);

    const meldingen = await lijst.bekijk(inwoner(NAMENS['BSN-B']));

    expect(meldingen.map((m) => [m.id, m.meldingsdatum, m.onderzoekstermijn.einddatum])).toEqual([
      ['M-2', '2026-11-07', '2026-12-21'],
      ['M-1', '2026-10-20', '2026-12-01'],
    ]);
    for (const melding of meldingen) expect(Object.keys(melding).sort()).toEqual([...EIGEN_MELDING_VELDEN].sort());
    expect(
      audit.map((a) => [a.regel.actor, a.regel.actortype, a.regel.handeling, a.regel.objectId, a.regel.doel]),
    ).toEqual([
      ['P-2', 'persoon', 'raadplegen', 'M-2', 'eigen zaak volgen'],
      ['P-2', 'persoon', 'raadplegen', 'M-1', 'eigen zaak volgen'],
    ]);
  });

  it('de melder namens ziet de melding niet in de lijst, en er komt geen auditregel', async () => {
    const { lijst, audit } = portaal(betrokken, bsns);

    expect(await lijst.bekijk(inwoner(NAMENS['BSN-A']))).toEqual([]);
    expect(audit).toEqual([]);
  });

  it('een inwoner zonder persoon in de gemeente: een lege lijst, niets geraadpleegd', async () => {
    const { lijst, audit } = portaal(betrokken, {});

    expect(await lijst.bekijk(inwoner(NAMENS['BSN-B']))).toEqual([]);
    expect(audit).toEqual([]);
  });

  it('zonder de rol inwoner: geweigerd, geen auditregel', async () => {
    const { lijst, audit } = portaal(betrokken, bsns);

    await expect(lijst.bekijk(inwoner(NAMENS['BSN-B'], ['consulent']))).rejects.toBeInstanceOf(GeenInwoner);
    expect(audit).toEqual([]);
  });
});

describe('de eigen gegevens uit de BRP in het portaal (P1, ADR-0026)', () => {
  const kees = KEES_GEGEVENS;

  function gegevens(personen: Record<string, string>, brp = { [BSN['BSN-A']]: kees }) {
    const { lezer, schrijver, audit } = portaal({}, personen);
    let bevraagd = 0;
    const telBrp = new GesimuleerdeBrp({ vlietdorp: brp });
    const inzien = new EigenGegevensInzien(
      { bevraag: async (g, bsn) => (bevraagd++, telBrp.bevraag(g, bsn)) },
      lezer,
      schrijver,
    );
    return { inzien, audit, bevraagd: () => bevraagd };
  }

  it('naam, geboortedatum en adres met de herkomst BRP, zonder BSN; een auditregel met doel melden', async () => {
    const { inzien, audit } = gegevens({ [BSN['BSN-A']]: 'P-1' });

    const uitkomst = await inzien.inzien(inwoner(BSN['BSN-A']));

    expect(uitkomst).toEqual({
      voornamen: 'Kees',
      achternaam: 'de Hoop',
      geboortedatum: '1967-04-19',
      adres: { straat: 'Groenewegje', huisnummer: '135', postcode: '2515LR', woonplaats: "'s-Gravenhage" },
      herkomst: 'brp',
    });
    expect(audit).toEqual([
      {
        gemeente: 'vlietdorp',
        regel: {
          actor: 'P-1',
          actortype: 'persoon',
          handeling: 'raadplegen',
          objecttype: 'persoon',
          objectId: 'P-1',
          doel: 'melden',
        },
      },
    ]);
    expect(JSON.stringify(uitkomst) + JSON.stringify(audit) + log.join('\n')).not.toContain(BSN['BSN-A']);
  });

  it('een inwoner die nog geen persoon is: de auditregel noemt het interne ID van de inlog, met actortype en objecttype inlog', async () => {
    const { inzien, audit } = gegevens({});

    await inzien.inzien(inwoner(BSN['BSN-A']));

    // Bewust omgezet: het object is de inlog, niet een persoon. Besluit van de eigenaar van 2026-11-13 (ADR-0025,
    // aanvulling 2026-11-13). Daarvoor stond hier objecttype `persoon` met het ID van de inlog.
    expect(
      audit.map((a) => [a.regel.actor, a.regel.actortype, a.regel.objecttype, a.regel.objectId, a.regel.handeling]),
    ).toEqual([['u-inwoner', 'inlog', 'inlog', 'u-inwoner', 'raadplegen']]);
  });

  it('een inwoner die al een persoon is: objecttype blijft persoon, met het persoons-ID en niet de inlog', async () => {
    const { inzien, audit } = gegevens({ [BSN['BSN-A']]: 'P-1' });

    await inzien.inzien(inwoner(BSN['BSN-A']));

    expect(
      audit.map((a) => [a.regel.actor, a.regel.actortype, a.regel.objecttype, a.regel.objectId, a.regel.handeling]),
    ).toEqual([['P-1', 'persoon', 'persoon', 'P-1', 'raadplegen']]);
  });

  it('de BRP kent het BSN niet: GeenGegevensInDeBrp, en toch een auditregel, want de BRP is bevraagd', async () => {
    const { inzien, audit } = gegevens({}, {});

    const fout = await inzien.inzien(inwoner(BSN['BSN-A'])).catch((e: unknown) => e);

    expect(fout).toBeInstanceOf(GeenGegevensInDeBrp);
    expect(String(fout)).not.toContain(BSN['BSN-A']);
    expect(audit.map((a) => a.regel.handeling)).toEqual(['raadplegen']);
  });

  it('zonder de rol inwoner: geweigerd, de BRP niet bevraagd en geen auditregel', async () => {
    const { inzien, audit, bevraagd } = gegevens({ [BSN['BSN-A']]: 'P-1' });

    await expect(inzien.inzien(inwoner(BSN['BSN-A'], ['consulent']))).rejects.toBeInstanceOf(GeenInwoner);
    expect(bevraagd()).toBe(0);
    expect(audit).toEqual([]);
  });
});
